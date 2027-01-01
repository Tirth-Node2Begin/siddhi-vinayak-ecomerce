<?php

declare(strict_types=1);

namespace App\Validators;

final class ProductCreateValidator implements Validator
{
    public static function read(Input $in): array
    {
        ProductFields::refuseOnProduct($in);
        $fields = ['slug' => $in->slug('slug', required: false)];
        foreach (['name', 'brandId', 'categoryId', 'modelNumber', 'shortDescription', 'description', 'hsnCode', 'gstRateBp', 'unit', 'leadTime', 'datasheetUploadId'] as $key) {
            $fields[$key] = ProductFields::read($in, $key);
        }
        $fields['sellingMode'] = $in->has('sellingMode') ? ProductFields::read($in, 'sellingMode') : 'BUY_ONLINE';

        return $fields;
    }
}
