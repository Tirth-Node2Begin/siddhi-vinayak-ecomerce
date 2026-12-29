<?php

declare(strict_types=1);

namespace App\Services;

use App\Auth\StaffActor;
use App\Http\AppError;
use App\Support\Clock;
use App\Support\Db;

/** What the CRM reads of the orders (backend.md §8.10). The list and the steps come with the Orders step of crm-plan.md. */
final class OrderQueryService
{
    public function __construct(private readonly Db $db)
    {
    }

    /** @return array<string, mixed> */
    public function detail(StaffActor $actor, string $id): array
    {
        $actor->assertCan('orders.view');
        $row = $this->db->one(
            "SELECT o.*, IF(o.buyerType = 'RETAILER', COALESCE(p.businessName, u.name), u.name) AS buyerName,
                i.invoiceNumber, i.invoiceDate
             FROM orders o JOIN users u ON u.id = o.userId
             LEFT JOIN retailer_profiles p ON p.userId = o.userId LEFT JOIN invoices i ON i.orderId = o.id
             WHERE o.id = ?",
            [$id],
        ) ?? throw AppError::notFound();
        $items = $this->db->all(
            'SELECT id, productName, variantLabel, sku, unit, quantity, returnedQuantity, unitPricePaise, gstRateBp, taxablePaise, totalPaise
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
            ...$pick('invoiceGstin', 'customerNote'),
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
