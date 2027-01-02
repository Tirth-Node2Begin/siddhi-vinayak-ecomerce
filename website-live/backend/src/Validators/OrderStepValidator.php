<?php

declare(strict_types=1);

namespace App\Validators;

use App\Support\Clock;

/** The step of an order (backend.md §7.6). The browser has the same rules: frontend/src/shared/schemas/order-step.ts */
final class OrderStepValidator implements Validator
{
    public static function read(Input $in): array
    {
        $in->only('from', 'to', 'note', 'receiverName', 'delivery');
        $to = $in->oneOf('to', ['CONFIRMED', 'PACKED', 'DISPATCHED', 'OUT_FOR_DELIVERY', 'DELIVERED']);

        return [
            'from' => $in->oneOf('from', OrderListQueryValidator::STATUSES),
            'to' => $to,
            'note' => $in->text('note', 500, required: false),
            'receiverName' => $in->text('receiverName', 120, required: false),
            'delivery' => $to === 'DISPATCHED' ? $in->object('delivery', self::delivery(...)) : null,
        ];
    }

    /** @return array<string, ?string> */
    private static function delivery(Input $in): array
    {
        $in->only('method', 'carrierName', 'trackingNumber', 'vehicleNumber', 'ewayBillNumber', 'expectedDeliveryDate');
        $method = $in->oneOf('method', ['OWN_VEHICLE', 'COURIER', 'TRANSPORT']);
        $byCarrier = $method === 'COURIER' || $method === 'TRANSPORT';
        $date = $in->date('expectedDeliveryDate');
        if ($date !== null && $date < Clock::toIst(Clock::now())->format('Y-m-d')) {
            $in->fail('expectedDeliveryDate', 'Choose today or a later date.');
        }
        $eway = $in->text('ewayBillNumber', 20, required: false);
        if ($eway !== null && !preg_match('/^[0-9]{12}$/D', $eway)) {
            $in->fail('ewayBillNumber', 'Enter the 12 digits of the e-way bill.');
        }

        return [
            'method' => $method,
            'carrierName' => $byCarrier ? $in->text('carrierName', 80) : null,
            'trackingNumber' => $byCarrier ? $in->text('trackingNumber', 60) : null,
            'vehicleNumber' => $method === 'OWN_VEHICLE' ? $in->text('vehicleNumber', 20) : null,
            'ewayBillNumber' => $eway,
            'expectedDeliveryDate' => $date,
        ];
    }
}
