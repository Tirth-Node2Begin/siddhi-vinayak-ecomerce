<?php

declare(strict_types=1);

namespace App\Validators;

final class ProductSpecsValidator implements Validator
{
    public static function read(Input $in): array
    {
        ProductFields::refuseOnProduct($in);
        if (!$in->has('specs')) {
            $in->fail('specs', 'Fill in this field.');
        }

        return ['version' => $in->int('version', 1, PHP_INT_MAX), 'specs' => ProductFields::pairs($in, 'specs', 50, 80, 200)];
    }
}
