<?php

declare(strict_types=1);

namespace App\Validators;

final class CustomerListQueryValidator implements Validator
{
    public static function read(Input $in): array
    {
        return [
            'q' => $in->text('q', 200, required: false),
            'type' => $in->oneOf('type', ['CUSTOMER', 'RETAILER'], required: false),
            'city' => $in->text('city', 80, required: false),
            'from' => $in->date('from', required: false),
            'to' => $in->date('to', required: false),
            'minOrders' => $in->int('minOrders', 0, 2_147_483_647, required: false),
            'maxOrders' => $in->int('maxOrders', 0, 2_147_483_647, required: false),
            'sort' => $in->oneOf(
                'sort',
                ['createdAt:desc', 'createdAt:asc', 'name:asc', 'name:desc', 'orderCount:desc', 'orderCount:asc'],
                required: false,
            ) ?? 'createdAt:desc',
            'page' => $in->int('page', 1, 1_000_000, required: false) ?? 1,
            'pageSize' => $in->int('pageSize', 1, 100, required: false) ?? 25,
        ];
    }
}
