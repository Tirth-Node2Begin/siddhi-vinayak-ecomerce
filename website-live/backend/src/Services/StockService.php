<?php

declare(strict_types=1);

namespace App\Services;

use App\Auth\StaffActor;
use App\Http\AppError;
use App\Http\Context;
use App\Support\Clock;
use App\Support\Db;
use App\Support\Uuid;

/**
 * The only place that changes product_variants.stockOnHand (backend.md §7.9). Every change adds its movement in the same
 * transaction, and leaves the variant's version alone, so it never disturbs someone who is editing the product.
 */
final class StockService
{
    /** Below the limit of the column */
    private const MAX_STOCK = 2_000_000_000;

    public function __construct(private readonly Db $db, private readonly AuditService $audit)
    {
    }

    /**
     * @param array{variantId: string, quantityChange: int, reason: string, note: ?string} $body
     * @return array{variantId: string, stockAfter: int}
     */
    public function adjust(StaffActor $actor, Context $ctx, array $body): array
    {
        $actor->assertCan('stock.adjust');

        return $this->db->transaction(function () use ($actor, $ctx, $body): array {
            $variantId = $body['variantId'];
            $change = $body['quantityChange'];
            $before = $this->lock($variantId)['stockOnHand'];
            $after = $before + $change;
            if ($after < 0) {
                $message = "Only $before on hand.";
                throw new AppError('OUT_OF_STOCK', $message, [
                    'fields' => ['quantityChange' => $message],
                    'items' => [['variantId' => $variantId, 'available' => $before]],
                ]);
            }
            if ($after > self::MAX_STOCK) {
                $message = 'This is more than the stock can hold.';
                throw new AppError('CONFLICT', $message, ['fields' => ['quantityChange' => $message]]);
            }
            $this->db->run('UPDATE product_variants SET stockOnHand = ? WHERE id = ?', [$after, $variantId]);
            $this->addMovement($actor, $variantId, $change, $after, [
                'type' => 'ADJUSTMENT', 'adjustmentReason' => $body['reason'], 'note' => $body['note'],
            ]);
            $this->audit->write($actor, $ctx, 'stock.adjusted', 'product_variant', $variantId, ['stockOnHand' => $before], [
                'stockOnHand' => $after, 'quantityChange' => $change, 'reason' => $body['reason'], 'note' => $body['note'],
            ]);

            return ['variantId' => $variantId, 'stockAfter' => $after];
        });
    }

    /**
     * Adds what a purchase brought and saves its cost as the latest one. PurchaseService calls it once, inside the
     * transaction that marks the purchase as received, and writes the audit row.
     *
     * @param list<array{variantId: string, quantity: int, costPricePaise: int, ...}> $lines each variant once
     */
    public function receive(StaffActor $actor, string $purchaseId, array $lines): void
    {
        $actor->assertCan('purchases.manage');
        if (!$this->db->inTransaction()) {
            throw new \LogicException('Stock must be received in the transaction that receives the purchase.');
        }
        // everyone locks variants in this order, so two receipts can't wait for each other
        usort($lines, fn (array $a, array $b) => strcmp($a['variantId'], $b['variantId']));
        foreach ($lines as $line) {
            $variant = $this->lock($line['variantId']);
            $after = $variant['stockOnHand'] + $line['quantity'];
            if ($after > self::MAX_STOCK) {
                throw new AppError('CONFLICT', "{$variant['sku']}: this is more than the stock can hold.");
            }
            $this->db->run(
                'UPDATE product_variants SET stockOnHand = ?, costPricePaise = ? WHERE id = ?',
                [$after, $line['costPricePaise'], $line['variantId']],
            );
            $this->addMovement($actor, $line['variantId'], $line['quantity'], $after, ['type' => 'PURCHASE_RECEIVED', 'purchaseId' => $purchaseId]);
        }
    }

    /**
     * Takes what an order needs, or nothing at all. Only a variant that the website sells can be taken. Runs as sv_store,
     * which may not lock a variant by itself: the UPDATE does both. recordSale() follows once the order is saved.
     *
     * @param array<string, int> $quantities variant ID => how many
     * @return array<string, int> variant ID => what is left
     */
    public function sell(array $quantities): array
    {
        $this->assertInTransaction();
        ksort($quantities, SORT_STRING);
        $left = [];
        $short = [];
        foreach ($quantities as $variantId => $quantity) {
            $taken = $this->db->run(
                "UPDATE product_variants v JOIN products p ON p.id = v.productId SET v.stockOnHand = v.stockOnHand - ?
                 WHERE v.id = ? AND v.stockOnHand >= ? AND v.isActive = 1 AND v.customerPricePaise IS NOT NULL
                   AND p.sellingMode = 'BUY_ONLINE' AND p.isPublished = 1 AND p.archivedAt IS NULL",
                [$quantity, $variantId, $quantity],
            )->rowCount();
            if ($taken === 0) {
                $short[] = ['variantId' => $variantId];
            } else {
                $left[$variantId] = $this->db->value('SELECT stockOnHand FROM product_variants WHERE id = ?', [$variantId]);
            }
        }
        if ($short !== []) {
            throw new AppError('OUT_OF_STOCK', 'Something in your cart has changed or run short. Open your cart, check it and try again.', ['items' => $short]);
        }

        return $left;
    }

    /**
     * @param array<string, int> $quantities as given to sell()
     * @param array<string, int> $left as sell() answered
     */
    public function recordSale(string $orderId, array $quantities, array $left): void
    {
        $this->assertInTransaction();
        foreach ($left as $variantId => $after) {
            $this->addMovement(null, $variantId, -$quantities[$variantId], $after, ['type' => 'ORDER_PLACED', 'orderId' => $orderId]);
        }
    }

    /** What a cancelled order took. Call it with the order locked, once. $actor is null when the buyer cancels. */
    public function putBack(string $orderId, ?StaffActor $actor): void
    {
        $this->assertInTransaction();
        $rows = $this->db->all('SELECT variantId, CAST(SUM(quantity) AS SIGNED) AS quantity FROM order_items WHERE orderId = ? GROUP BY variantId ORDER BY variantId', [$orderId]);
        foreach ($rows as ['variantId' => $variantId, 'quantity' => $quantity]) {
            $this->db->run('UPDATE product_variants SET stockOnHand = stockOnHand + ? WHERE id = ?', [$quantity, $variantId]);
            $after = $this->db->value('SELECT stockOnHand FROM product_variants WHERE id = ?', [$variantId]);
            $this->addMovement($actor, $variantId, $quantity, $after, ['type' => 'ORDER_CANCELLED', 'orderId' => $orderId]);
        }
    }

    private function assertInTransaction(): void
    {
        if (!$this->db->inTransaction()) {
            throw new \LogicException('The stock of an order changes in the transaction of the order.');
        }
    }

    /** @return array{sku: string, stockOnHand: int} nobody else can change this stock until the transaction ends */
    private function lock(string $variantId): array
    {
        return $this->db->one('SELECT sku, stockOnHand FROM product_variants WHERE id = ? FOR UPDATE', [$variantId]) ?? throw AppError::notFound();
    }

    /**
     * Call it after lock(): the time and ID are then in the order of the balances.
     *
     * @param array<string, mixed> $source
     */
    private function addMovement(?StaffActor $actor, string $variantId, int $change, int $after, array $source): void
    {
        $this->db->insert('stock_movements', $source + [
            'id' => Uuid::v7(), 'variantId' => $variantId, 'quantityChange' => $change, 'stockAfter' => $after,
            'staffId' => $actor?->id, 'createdAt' => Clock::now(),
        ]);
    }
}
