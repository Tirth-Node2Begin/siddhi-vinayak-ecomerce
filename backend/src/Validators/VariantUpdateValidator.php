<?php

declare(strict_types=1);

namespace App\Validators;

/** Returns only the fields that were sent. */
final class VariantUpdateValidator implements Validator
{
    public static function read(Input $in): array
    {
        ProductFields::refuse($in, [...ProductFields::PRICES, ...ProductFields::NEVER]);
        $fields = ['version' => $in->int('version', 1, PHP_INT_MAX)];
        foreach (VariantFields::KEYS as $key) {
            if ($in->has($key)) {
                $fields[$key] = VariantFields::read($in, $key);
            }
        }

        return $fields;
    }
}
