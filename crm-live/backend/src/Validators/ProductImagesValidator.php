<?php

declare(strict_types=1);

namespace App\Validators;

final class ProductImagesValidator implements Validator
{
    public static function read(Input $in): array
    {
        ProductFields::refuseOnProduct($in);
        // a forgotten list must not remove every photo
        if (!$in->has('images')) {
            $in->fail('images', 'Fill in this field.');
        }
        $seen = [];

        return [
            'version' => $in->int('version', 1, PHP_INT_MAX),
            'images' => $in->list('images', function (Input $row) use (&$seen): array {
                $uploadId = $row->uuid('uploadId');
                if ($uploadId !== null && isset($seen[$uploadId])) {
                    $row->fail('uploadId', 'This photo is already in the list.');
                }
                $seen[$uploadId ?? ''] = true;

                return ['uploadId' => $uploadId, 'alt' => $row->text('alt', 200, required: false), 'variantId' => $row->uuid('variantId', required: false)];
            }, max: 20),
        ];
    }
}
