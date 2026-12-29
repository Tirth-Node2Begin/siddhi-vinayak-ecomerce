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
