<?php

declare(strict_types=1);

namespace App\Services;

use App\Auth\StaffActor;
use App\Http\AppError;
use App\Support\Clock;
use App\Support\Db;

/** What the CRM and the buyers read of the orders (backend.md §8.6 and §8.10). OrderService changes them. */
final class OrderQueryService
{
    private const BUYER_NAME = "IF(o.buyerType = 'RETAILER', COALESCE(p.businessName, u.name), u.name)";
    /** Since when it has the status it has */
    private const STATUS_SINCE = "COALESCE(CASE o.status WHEN 'PLACED' THEN o.placedAt WHEN 'CONFIRMED' THEN o.confirmedAt WHEN 'PACKED' THEN o.packedAt
        WHEN 'DISPATCHED' THEN o.dispatchedAt WHEN 'OUT_FOR_DELIVERY' THEN o.outForDeliveryAt WHEN 'DELIVERED' THEN o.deliveredAt
        WHEN 'CANCELLED' THEN o.cancelledAt END, o.createdAt)";
    private const SORTS = [
        'createdAt:desc' => 'o.createdAt DESC, o.id DESC',
        'createdAt:asc' => 'o.createdAt, o.id',
        'totalPaise:desc' => 'o.totalPaise DESC, o.id DESC',
        'totalPaise:asc' => 'o.totalPaise, o.id',
        'orderNumber:desc' => 'o.orderNumber DESC',
        'orderNumber:asc' => 'o.orderNumber',
        'statusSince:asc' => 'statusSince, o.id',
    ];
    /** shortcut: the website shows them all on one page, add pages when a buyer has more */
    private const PER_BUYER = 200;

    public function __construct(private readonly Db $db)
    {
    }

    /**
     * @param array{q: ?string, status: list<string>, buyerType: ?string, paymentStatus: ?string, from: ?string, to: ?string, sort: string, page: int, pageSize: int} $query
     * @return array{items: list<array<string, mixed>>, page: int, pageSize: int, total: int}
     */
    public function list(StaffActor $actor, array $query): array
    {
        $actor->assertCan('orders.view');
        $where = '1 = 1';
        $params = [];
        if ($query['status'] !== []) {
            $where .= ' AND o.status IN (' . implode(', ', array_fill(0, count($query['status']), '?')) . ')';
            $params = $query['status'];
        }
        foreach (['buyerType', 'paymentStatus'] as $column) {
            if ($query[$column] !== null) {
                $where .= " AND o.$column = ?";
                $params[] = $query[$column];
            }
        }
        if ($query['from'] !== null) {
            $where .= ' AND o.createdAt >= ?';
            $params[] = Clock::istDay($query['from']);
        }
        if ($query['to'] !== null) {
            $where .= ' AND o.createdAt < ?';
            $params[] = Clock::istDay($query['to'])->modify('+1 day');
        }
        $q = (string) $query['q'];
        // a number typed with spaces or +91 is one word
        $words = preg_match('/^\+?[0-9\s-]+$/', $q) === 1
            ? [preg_replace('/^(\+91|0)(?=[0-9]{10}$)/', '', (string) preg_replace('/[\s-]/', '', $q))]
            : preg_split('/\s+/u', $q, flags: PREG_SPLIT_NO_EMPTY);
        foreach ($words ?: [] as $word) {
            $where .= " AND CONCAT_WS(' ', o.orderNumber, u.name, p.businessName, o.shipName, SUBSTRING(o.shipMobile, 4)) LIKE ?";
            $params[] = '%' . addcslashes((string) $word, '%_\\') . '%';
        }
        $from = "FROM orders o JOIN users u ON u.id = o.userId LEFT JOIN retailer_profiles p ON p.userId = o.userId WHERE $where";

        $rows = $this->db->all(
            'SELECT o.id, o.orderNumber, o.createdAt, o.buyerType, ' . self::BUYER_NAME . ' AS buyerName, o.shipCity AS city, o.status, ' . self::STATUS_SINCE . " AS statusSince,
                o.paymentMethod, o.paymentStatus, (SELECT COUNT(*) FROM order_items i WHERE i.orderId = o.id) AS itemCount, o.totalPaise
             $from ORDER BY " . self::SORTS[$query['sort']] . ' LIMIT ? OFFSET ?',
            [...$params, $query['pageSize'], ($query['page'] - 1) * $query['pageSize']],
        );

        return [
            'items' => array_map(fn (array $row) => ['createdAt' => Clock::toApi($row['createdAt']), 'statusSince' => Clock::toApi($row['statusSince'])] + $row, $rows),
            'page' => $query['page'],
            'pageSize' => $query['pageSize'],
            'total' => $this->db->value("SELECT COUNT(*) $from", $params),
        ];
    }

    /**
     * For the buyer's own account, the latest first. An online order that was never paid for is not one of them.
     * Runs as sv_store. Staff notes that are not for the buyer stay out.
     *
     * @return list<array<string, mixed>>
     */
    public function ofBuyer(string $userId, ?string $orderNumber = null): array
    {
        $orders = $this->db->all(
            'SELECT id, orderNumber, status, placedAt, shipName, shipMobile, shipLine1, shipLine2, shipLandmark, shipCity, shipStateCode, shipPincode,
                invoiceGstin, invoiceBusinessName, customerNote
             FROM orders WHERE userId = ? AND placedAt IS NOT NULL' . ($orderNumber === null ? '' : ' AND orderNumber = ?') . '
             ORDER BY placedAt DESC, id DESC LIMIT ' . self::PER_BUYER,
            $orderNumber === null ? [$userId] : [$userId, $orderNumber],
        );
        if ($orders === []) {
            return [];
        }
        $ids = array_column($orders, 'id');
        $marks = implode(', ', array_fill(0, count($ids), '?'));
        $items = $events = [];
        foreach ($this->db->all(
            "SELECT i.orderId, p.slug AS productSlug, i.variantId, i.productName, i.variantLabel, i.unit, i.quantity, i.note
             FROM order_items i JOIN product_variants v ON v.id = i.variantId JOIN products p ON p.id = v.productId
             WHERE i.orderId IN ($marks) ORDER BY i.orderId, i.id",
            $ids,
        ) as $item) {
            $items[$item['orderId']][] = array_diff_key($item, ['orderId' => 0]);
        }
        foreach ($this->db->all(
            "SELECT orderId, toStatus AS status, note, createdAt AS at FROM order_events
             WHERE orderId IN ($marks) AND toStatus IS NOT NULL AND visibleToBuyer = 1 ORDER BY createdAt, id",
            $ids,
        ) as $event) {
            $events[$event['orderId']][] = ['status' => $event['status'], 'at' => Clock::toApi($event['at']), 'note' => $event['note']];
        }
        $settings = SettingsService::read($this->db, 'orders');

        return array_map(fn (array $order) => ['placedAt' => Clock::toApi($order['placedAt'])] + array_diff_key($order, ['id' => 0]) + [
            'canCancel' => OrderService::buyerCanCancel($order['status'], $settings),
            'items' => $items[$order['id']] ?? [],
            'events' => $events[$order['id']] ?? [],
        ], $orders);
    }

    /** @return array<string, mixed> */
    public function detail(StaffActor $actor, string $id): array
    {
        $actor->assertCan('orders.view');
        $row = $this->db->one(
            "SELECT o.*, " . self::BUYER_NAME . " AS buyerName,
                i.invoiceNumber, i.invoiceDate
             FROM orders o JOIN users u ON u.id = o.userId
             LEFT JOIN retailer_profiles p ON p.userId = o.userId LEFT JOIN invoices i ON i.orderId = o.id
             WHERE o.id = ?",
            [$id],
        ) ?? throw AppError::notFound();
        $items = $this->db->all(
            'SELECT id, productName, variantLabel, sku, unit, quantity, returnedQuantity, unitPricePaise, gstRateBp, taxablePaise, totalPaise, note
             FROM order_items WHERE orderId = ? ORDER BY id',
            [$id],
        );
        $events = $this->db->all(
            'SELECT e.id, e.kind, e.fromStatus, e.toStatus, e.note, COALESCE(s.name, u.name) AS actorName, e.createdAt
             FROM order_events e LEFT JOIN staff s ON s.id = e.staffId LEFT JOIN users u ON u.id = e.userId
             WHERE e.orderId = ? ORDER BY e.createdAt, e.id',
            [$id],
        );
        $payments = $this->db->all(
            "SELECT id, method, amountPaise, COALESCE(reference, providerPaymentId) AS reference, COALESCE(capturedAt, createdAt) AS receivedAt
             FROM payments WHERE orderId = ? AND status = 'CAPTURED' ORDER BY receivedAt, id",
            [$id],
        );
        $refunds = $this->db->all('SELECT id, amountPaise, note, createdAt FROM refunds WHERE orderId = ? ORDER BY createdAt, id', [$id]);
        $pick = fn (string ...$keys): array => array_replace(array_flip($keys), array_intersect_key($row, array_flip($keys)));
        $dated = fn (array $rows, string $key): array => array_map(fn (array $one) => [$key => Clock::toApi($one[$key])] + $one, $rows);

        return [
            ...$pick('id', 'orderNumber', 'buyerType', 'buyerName', 'status', 'paymentMethod', 'paymentStatus', 'totalPaise', 'version'),
            'userId' => $actor->can('customers.view') ? $row['userId'] : null,
            'createdAt' => Clock::toApi($row['createdAt']),
            'city' => $row['shipCity'],
            'itemCount' => count($items),
            'contactName' => $row['shipName'],
            'mobile' => $row['shipMobile'],
            'address' => [
                'line1' => $row['shipLine1'], 'line2' => $row['shipLine2'], 'landmark' => $row['shipLandmark'],
                'city' => $row['shipCity'], 'stateCode' => $row['shipStateCode'], 'pincode' => $row['shipPincode'],
            ],
            ...$pick('invoiceGstin', 'invoiceBusinessName', 'customerNote'),
            'items' => $items,
            ...$pick('subtotalPaise', 'deliveryChargePaise', 'cgstPaise', 'sgstPaise', 'igstPaise', 'roundOffPaise'),
            'delivery' => $row['deliveryMethod'] === null ? null : [
                'method' => $row['deliveryMethod'],
                ...$pick('carrierName', 'trackingNumber', 'vehicleNumber', 'ewayBillNumber', 'expectedDeliveryDate'),
            ],
            ...$pick('receiverName', 'cancelReason'),
            'events' => $dated($events, 'createdAt'),
            'payments' => $dated($payments, 'receivedAt'),
            'refunds' => $dated($refunds, 'createdAt'),
            'invoice' => $row['invoiceNumber'] === null ? null : $pick('invoiceNumber', 'invoiceDate'),
        ];
    }
}
