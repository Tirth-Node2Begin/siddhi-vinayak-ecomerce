<?php

declare(strict_types=1);

namespace App\Validators;

final class VariantCreateValidator implements Validator
{
    public static function read(Input $in): array
    {
        ProductFields::refuse($in, ProductFields::NEVER);
        $fields = [];
        foreach (['sku', 'label', 'options', 'lowStockLevel'] as $key) {
            $fields[$key] = VariantFields::read($in, $key);
        }

        return $fields + [
            'sortOrder' => $in->int('sortOrder', 0, 10_000, required: false),
            'isActive' => $in->bool('isActive', required: false) ?? true,
        ] + ProductFields::prices($in);
    }
}
