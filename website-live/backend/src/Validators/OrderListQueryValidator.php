<?php

declare(strict_types=1);

namespace App\Validators;

final class OrderListQueryValidator implements Validator
{
    public const STATUSES = ['AWAITING_PAYMENT', 'PLACED', 'CONFIRMED', 'PACKED', 'DISPATCHED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'];

    public static function read(Input $in): array
    {
        // one, or several with commas
        $status = array_values(array_unique(explode(',', $in->text('status', 200, required: false) ?? '')));
        if ($status === ['']) {
            $status = [];
        } elseif (array_diff($status, self::STATUSES) !== []) {
            $in->fail('status', 'Choose one from the list.');
        }

        return [
            'q' => $in->text('q', 200, required: false),
            'status' => $status,
            'buyerType' => $in->oneOf('buyerType', ['CUSTOMER', 'RETAILER'], required: false),
            'paymentStatus' => $in->oneOf('paymentStatus', ['UNPAID', 'PAID', 'REFUND_PENDING', 'REFUNDED'], required: false),
            'from' => $in->date('from', required: false),
            'to' => $in->date('to', required: false),
            'sort' => $in->oneOf(
                'sort',
                ['createdAt:desc', 'createdAt:asc', 'totalPaise:desc', 'totalPaise:asc', 'orderNumber:desc', 'orderNumber:asc', 'statusSince:asc'],
                required: false,
            ) ?? 'createdAt:desc',
            'page' => $in->int('page', 1, 1_000_000, required: false) ?? 1,
            'pageSize' => $in->int('pageSize', 1, 100, required: false) ?? 25,
        ];
    }
}
