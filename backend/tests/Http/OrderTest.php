<?php

declare(strict_types=1);

namespace Tests\Http;

use App\Support\Uuid;

/** GET /crm/orders/{id}: the order that a customer's history leads to. */
final class OrderTest extends ApiTestCase
{
    public function testAnOrderOpensWithItsBuyerLinesAndHistory(): void
    {
        $staff = $this->staff(['orders.view', 'customers.view']);
        $buyer = $this->buyer('APPROVED');
        $id = Uuid::v7();
        $this->db->insert('orders', [
            'id' => $id, 'orderNumber' => 'T-' . substr($id, -12), 'userId' => $buyer['id'], 'buyerType' => 'RETAILER', 'status' => 'DISPATCHED',
            'paymentMethod' => 'ONLINE', 'paymentStatus' => 'PAID', 'subtotalPaise' => 10_000, 'cgstPaise' => 900, 'sgstPaise' => 900, 'totalPaise' => 11_800,
            'taxType' => 'INTRA_STATE', 'placeOfSupplyStateCode' => '24', 'shipName' => 'Test Receiver', 'shipMobile' => '+919000000999',
            'shipLine1' => '1 Test Road', 'shipCity' => 'Surat', 'shipStateCode' => '24', 'shipPincode' => '395001',
            'deliveryMethod' => 'COURIER', 'carrierName' => 'Demo Courier', 'trackingNumber' => 'T1', 'expectedDeliveryDate' => '2026-12-30',
            'createdAt' => '2026-12-24 10:12:00.000000',
        ]);
        $first = Uuid::v7();
        $this->db->insert('order_events', ['id' => $first, 'orderId' => $id, 'kind' => 'STATUS_CHANGE', 'toStatus' => 'PLACED', 'actorType' => 'USER', 'userId' => $buyer['id'], 'createdAt' => '2026-12-24 10:12:00.000000']);
        $this->db->insert('order_events', ['id' => Uuid::v7(), 'orderId' => $id, 'kind' => 'STATUS_CHANGE', 'fromStatus' => 'PLACED', 'toStatus' => 'CONFIRMED', 'actorType' => 'STAFF', 'staffId' => $staff['id'], 'createdAt' => '2026-12-24 11:00:00.000000']);
        foreach (['FAILED', 'CAPTURED'] as $status) {
            $this->db->insert('payments', ['id' => Uuid::v7(), 'orderId' => $id, 'provider' => 'MANUAL', 'amountPaise' => 11_800, 'status' => $status, 'reference' => $status, 'capturedAt' => '2026-12-24 10:13:00.000000']);
        }

        $response = $this->send("GET /crm/orders/$id", cookies: $staff['cookies']);
        self::assertSame(200, $response->status, $response->body);
        $order = json_decode($response->body, true);
        self::assertSame($buyer['id'], $order['userId']);
        self::assertSame(['Test Electricals', 'Test Receiver', 'Surat', 11_800], [$order['buyerName'], $order['contactName'], $order['city'], $order['totalPaise']]);
        self::assertSame('2026-12-24T10:12:00.000Z', $order['createdAt']);
        self::assertSame(['method' => 'COURIER', 'carrierName' => 'Demo Courier', 'trackingNumber' => 'T1', 'vehicleNumber' => null, 'ewayBillNumber' => null, 'expectedDeliveryDate' => '2026-12-30'], $order['delivery']);
        self::assertSame(['Test Buyer', 'Test Staff'], array_column($order['events'], 'actorName'));
        self::assertSame(['CAPTURED'], array_column($order['payments'], 'reference'));
        self::assertNull($order['invoice']);

        $clerk = $this->staff(['orders.view']);
        $restricted = $this->send("GET /crm/orders/$id", cookies: $clerk['cookies']);
        self::assertSame(200, $restricted->status);
        self::assertNull(json_decode($restricted->body, true)['userId']);
    }
}
