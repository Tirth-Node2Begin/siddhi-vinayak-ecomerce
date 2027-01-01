<?php

declare(strict_types=1);

namespace App\Services;

use App\Auth\StaffActor;
use App\Http\AppError;
use App\Http\Context;
use App\Http\RateLimit;
use App\Support\Clock;
use App\Support\Db;
use App\Support\Uuid;

/**
 * Messages and quote requests from the website (backend.md §7.17). The website API only adds them; the CRM reads them
 * and records what was done. An enquiry never moves stock.
 */
final class EnquiryService
{
    public const KINDS = ['MESSAGE', 'QUOTE'];
    public const STATUSES = ['NEW', 'IN_PROGRESS', 'QUOTED', 'WON', 'CLOSED'];

    private const PER_MOBILE = 5;
    private const PER_ADDRESS = 20;
    private const HOUR = 3600;

    public function __construct(private readonly Db $db, private readonly AuditService $audit, private readonly RateLimit $rateLimit)
    {
    }

    /**
     * From the website. Runs as sv_store, so it may only use what that user may (scripts/local.mjs, STORE_RIGHTS).
     *
     * @param array<string, mixed> $fields from EnquiryCreateValidator
     * @return array{enquiryNumber: string}
     */
    public function receive(Context $ctx, array $fields): array
    {
        $this->rateLimit->hit("enquiry-ip:$ctx->ip", self::PER_ADDRESS, self::HOUR);
        $this->rateLimit->hit("enquiry-mobile:{$fields['mobile']}", self::PER_MOBILE, self::HOUR);

        return $this->db->transaction(function () use ($fields): array {
            $asked = $fields['productId'] === null ? [] : $this->product($fields['productId'], $fields['variantId']);
            $next = $this->db->value("SELECT nextValue FROM document_sequences WHERE `key` = 'ENQUIRY' FOR UPDATE")
                ?? throw new \LogicException('The ENQUIRY sequence is missing. Run seed.php.');
            $this->db->run("UPDATE document_sequences SET nextValue = nextValue + 1 WHERE `key` = 'ENQUIRY'");
            $number = sprintf('ENQ-%06d', $next);
            $now = Clock::now();
            $this->db->insert('enquiries', $asked + $fields + [
                'id' => Uuid::v7(), 'enquiryNumber' => $number, 'kind' => $asked === [] ? 'MESSAGE' : 'QUOTE',
                'createdAt' => $now, 'updatedAt' => $now,
            ]);

            return ['enquiryNumber' => $number];
        });
    }

    /** @return array<string, mixed> what the enquiry keeps of the product; only what the website shows can be asked about */
    private function product(string $productId, ?string $variantId): array
    {
        $product = $this->db->one(
            'SELECT name AS productName, unit FROM products WHERE id = ? AND isPublished = 1 AND archivedAt IS NULL',
            [$productId],
        ) ?? throw AppError::fields(['productId' => 'This product is no longer on the website.']);
        if ($variantId === null) {
            return $product;
        }
        $variant = $this->db->one(
            'SELECT label AS variantLabel, sku FROM product_variants WHERE id = ? AND productId = ? AND isActive = 1',
            [$variantId, $productId],
        ) ?? throw AppError::fields(['variantId' => 'This option is no longer available. Choose another one.']);

        return $product + $variant;
    }

    /**
     * @param array{q: ?string, status: ?string, kind: ?string, page: int, pageSize: int} $query
     * @return array{items: list<array<string, mixed>>, page: int, pageSize: int, total: int}
     */
    public function list(StaffActor $actor, array $query): array
    {
        $actor->assertCan('enquiries.view');
        $where = '1 = 1';
        $params = [];
        foreach (['status', 'kind'] as $column) {
            if ($query[$column] !== null) {
                $where .= " AND e.$column = ?";
                $params[] = $query[$column];
            }
        }
        $q = (string) $query['q'];
        // a number typed with spaces or +91 is one word
        $isNumber = preg_match('/^\+?[0-9\s-]+$/', $q) === 1;
        $words = $isNumber
            ? [preg_replace('/^(\+91|0)/', '', (string) preg_replace('/[\s-]/', '', $q))]
            : preg_split('/\s+/u', $q, flags: PREG_SPLIT_NO_EMPTY);
        foreach ($words ?: [] as $word) {
            $where .= " AND CONCAT_WS(' ', e.enquiryNumber, e.name, SUBSTRING(e.mobile, 4), e.email, e.productName, e.sku) LIKE ?";
            $params[] = '%' . addcslashes((string) $word, '%_\\') . '%';
        }

        $rows = $this->db->all(
            "SELECT e.id, e.enquiryNumber, e.kind, e.status, e.name, e.mobile, e.productName, e.variantLabel, e.createdAt, s.name AS assignedTo
             FROM enquiries e LEFT JOIN staff s ON s.id = e.assignedToId
             WHERE $where ORDER BY e.createdAt DESC, e.id DESC LIMIT ? OFFSET ?",
            [...$params, $query['pageSize'], ($query['page'] - 1) * $query['pageSize']],
        );

        return [
            'items' => array_map(fn (array $row) => ['createdAt' => Clock::toApi($row['createdAt'])] + $row, $rows),
            'page' => $query['page'],
            'pageSize' => $query['pageSize'],
            'total' => $this->db->value("SELECT COUNT(*) FROM enquiries e WHERE $where", $params),
        ];
    }

    /** @return array<string, mixed> */
    public function detail(StaffActor $actor, string $id): array
    {
        $actor->assertCan('enquiries.view');
        $row = $this->db->one(
            'SELECT e.*, s.name AS assignedTo FROM enquiries e LEFT JOIN staff s ON s.id = e.assignedToId WHERE e.id = ?',
            [$id],
        ) ?? throw AppError::notFound();
        $events = $this->db->all(
            'SELECT v.id, v.fromStatus, v.toStatus, v.note, v.createdAt, s.name AS staffName
             FROM enquiry_events v JOIN staff s ON s.id = v.staffId WHERE v.enquiryId = ? ORDER BY v.createdAt, v.id',
            [$id],
        );

        return ['createdAt' => Clock::toApi($row['createdAt']), 'updatedAt' => Clock::toApi($row['updatedAt'])] + $row + [
            'events' => array_map(fn (array $event) => ['createdAt' => Clock::toApi($event['createdAt'])] + $event, $events),
            // whoever answers enquiries may not be allowed to ask for the staff themselves
            'staff' => $this->db->all("SELECT id, name FROM staff WHERE status = 'ACTIVE' ORDER BY name, id"),
        ];
    }

    /**
     * @param array<string, mixed> $fields updatedAt and the fields that were sent
     * @return array{id: string, updatedAt: string}
     */
    public function update(StaffActor $actor, Context $ctx, string $id, array $fields): array
    {
        $actor->assertCan('enquiries.manage');

        return $this->db->transaction(function () use ($actor, $ctx, $id, $fields): array {
            $enquiry = $this->db->one('SELECT * FROM enquiries WHERE id = ? FOR UPDATE', [$id]) ?? throw AppError::notFound();
            CatalogueRecords::assertVersion('enquiry', $enquiry, $fields['updatedAt']);
            $note = $fields['note'] ?? null;
            $changes = array_filter(
                array_intersect_key($fields, ['status' => 0, 'assignedToId' => 0]),
                fn (mixed $value, string $key) => $value !== $enquiry[$key],
                ARRAY_FILTER_USE_BOTH,
            );
            if (isset($changes['assignedToId']) && $this->db->value('SELECT status FROM staff WHERE id = ? LOCK IN SHARE MODE', [$changes['assignedToId']]) !== 'ACTIVE') {
                throw AppError::fields(['assignedToId' => 'Choose one from the list.']);
            }

            $updatedAt = CatalogueRecords::nextUpdatedAt($enquiry['updatedAt']);
            (new CatalogueRecords($this->db))->change('enquiries', $id, $changes + ['updatedAt' => $updatedAt]);
            if (isset($changes['status']) || $note !== null) {
                $this->db->insert('enquiry_events', [
                    'id' => Uuid::v7(), 'enquiryId' => $id, 'staffId' => $actor->id,
                    'fromStatus' => isset($changes['status']) ? $enquiry['status'] : null, 'toStatus' => $changes['status'] ?? null,
                    'note' => $note, 'createdAt' => Clock::now(),
                ]);
            }
            // the note itself stays with the enquiry: the log can never be cleaned up
            $this->audit->write(
                $actor,
                $ctx,
                $changes === [] && $note !== null ? 'enquiry.note_added' : 'enquiry.updated',
                'enquiry',
                $id,
                array_intersect_key($enquiry, $changes),
                $changes,
            );

            return ['id' => $id, 'updatedAt' => Clock::toApi(Clock::forDb($updatedAt))];
        });
    }
}
