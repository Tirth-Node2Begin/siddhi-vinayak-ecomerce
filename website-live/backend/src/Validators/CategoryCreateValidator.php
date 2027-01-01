<?php

declare(strict_types=1);

namespace App\Validators;

final class CategoryCreateValidator implements Validator
{
    public static function read(Input $in): array
    {
        ProductFields::refuse($in, ['isActive']);
        $fields = [];
        foreach (['name', 'parentId', 'description', 'imageUploadId'] as $key) {
            $fields[$key] = CategoryFields::read($in, $key);
        }

        return $fields + [
            'slug' => $in->slug('slug', required: false, max: 100),
            'sortOrder' => $in->int('sortOrder', 0, 9999, required: false) ?? 0,
        ];
    }
}
