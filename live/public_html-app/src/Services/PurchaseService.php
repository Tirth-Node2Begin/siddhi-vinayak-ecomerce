<?php

declare(strict_types=1);

namespace App\Services;

use App\Auth\StaffActor;
use App\Http\AppError;
use App\Http\Context;
use App\Support\Clock;
use App\Support\Db;
use App\Support\Gst;
use App\Support\Uuid;

/**
 * Saves, receives and cancels purchases (backend.md §7.9). Only receiving touches stock and costs, through StockService.
 *
 * Everyone locks in the same order: the purchase, the vendor, products and variants by ID, the number. So two staff
 * members never wait for each other.
 */
final class PurchaseService
{
    /** What an INTEGER column holds */
    private const MAX_TOTAL = 2_147_483_647;
    private const STATUSES = ['RECEIVED' => 'received', 'CANCELLED' => 'cancelled'];

    private readonly CatalogueRecords $records;

    public function __construct(private readonly Db $db, private readonly StockService $stock, private readonly AuditService $audit)
    {
        $this->records = new CatalogueRecords($db);
    }

    /**
     * @param array<string, mixed> $fields from PurchaseCreateValidator
     * @return array{id: string, version: int, purchaseNumber: string, status: string}
     */
    public function create(StaffActor $actor, Context $ctx, array $fields): array
    {
        $actor->assertCan('purchases.manage');

        return $this->db->transaction(function () use ($actor, $ctx, $fields): array {
            $id = Uuid::v7();
            $lines = $this->check($actor, $fields, null);
            $next = $this->db->value("SELECT nextValue FROM document_sequences WHERE `key` = 'PURCHASE' FOR UPDATE")
                ?? throw new \LogicException('The PURCHASE sequence is missing. Run seed.php.');
            $this->db->run("UPDATE document_sequences SET nextValue = nextValue + 1 WHERE `key` = 'PURCHASE'");
            $number = sprintf('PUR-%06d', $next);
            $now = Clock::now();
            $row = self::row($fields, $lines);
            $this->writeInvoiceNumber($id, $fields, fn () => $this->db->insert('purchases', $row + [
                'id' => $id, 'purchaseNumber' => $number, 'createdById' => $actor->id, 'createdAt' => $now, 'updatedAt' => $now,
            ]));
            $this->addItems($id, $lines);
            $this->audit->write($actor, $ctx, 'purchase.created', 'purchase', $id, null, ['purchaseNumber' => $number] + $row + ['items' => $fields['items']]);

            return ['id' => $id, 'version' => 1, 'purchaseNumber' => $number, 'status' => 'DRAFT'];
        });
    }

    /**
     * @param array<string, mixed> $fields version and the whole draft
     * @return array{id: string, version: int, purchaseNumber: string, status: string}
     */
    public function update(StaffActor $actor, Context $ctx, string $id, array $fields): array
    {
        $actor->assertCan('purchases.manage');

        return $this->db->transaction(function () use ($actor, $ctx, $id, $fields): array {
            $purchase = $this->lockDraft($id, $fields['version']);
            $before = $this->items($id);
            $lines = $this->check($actor, $fields, $purchase + ['items' => $before]);
            $row = self::row($fields, $lines);
            $saved = $this->writeInvoiceNumber($id, $fields, fn () => $this->save($purchase, $row));
            $this->db->run('DELETE FROM purchase_items WHERE purchaseId = ?', [$id]);
            $this->addItems($id, $lines);
            if ($purchase['invoiceUploadId'] !== null && $purchase['invoiceUploadId'] !== $fields['invoiceUploadId']) {
                $this->records->release([$purchase['invoiceUploadId']]);
            }
            $this->audit->write($actor, $ctx, 'purchase.updated', 'purchase', $id, $purchase + ['items' => $before], $row + ['items' => $fields['items']]);

            return $saved;
        });
    }

    /** @return array{id: string, version: int, purchaseNumber: string, status: string} */
    public function receive(StaffActor $actor, Context $ctx, string $id, int $version): array
    {
        return $this->finish($actor, $ctx, $id, $version, 'RECEIVED');
    }

    /** @return array{id: string, version: int, purchaseNumber: string, status: string} */
    public function cancel(StaffActor $actor, Context $ctx, string $id, int $version): array
    {
        return $this->finish($actor, $ctx, $id, $version, 'CANCELLED');
    }

    /**
     * @param 'RECEIVED'|'CANCELLED' $status
     * @return array{id: string, version: int, purchaseNumber: string, status: string}
     */
    private function finish(StaffActor $actor, Context $ctx, string $id, int $version, string $status): array
    {
        $actor->assertCan('purchases.manage');

        return $this->db->transaction(function () use ($actor, $ctx, $id, $version, $status): array {
            $purchase = $this->lockDraft($id, $version);
            if ($status === 'RECEIVED') {
                $this->stock->receive($actor, $id, $this->items($id));
            }
            $saved = $this->save($purchase, ['status' => $status] + ($status === 'RECEIVED'
                ? ['receivedById' => $actor->id, 'receivedAt' => Clock::now()]
                : ['cancelledAt' => Clock::now()]));
            $this->audit->write($actor, $ctx, 'purchase.' . self::STATUSES[$status], 'purchase', $id, ['status' => 'DRAFT'], [
                'status' => $status, 'purchaseNumber' => $purchase['purchaseNumber'], 'totalPaise' => $purchase['totalPaise'],
            ]);

            return $saved;
        });
    }

    /** @return array<string, mixed> the purchase, held until the transaction ends */
    private function lockDraft(string $id, int $version): array
    {
        $purchase = $this->db->one('SELECT * FROM purchases WHERE id = ? FOR UPDATE', [$id]) ?? throw AppError::notFound();
        $updatedAt = Clock::toApi($purchase['updatedAt']);
        if ($purchase['status'] !== 'DRAFT') {
            throw new AppError('INVALID_STATUS_TRANSITION', 'This purchase is already ' . self::STATUSES[$purchase['status']] . '. Reload to see the latest.', [
                'currentStatus' => $purchase['status'],
                'updatedAt' => $updatedAt,
                'updatedBy' => PurchaseQueryService::lastStaff($this->db, $id),
            ]);
        }
        if ($purchase['version'] !== $version) {
            throw new AppError('VERSION_CONFLICT', 'Someone else changed this purchase. Reload to see the latest.', ['updatedAt' => $updatedAt]);
        }

        return $purchase;
    }

    /** @return list<array{variantId: string, quantity: int, costPricePaise: int}> as they were typed */
    private function items(string $id): array
    {
        return $this->db->all('SELECT variantId, quantity, costPricePaise FROM purchase_items WHERE purchaseId = ? ORDER BY id', [$id]);
    }

    /**
     * Checks what a validator can't know, links a new invoice file and works out the lines. What the draft already has
     * may stay, even when it can't be chosen any more.
     *
     * @param array<string, mixed> $fields
     * @param array<string, mixed>|null $draft with its items; null = a new one
     * @return list<array<string, int|string>> the columns of purchase_items
     */
    private function check(StaffActor $actor, array $fields, ?array $draft): array
    {
        $errors = [];
        $isActive = $this->db->value('SELECT isActive FROM vendors WHERE id = ? LOCK IN SHARE MODE', [$fields['vendorId']]);
        if ($isActive === null) {
            $errors['vendorId'] = 'Choose one from the list.';
        } elseif (!$isActive && $fields['vendorId'] !== ($draft['vendorId'] ?? null)) {
            $errors['vendorId'] = 'This vendor is inactive. Choose an active one.';
        }

        $variants = $this->lockVariants(array_column($fields['items'], 'variantId'));
        $known = array_column($draft['items'] ?? [], 'variantId');
        $lines = [];
        foreach ($fields['items'] as $i => $item) {
            $variant = $variants[$item['variantId']] ?? null;
            if ($variant === null) {
                $errors["items.$i.variantId"] = 'Choose one from the list.';
                continue;
            }
            if (!$variant['isCurrent'] && !in_array($item['variantId'], $known, true)) {
                $errors["items.$i.variantId"] = 'This SKU is discontinued. Remove it or choose another one.';
            }
            // as one tax: how a vendor's GST is split doesn't matter here
            $sums = Gst::line($item['costPricePaise'], $item['quantity'], $variant['gstRateBp'], Gst::INTER_STATE);
            if ($sums['totalPaise'] > self::MAX_TOTAL) {
                $errors["items.$i.quantity"] = 'This is more than one purchase can hold.';
            }
            $lines[] = $item + [
                'gstRateBp' => $variant['gstRateBp'], 'taxablePaise' => $sums['taxablePaise'], 'taxPaise' => $sums['igstPaise'], 'totalPaise' => $sums['totalPaise'],
            ];
        }
        if ($errors === [] && array_sum(array_column($lines, 'totalPaise')) > self::MAX_TOTAL) {
            $errors['items'] = 'This is more than one purchase can hold.';
        }
        $uploadId = $fields['invoiceUploadId'];
        if ($uploadId !== null && $uploadId !== ($draft['invoiceUploadId'] ?? null) && !$this->records->attach($actor, $uploadId, 'PURCHASE_INVOICE')) {
            $errors['invoiceUploadId'] = 'This file is no longer available. Upload it again.';
        }
        if ($errors !== []) {
            throw AppError::fields($errors);
        }

        return $lines;
    }

    /**
     * Nobody can switch one off, archive it or change its GST rate until the transaction ends. Products first, like
     * ProductService.
     *
     * @param non-empty-list<string> $ids
     * @return array<string, array{gstRateBp: int, isCurrent: bool}> by variant ID
     */
    private function lockVariants(array $ids): array
    {
        $marks = implode(', ', array_fill(0, count($ids), '?'));
        $productIds = array_column($this->db->all("SELECT DISTINCT productId FROM product_variants WHERE id IN ($marks)", $ids), 'productId');
        if ($productIds === []) {
            return [];
        }
        $productMarks = implode(', ', array_fill(0, count($productIds), '?'));
        $products = array_column($this->db->all(
            "SELECT id, gstRateBp, archivedAt FROM products WHERE id IN ($productMarks) ORDER BY id LOCK IN SHARE MODE",
            $productIds,
        ), null, 'id');
        $variants = [];
        foreach ($this->db->all("SELECT id, productId, isActive FROM product_variants WHERE id IN ($marks) ORDER BY id LOCK IN SHARE MODE", $ids) as $variant) {
            $product = $products[$variant['productId']];
            $variants[$variant['id']] = [
                'gstRateBp' => $product['gstRateBp'], 'isCurrent' => $variant['isActive'] && $product['archivedAt'] === null,
            ];
        }

        return $variants;
    }

    /**
     * @param array<string, mixed> $fields
     * @param list<array<string, int|string>> $lines
     * @return array<string, mixed> the columns of purchases that a draft can change
     */
    private static function row(array $fields, array $lines): array
    {
        return [
            'vendorId' => $fields['vendorId'],
            'vendorInvoiceNumber' => $fields['vendorInvoiceNumber'],
            'vendorInvoiceDate' => $fields['vendorInvoiceDate'],
            'invoiceUploadId' => $fields['invoiceUploadId'],
            'notes' => $fields['notes'],
            'subtotalPaise' => array_sum(array_column($lines, 'taxablePaise')),
            'taxPaise' => array_sum(array_column($lines, 'taxPaise')),
            'totalPaise' => array_sum(array_column($lines, 'totalPaise')),
        ];
    }

    /**
     * @param array<string, mixed> $purchase the locked row
     * @param array<string, mixed> $columns
     * @return array{id: string, version: int, purchaseNumber: string, status: string}
     */
    private function save(array $purchase, array $columns): array
    {
        $version = $purchase['version'] + 1;
        $this->records->change('purchases', $purchase['id'], $columns + ['version' => $version, 'updatedAt' => Clock::now()]);

        return ['id' => $purchase['id'], 'version' => $version, 'purchaseNumber' => $purchase['purchaseNumber'], 'status' => $columns['status'] ?? 'DRAFT'];
    }

    /** @param list<array<string, int|string>> $lines in the order they were typed, which the IDs keep */
    private function addItems(string $id, array $lines): void
    {
        $ids = array_map(fn () => Uuid::v7(), $lines);
        sort($ids); // two made in the same moment may come out in either order
        foreach ($lines as $i => $line) {
            $this->db->insert('purchase_items', ['id' => $ids[$i], 'purchaseId' => $id] + $line);
        }
    }

    /**
     * @template T
     * @param array<string, mixed> $fields
     * @param callable(): T $write
     * @return T
     */
    private function writeInvoiceNumber(string $id, array $fields, callable $write): mixed
    {
        try {
            return $write();
        } catch (\PDOException $error) {
            $other = Db::isDuplicateKey($error) ? $this->db->value(
                "SELECT purchaseNumber FROM purchases WHERE vendorId = ? AND vendorInvoiceNumber = ? AND status <> 'CANCELLED' AND id <> ?",
                [$fields['vendorId'], $fields['vendorInvoiceNumber'], $id],
            ) : null;
            if ($other === null) {
                throw $error;
            }
            $message = "$other already has this invoice number.";
            throw new AppError('CONFLICT', $message, ['fields' => ['vendorInvoiceNumber' => $message]]);
        }
    }
}
