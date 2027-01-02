<?php

declare(strict_types=1);

namespace App\Services;

use App\Auth\StaffActor;
use App\Auth\StoreSession;
use App\Http\AppError;
use App\Http\Context;
use App\Http\RateLimit;
use App\Support\Clock;
use App\Support\Db;
use App\Support\Gst;
use App\Support\Gstin;
use App\Support\Uuid;

/**
 * Everything that changes an order (backend.md §7.4, §7.6 and §7.7): the website places and cancels, staff move it on.
 * place() and cancelByBuyer() run as sv_store, so they may only use what that user may (scripts/local.mjs, STORE_RIGHTS).
 */
final class OrderService
{
    /** What staff can do next. OUT_FOR_DELIVERY may be skipped. */
    private const STEPS = [
        'PLACED' => ['CONFIRMED'],
        'CONFIRMED' => ['PACKED'],
        'PACKED' => ['DISPATCHED'],
        'DISPATCHED' => ['OUT_FOR_DELIVERY', 'DELIVERED'],
        'OUT_FOR_DELIVERY' => ['DELIVERED'],
    ];
    private const STAMPS = [
        'CONFIRMED' => 'confirmedAt', 'PACKED' => 'packedAt', 'DISPATCHED' => 'dispatchedAt',
        'OUT_FOR_DELIVERY' => 'outForDeliveryAt', 'DELIVERED' => 'deliveredAt',
    ];
    private const MESSAGES = ['CONFIRMED' => 'order.confirmed', 'DISPATCHED' => 'order.dispatched', 'DELIVERED' => 'order.delivered'];
    private const STAFF_MAY_CANCEL = ['AWAITING_PAYMENT', 'PLACED', 'CONFIRMED', 'PACKED'];
    /** Goods worth more than this need an e-way bill */
    private const EWAY_BILL_ABOVE_PAISE = 5_000_000;
    /** Below the limit of the column */
    private const MAX_TOTAL_PAISE = 2_000_000_000;
    private const PER_HOUR = 30;

    public function __construct(
        private readonly Db $db,
        private readonly StockService $stock,
        private readonly NotificationService $notifications,
        private readonly AuditService $audit,
        private readonly RateLimit $rateLimit,
    ) {
    }

    /**
     * Prices, names and tax come from the catalogue. The buyer sends only what, how many and where to.
     *
     * @param array{addressId: string, items: list<array{variantId: string, quantity: int, note: ?string}>, invoiceBusinessName: ?string, invoiceGstin: ?string, customerNote: ?string} $body
     * @return array{orderNumber: string}
     */
    public function place(StoreSession $session, array $body): array
    {
        if ($session->isApprovedRetailer) {
            throw new AppError('FORBIDDEN', "Retailer accounts can't be used on the website yet. Contact us to order.");
        }
        $this->rateLimit->hit("order:$session->userId", self::PER_HOUR, 3600);

        return $this->db->transaction(function (Db $db) use ($session, $body): array {
            $address = $db->one('SELECT * FROM addresses WHERE id = ? AND userId = ?', [$body['addressId'], $session->userId])
                ?? throw AppError::fields(['addressId' => 'Choose where to deliver.']);
            $delivery = SettingsService::read($db, 'delivery');
            $prefixes = $delivery['serviceablePincodePrefixes'];
            if ($prefixes !== [] && !array_filter($prefixes, fn (string $prefix) => str_starts_with($address['pincode'], $prefix))) {
                throw AppError::fields(['addressId' => "We don't deliver to this pincode yet. Contact us."]);
            }

            $orderId = Uuid::v7();
            $quantities = [];
            foreach ($body['items'] as $item) {
                $quantities[$item['variantId']] = ($quantities[$item['variantId']] ?? 0) + $item['quantity'];
            }
            // the stock first: it locks the variants, so their prices can't change until the order is saved
            $balances = $this->stock->sell($quantities);

            $taxType = Gst::taxType($address['stateCode'], SettingsService::read($db, 'company')['stateCode']);
            $variants = $this->variants(array_keys($quantities));
            $lines = [];
            foreach ($body['items'] as $item) {
                ['rate' => $rate, 'price' => $price] = $variants[$item['variantId']];
                $lines[] = $variants[$item['variantId']]['copy'] + [
                    'id' => Uuid::v7(), 'orderId' => $orderId, 'variantId' => $item['variantId'], 'quantity' => $item['quantity'],
                    'unitPricePaise' => $price, 'gstRateBp' => $rate, 'note' => $item['note'],
                ] + Gst::line($price, $item['quantity'], $rate, $taxType);
            }
            $isFree = array_sum(array_column($lines, 'taxablePaise')) >= $delivery['freeAboveTaxablePaise'];
            $totals = Gst::totals(
                $lines,
                $isFree ? 0 : $delivery['flatChargePaise'],
                $delivery['gstRateBp'],
                $taxType,
                SettingsService::read($db, 'orders')['roundTotalToRupee'],
            );
            if ($totals['totalPaise'] > self::MAX_TOTAL_PAISE) {
                throw new AppError('CONFLICT', 'This order is too large to place here. Contact us for a quote.');
            }

            $next = $db->value("SELECT nextValue FROM document_sequences WHERE `key` = 'ORDER' FOR UPDATE")
                ?? throw new \LogicException('The ORDER sequence is missing. Run seed.php.');
            $db->run("UPDATE document_sequences SET nextValue = nextValue + 1 WHERE `key` = 'ORDER'");
            $number = sprintf('SV-%06d', $next);
            $now = Clock::now();
            $db->insert('orders', $totals + [
                'id' => $orderId, 'orderNumber' => $number, 'userId' => $session->userId, 'buyerType' => 'CUSTOMER', 'status' => 'PLACED',
                'paymentMethod' => 'ON_CONFIRMATION', 'taxType' => $taxType, 'placeOfSupplyStateCode' => $address['stateCode'],
                'shipName' => $address['contactName'], 'shipMobile' => $address['mobile'], 'shipLine1' => $address['line1'],
                'shipLine2' => $address['line2'], 'shipLandmark' => $address['landmark'], 'shipCity' => $address['city'],
                'shipStateCode' => $address['stateCode'], 'shipPincode' => $address['pincode'],
                'invoiceGstin' => $body['invoiceGstin'], 'invoiceBusinessName' => $body['invoiceBusinessName'], 'customerNote' => $body['customerNote'],
                'placedAt' => $now, 'createdAt' => $now, 'updatedAt' => $now,
            ]);
            foreach ($lines as $line) {
                $db->insert('order_items', $line);
            }
            $this->stock->recordSale($orderId, $quantities, $balances);
            $this->addEvent($orderId, null, 'PLACED', null, $session->userId);

            return ['orderNumber' => $number];
        });
    }

    public function cancelByBuyer(StoreSession $session, string $orderNumber, string $reason): void
    {
        $this->db->transaction(function (Db $db) use ($session, $orderNumber, $reason): void {
            $order = $db->one('SELECT * FROM orders WHERE orderNumber = ? AND userId = ? FOR UPDATE', [$orderNumber, $session->userId])
                ?? throw AppError::notFound();
            if (!self::buyerCanCancel($order['status'], SettingsService::read($db, 'orders'))) {
                throw new AppError('INVALID_STATUS_TRANSITION', "This order can't be cancelled any more. Contact us instead.", ['currentStatus' => $order['status']]);
            }
            $this->cancel($order, $reason, null, $session->userId);
        });
    }

    /** @param array<string, mixed> $settings settings.orders */
    public static function buyerCanCancel(string $status, array $settings): bool
    {
        return $status === 'PLACED' || ($status === 'CONFIRMED' && $settings['buyerCanCancelUntil'] === 'CONFIRMED');
    }

    /** @param array{from: string, reason: string} $body */
    public function cancelByStaff(StaffActor $actor, Context $ctx, string $id, array $body): void
    {
        $actor->assertCan('orders.cancel');
        $this->db->transaction(function () use ($actor, $ctx, $id, $body): void {
            $order = $this->open($id, $body['from']);
            if (!in_array($order['status'], self::STAFF_MAY_CANCEL, true)) {
                throw new AppError('INVALID_STATUS_TRANSITION', "This order can't be cancelled any more.", ['currentStatus' => $order['status']]);
            }
            $this->cancel($order, $body['reason'], $actor, null);
            $this->notify($order, 'order.cancelled', ['reason' => $body['reason']]);
            $this->audit->write($actor, $ctx, 'order.cancelled_by_staff', 'order', $id, ['status' => $order['status']], [
                'status' => 'CANCELLED', 'cancelReason' => $body['reason'],
            ]);
        });
    }

    /**
     * The next step. Who did it and when is kept in order_events, not in the activity log.
     *
     * @param array{from: string, to: string, note: ?string, receiverName: ?string, delivery: ?array<string, ?string>} $body
     */
    public function move(StaffActor $actor, string $id, array $body): void
    {
        $actor->assertCan('orders.update_status');
        $this->db->transaction(function (Db $db) use ($actor, $id, $body): void {
            $order = $this->open($id, $body['from']);
            $to = $body['to'];
            if (!in_array($to, self::STEPS[$order['status']] ?? [], true)) {
                throw new AppError('INVALID_STATUS_TRANSITION', "This order can't move to that step.", ['currentStatus' => $order['status']]);
            }
            $now = Clock::now();
            $changes = ['status' => $to, self::STAMPS[$to] => $now];
            $delivery = null;
            if ($to === 'DISPATCHED') {
                $delivery = $body['delivery'];
                if ($order['totalPaise'] > self::EWAY_BILL_ABOVE_PAISE && $delivery['ewayBillNumber'] === null) {
                    throw AppError::fields(['delivery.ewayBillNumber' => 'Enter the 12 digits of the e-way bill.']);
                }
                $changes += ['deliveryMethod' => $delivery['method']] + array_diff_key($delivery, ['method' => 0]);
                $this->takeInvoiceNumber($id);
            }
            if ($to === 'DELIVERED') {
                $changes['receiverName'] = $body['receiverName'];
            }
            $this->change($id, $changes);
            $this->addEvent($id, $order['status'], $to, $actor, null, $body['note'], $delivery);
            if (isset(self::MESSAGES[$to])) {
                $this->notify($order, self::MESSAGES[$to], $delivery ?? []);
            }
        });
    }

    /** @return array<string, mixed> the order, locked, if it is still as the staff member saw it */
    private function open(string $id, string $from): array
    {
        $order = $this->db->one('SELECT * FROM orders WHERE id = ? FOR UPDATE', [$id]) ?? throw AppError::notFound();
        if ($order['status'] !== $from) {
            throw new AppError('INVALID_STATUS_TRANSITION', 'This order was already changed. Here is the latest.', ['currentStatus' => $order['status']]);
        }

        return $order;
    }

    /** @param array<string, mixed> $order a locked row */
    private function cancel(array $order, string $reason, ?StaffActor $actor, ?string $userId): void
    {
        $this->stock->putBack($order['id'], $actor);
        $this->change($order['id'], [
            'status' => 'CANCELLED', 'cancelledAt' => Clock::now(), 'cancelledBy' => $actor === null ? 'USER' : 'STAFF', 'cancelReason' => $reason,
        ] + ($order['paymentStatus'] === 'PAID' ? ['paymentStatus' => 'REFUND_PENDING'] : []));
        $this->addEvent($order['id'], $order['status'], 'CANCELLED', $actor, $userId, $reason);
    }

    /** @param array<string, mixed> $changes column => value; the names come from this class */
    private function change(string $id, array $changes): void
    {
        $set = implode(', ', array_map(fn (string $column) => "$column = ?", array_keys($changes)));
        $this->db->run("UPDATE orders SET $set, version = version + 1 WHERE id = ?", [...array_values($changes), $id]);
    }

    /** @param array<string, mixed>|null $data */
    private function addEvent(string $orderId, ?string $from, string $to, ?StaffActor $actor, ?string $userId, ?string $note = null, ?array $data = null): void
    {
        $this->db->insert('order_events', [
            'id' => Uuid::v7(), 'orderId' => $orderId, 'fromStatus' => $from, 'toStatus' => $to, 'kind' => 'STATUS_CHANGE', 'note' => $note,
            'data' => $data === null ? null : json_encode($data, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
            'actorType' => $actor === null ? 'USER' : 'STAFF', 'staffId' => $actor?->id, 'userId' => $userId, 'createdAt' => Clock::now(),
        ]);
    }

    /** The number is permanent, and there is never a gap: it is taken in the transaction that dispatches. */
    private function takeInvoiceNumber(string $orderId): void
    {
        $company = SettingsService::read($this->db, 'company');
        if (($company['gstin'] ?? '') === '') {
            throw new AppError('VALIDATION_FAILED', 'Fill in the company GSTIN under Settings first. The invoice needs it.');
        }
        $now = Clock::now();
        $year = Clock::financialYear($now);
        $key = "INVOICE:$year";
        $this->db->run('INSERT INTO document_sequences (`key`, nextValue) VALUES (?, 1) ON DUPLICATE KEY UPDATE nextValue = nextValue', [$key]);
        $sequence = $this->db->value('SELECT nextValue FROM document_sequences WHERE `key` = ? FOR UPDATE', [$key]);
        $this->db->run('UPDATE document_sequences SET nextValue = nextValue + 1 WHERE `key` = ?', [$key]);
        $this->db->insert('invoices', [
            'id' => Uuid::v7(), 'orderId' => $orderId,
            'invoiceNumber' => sprintf('%s/%s/%05d', SettingsService::read($this->db, 'invoice')['prefix'], substr($year, 2), $sequence),
            'financialYear' => $year, 'sequence' => $sequence, 'invoiceDate' => Clock::toIst($now)->format('Y-m-d'),
            'companySnapshot' => json_encode($company, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE), 'createdAt' => $now,
        ]);
    }

    /**
     * @param array<string, mixed> $order
     * @param array<string, mixed> $payload
     */
    private function notify(array $order, string $template, array $payload): void
    {
        $user = $this->db->one('SELECT id, email, mobile FROM users WHERE id = ?', [$order['userId']]);
        $this->notifications->queueForBuyer($template, $user, ['orderNumber' => $order['orderNumber']] + $payload);
    }

    /**
     * @param list<string> $ids
     * @return array<string, array{price: int, rate: int, copy: array<string, string>}>
     */
    private function variants(array $ids): array
    {
        $marks = implode(', ', array_fill(0, count($ids), '?'));
        $found = [];
        foreach ($this->db->all(
            "SELECT v.id, v.label, v.sku, v.customerPricePaise, p.name, p.hsnCode, p.unit, p.gstRateBp
             FROM product_variants v JOIN products p ON p.id = v.productId WHERE v.id IN ($marks)",
            $ids,
        ) as $row) {
            $found[$row['id']] = [
                'price' => $row['customerPricePaise'],
                'rate' => $row['gstRateBp'],
                'copy' => ['productName' => $row['name'], 'variantLabel' => $row['label'], 'sku' => $row['sku'], 'hsnCode' => $row['hsnCode'], 'unit' => $row['unit']],
            ];
        }

        return $found;
    }
}
