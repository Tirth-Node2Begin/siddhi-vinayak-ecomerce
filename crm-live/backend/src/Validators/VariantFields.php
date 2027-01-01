<?php

declare(strict_types=1);

namespace App\Validators;

/** The fields of a variant without its prices, for adding and editing one. */
final class VariantFields
{
    public const KEYS = ['sku', 'label', 'options', 'lowStockLevel', 'sortOrder', 'isActive'];

    /** @return mixed the clean value of one field */
    public static function read(Input $in, string $key): mixed
    {
        return match ($key) {
            'sku' => $in->sku($key),
            'label' => $in->text($key, 120),
            'options' => ProductFields::pairs($in, $key, 10, 40, 80),
            'lowStockLevel' => $in->int($key, 0, 1_000_000),
            'sortOrder' => $in->int($key, 0, 10_000),
            'isActive' => $in->bool($key),
        };
    }
}
