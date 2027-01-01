<?php

declare(strict_types=1);

namespace App\Validators;

/** Returns only the fields that were sent. */
final class ProductUpdateValidator implements Validator
{
    public static function read(Input $in): array
    {
        ProductFields::refuseOnProduct($in);
        $fields = ['version' => $in->int('version', 1, PHP_INT_MAX)];
        foreach (['name', 'slug', 'brandId', 'categoryId', 'modelNumber', 'shortDescription', 'description', 'hsnCode', 'gstRateBp', 'unit', 'sellingMode', 'leadTime', 'datasheetUploadId'] as $key) {
            if ($in->has($key)) {
                $fields[$key] = ProductFields::read($in, $key);
            }
        }

        return $fields;
    }
}
