<?php

declare(strict_types=1);

namespace App\Services;

use App\Auth\StaffActor;
use App\Http\AppError;
use App\Support\Clock;
use App\Support\Db;

/** What the CRM reads of the purchases (backend.md §8.9). PurchaseService makes the changes. */
final class PurchaseQueryService
{
    private const SORTS = [
        'purchaseNumber:desc' => 'p.purchaseNumber DESC',
        'purchaseNumber:asc' => 'p.purchaseNumber',
        'vendorInvoiceDate:desc' => 'p.vendorInvoiceDate DESC, p.purchaseNumber DESC',
        'vendorInvoiceDate:asc' => 'p.vendorInvoiceDate, p.purchaseNumber',
        'totalPaise:desc' => 'p.totalPaise DESC, p.purchaseNumber DESC',
        'totalPaise:asc' => 'p.totalPaise, p.purchaseNumber',
    ];

    public function __construct(private readonly Db $db)
    {
    }

    /**
     * @param array{q: ?string, status: ?string, vendor: ?string, from: ?string, to: ?string, sort: string, page: int, pageSize: int} $query
     * @return array{items: list<array<string, mixed>>, page: int, pageSize: int, total: int}
     */
    public function list(StaffActor $actor, array $query): array
    {
        $actor->assertCan('purchases.view');
        $where = ['1 = 1'];
        $params = [];
        foreach (preg_split('/\s+/u', $query['q'] ?? '', flags: PREG_SPLIT_NO_EMPTY) ?: [] as $word) {
            $where[] = "CONCAT_WS(' ', p.purchaseNumber, v.name, p.vendorInvoiceNumber) LIKE ?";
            $params[] = '%' . addcslashes($word, '%_\\') . '%';
        }
        $conditions = ['status' => 'p.status = ?', 'vendor' => 'p.vendorId = ?', 'from' => 'p.vendorInvoiceDate >= ?', 'to' => 'p.vendorInvoiceDate <= ?'];
        foreach ($conditions as $key => $condition) {
            if ($query[$key] !== null) {
                $where[] = $condition;
                $params[] = $query[$key];
            }
        }
        $from = 'FROM purchases p JOIN vendors v ON v.id = p.vendorId WHERE ' . implode(' AND ', $where);

        $rows = $this->db->all(
            "SELECT p.id, p.purchaseNumber, p.vendorId, v.name AS vendorName, p.vendorInvoiceNumber, p.vendorInvoiceDate, p.status, p.totalPaise, p.receivedAt
             $from ORDER BY " . self::SORTS[$query['sort']] . ' LIMIT ? OFFSET ?',
            [...$params, $query['pageSize'], ($query['page'] - 1) * $query['pageSize']],
        );

        return [
            'items' => array_map(fn (array $row) => ['receivedAt' => Clock::toApi($row['receivedAt'])] + $row, $rows),
            'page' => $query['page'],
            'pageSize' => $query['pageSize'],
            'total' => $this->db->value("SELECT COUNT(*) $from", $params),
        ];
    }

    /** @return array<string, mixed> */
    public function detail(StaffActor $actor, string $id): array
    {
        $actor->assertCan('purchases.view');
        $row = $this->db->one(
            'SELECT p.*, v.name AS vendorName, v.gstin, v.isActive, c.name AS createdBy, r.name AS receivedBy, u.originalName, u.mimeType, u.sizeBytes
             FROM purchases p JOIN vendors v ON v.id = p.vendorId JOIN staff c ON c.id = p.createdById
             LEFT JOIN staff r ON r.id = p.receivedById LEFT JOIN uploads u ON u.id = p.invoiceUploadId
             WHERE p.id = ?',
            [$id],
        ) ?? throw AppError::notFound();

        return [
            'id' => $row['id'],
            'version' => $row['version'],
            'purchaseNumber' => $row['purchaseNumber'],
            'status' => $row['status'],
            'vendor' => ['id' => $row['vendorId'], 'name' => $row['vendorName'], 'gstin' => $row['gstin'], 'isActive' => (bool) $row['isActive']],
            'vendorInvoiceNumber' => $row['vendorInvoiceNumber'],
            'vendorInvoiceDate' => $row['vendorInvoiceDate'],
            // the IDs were given out in the order of the lines (PurchaseService)
            'items' => $this->db->all(
                'SELECT i.variantId, v.sku, v.label AS variantLabel, v.productId, p.name AS productName, p.unit,
                    i.quantity, i.costPricePaise, i.gstRateBp, i.taxablePaise, i.taxPaise, i.totalPaise
                 FROM purchase_items i JOIN product_variants v ON v.id = i.variantId JOIN products p ON p.id = v.productId
                 WHERE i.purchaseId = ? ORDER BY i.id',
                [$id],
            ),
            'subtotalPaise' => $row['subtotalPaise'],
            'taxPaise' => $row['taxPaise'],
            'totalPaise' => $row['totalPaise'],
            'invoice' => $row['invoiceUploadId'] === null ? null : [
                'uploadId' => $row['invoiceUploadId'], 'name' => $row['originalName'], 'mimeType' => $row['mimeType'], 'sizeBytes' => $row['sizeBytes'],
            ],
            'notes' => $row['notes'],
            'createdAt' => Clock::toApi($row['createdAt']),
            'createdBy' => $row['createdBy'],
            'updatedAt' => Clock::toApi($row['updatedAt']),
            'receivedAt' => Clock::toApi($row['receivedAt']),
            'receivedBy' => $row['receivedBy'],
            'cancelledAt' => Clock::toApi($row['cancelledAt']),
            // it has no column of its own
            'cancelledBy' => $row['cancelledAt'] === null ? null : self::lastStaff($this->db, $id),
        ];
    }

    /** Who made the latest change to a purchase, from the activity log. */
    public static function lastStaff(Db $db, string $id): ?string
    {
        return $db->value(
            "SELECT s.name FROM audit_logs a JOIN staff s ON s.id = a.staffId
             WHERE a.entityType = 'purchase' AND a.entityId = ? ORDER BY a.createdAt DESC, a.id DESC LIMIT 1",
            [$id],
        );
    }
}
