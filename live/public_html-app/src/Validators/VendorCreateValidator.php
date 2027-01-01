<?php

declare(strict_types=1);

namespace App\Validators;

final class VendorCreateValidator implements Validator
{
    public static function read(Input $in): array
    {
        ProductFields::refuse($in, ['isActive']); // a new vendor is active
        $fields = [];
        foreach (VendorFields::KEYS as $key) {
            $fields[$key] = VendorFields::read($in, $key);
        }

        return $fields;
    }
}
