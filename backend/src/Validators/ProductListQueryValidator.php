<?php

declare(strict_types=1);

namespace App\Validators;

final class ProductListQueryValidator implements Validator
{
    public static function read(Input $in): array
    {
        return [
            'q' => $in->text('q', 200, required: false),
            'category' => $in->uuid('category', required: false),
            'brand' => $in->uuid('brand', required: false),
            'state' => $in->oneOf('state', ['draft', 'published', 'archived'], required: false),
            'sort' => $in->oneOf('sort', ['updatedAt:desc', 'updatedAt:asc', 'name:asc', 'name:desc'], required: false) ?? 'updatedAt:desc',
            'page' => $in->int('page', 1, 1_000_000, required: false) ?? 1,
            'pageSize' => $in->int('pageSize', 1, 100, required: false) ?? 25,
        ];
    }
}
