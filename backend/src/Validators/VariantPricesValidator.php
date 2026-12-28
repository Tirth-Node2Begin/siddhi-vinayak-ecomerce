<?php

declare(strict_types=1);

namespace App\Validators;

final class VariantPricesValidator implements Validator
{
    public static function read(Input $in): array
    {
        ProductFields::refuse($in, [...ProductFields::NEVER, ...VariantFields::KEYS]);
        // null means "no price"; a forgotten one must not remove it
        foreach (ProductFields::PRICES as $key) {
            if (!$in->has($key)) {
                $in->fail($key, 'Fill in this field.');
            }
        }

        return ['version' => $in->int('version', 1, PHP_INT_MAX)] + ProductFields::prices($in);
    }
}
