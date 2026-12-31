<?php

declare(strict_types=1);

namespace App\Validators;

final class InventoryListQueryValidator implements Validator
{
    private const SORTS = ['name:asc', 'name:desc', 'sku:asc', 'sku:desc', 'stockOnHand:asc', 'stockOnHand:desc'];

    public static function read(Input $in): array
    {
        return [
            'q' => $in->text('q', 200, required: false),
            'category' => $in->uuid('category', required: false),
            'brand' => $in->uuid('brand', required: false),
            'stock' => $in->oneOf('stock', ['low', 'out'], required: false),
            'active' => $in->oneOf('active', ['true'], required: false) !== null,
            'sort' => $in->oneOf('sort', self::SORTS, required: false) ?? 'name:asc',
            'page' => $in->int('page', 1, 1_000_000, required: false) ?? 1,
            'pageSize' => $in->int('pageSize', 1, 100, required: false) ?? 25,
        ];
    }
}
