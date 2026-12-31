<?php

declare(strict_types=1);

namespace App\Services;

use App\Auth\StaffActor;
use App\Http\AppError;
use App\Support\Clock;
use App\Support\Db;

/** What the CRM reads of the stock (backend.md §8.9). StockService makes the changes. */
final class InventoryQueryService
{
    private const MOVEMENTS_PER_PAGE = 25;
    private const CURRENT = '(v.isActive = 1 AND p.archivedAt IS NULL)';
    // No variant is in both. The counts, the filter and the status of a row all go by these two.
    private const LOW = '(' . self::CURRENT . ' AND v.stockOnHand > 0 AND v.stockOnHand <= v.lowStockLevel)';
    private const OUT = '(' . self::CURRENT . ' AND v.stockOnHand = 0)';
    private const STOCK = ['low' => '(' . self::LOW . ' OR ' . self::OUT . ')', 'out' => self::OUT];
    private const SORTS = [
        'name:asc' => 'p.name, p.id, v.sortOrder, v.sku',
        'name:desc' => 'p.name DESC, p.id DESC, v.sortOrder, v.sku',
        'sku:asc' => 'v.sku',
        'sku:desc' => 'v.sku DESC',
        'stockOnHand:asc' => 'v.stockOnHand, v.sku',
        'stockOnHand:desc' => 'v.stockOnHand DESC, v.sku DESC',
    ];
    private const FROM = 'FROM product_variants v JOIN products p ON p.id = v.productId
        LEFT JOIN brands b ON b.id = p.brandId JOIN categories c ON c.id = p.categoryId';

    public function __construct(private readonly Db $db)
    {
    }

    /**
     * @param array{q: ?string, category: ?string, brand: ?string, stock: ?string, active: bool, sort: string, page: int, pageSize: int} $query
     * @return array{items: list<array<string, mixed>>, page: int, pageSize: int, total: int, counts: array{low: int, out: int}}
     */
    public function list(StaffActor $actor, array $query): array
    {
        $actor->assertCan('catalog.view');
        $where = ['1 = 1'];
        $params = [];
        foreach (preg_split('/\s+/u', $query['q'] ?? '', flags: PREG_SPLIT_NO_EMPTY) ?: [] as $word) {
            $where[] = "CONCAT_WS(' ', p.name, p.modelNumber, v.sku, v.label, b.name) LIKE ?";
            $params[] = '%' . addcslashes($word, '%_\\') . '%';
        }
        if ($query['category'] !== null) {
            $where[] = '(c.id = ? OR c.parentId = ?)';
            array_push($params, $query['category'], $query['category']);
        }
        if ($query['brand'] !== null) {
            $where[] = 'p.brandId = ?';
            $params[] = $query['brand'];
        }
        if ($query['stock'] !== null) {
            $where[] = self::STOCK[$query['stock']];
        }
        if ($query['active']) {
            $where[] = self::CURRENT;
        }
        $where = implode(' AND ', $where);

        return [
            'items' => $this->items(
                $actor,
                "$where ORDER BY " . self::SORTS[$query['sort']] . ' LIMIT ? OFFSET ?',
                [...$params, $query['pageSize'], ($query['page'] - 1) * $query['pageSize']],
            ),
            'page' => $query['page'],
            'pageSize' => $query['pageSize'],
            'total' => $this->db->value('SELECT COUNT(*) ' . self::FROM . " WHERE $where", $params),
            'counts' => $this->db->one(
                'SELECT COUNT(IF(' . self::LOW . ', 1, NULL)) AS low, COUNT(IF(' . self::OUT . ', 1, NULL)) AS `out`
                 FROM product_variants v JOIN products p ON p.id = v.productId',
            ),
        ];
    }

    /**
     * The history of one variant, the latest first, with the variant itself.
     *
     * @param array{type: ?string, from: ?string, to: ?string, page: int} $query
     * @return array{items: list<array<string, mixed>>, page: int, pageSize: int, total: int, variant: array<string, mixed>}
     */
    public function movements(StaffActor $actor, string $variantId, array $query): array
    {
        $actor->assertCan('catalog.view');
        $variant = $this->items($actor, 'v.id = ?', [$variantId])[0] ?? throw AppError::notFound();
        $where = 'm.variantId = ?';
        $params = [$variantId];
        if ($query['type'] !== null) {
            $where .= ' AND m.type = ?';
            $params[] = $query['type'];
        }
        if ($query['from'] !== null) {
            $where .= ' AND m.createdAt >= ?';
            $params[] = Clock::istDay($query['from']);
        }
        if ($query['to'] !== null) {
            $where .= ' AND m.createdAt < ?';
            $params[] = Clock::istDay($query['to'])->modify('+1 day');
        }
        $rows = $this->db->all(
            "SELECT m.id, m.createdAt, m.type, m.quantityChange, m.stockAfter, m.adjustmentReason, m.note, s.name AS staffName,
                m.orderId, o.orderNumber, m.purchaseId, u.purchaseNumber
             FROM stock_movements m LEFT JOIN staff s ON s.id = m.staffId
             LEFT JOIN orders o ON o.id = m.orderId LEFT JOIN purchases u ON u.id = m.purchaseId
             WHERE $where ORDER BY m.createdAt DESC, m.id DESC LIMIT ? OFFSET ?",
            [...$params, self::MOVEMENTS_PER_PAGE, ($query['page'] - 1) * self::MOVEMENTS_PER_PAGE],
        );
        $showOrders = $actor->can('orders.view');
        $showPurchases = $actor->can('purchases.view');

        return [
            'items' => array_map(fn (array $row) => [
                'id' => $row['id'],
                'createdAt' => Clock::toApi($row['createdAt']),
                'type' => $row['type'],
                'quantityChange' => $row['quantityChange'],
                'stockAfter' => $row['stockAfter'],
                'reason' => $row['adjustmentReason'],
                'note' => $row['note'],
                'staffName' => $row['staffName'],
                'order' => $showOrders && $row['orderId'] !== null ? ['id' => $row['orderId'], 'orderNumber' => $row['orderNumber']] : null,
                'purchase' => $showPurchases && $row['purchaseId'] !== null
                    ? ['id' => $row['purchaseId'], 'purchaseNumber' => $row['purchaseNumber']] : null,
            ], $rows),
            'page' => $query['page'],
            'pageSize' => self::MOVEMENTS_PER_PAGE,
            'total' => $this->db->value("SELECT COUNT(*) FROM stock_movements m WHERE $where", $params),
            'variant' => $variant,
        ];
    }

    /**
     * @param string $where from our own code, with what comes after it
     * @param list<mixed> $params
     * @return list<array<string, mixed>>
     */
    private function items(StaffActor $actor, string $where, array $params): array
    {
        // left out of the query too, not only of the answer
        $cost = $actor->can('cost_price.view') ? ', v.costPricePaise' : '';

        return $this->db->all(
            'SELECT v.id, v.sku, v.label AS variantLabel, p.id AS productId, p.name AS productName, p.modelNumber,
                b.name AS brandName, c.name AS categoryName, p.unit, p.gstRateBp, v.stockOnHand, v.lowStockLevel,
                CASE WHEN NOT ' . self::CURRENT . " THEN 'DISCONTINUED' WHEN " . self::OUT . " THEN 'OUT'
                    WHEN " . self::LOW . " THEN 'LOW' ELSE 'IN_STOCK' END AS status$cost
             " . self::FROM . " WHERE $where",
            $params,
        );
    }
}
