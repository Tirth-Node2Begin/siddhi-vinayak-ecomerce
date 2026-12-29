<?php

declare(strict_types=1);

namespace App\Validators;

/** Returns only the fields that were sent, and the version (updatedAt) the staff member saw. */
final class CategoryUpdateValidator implements Validator
{
    public static function read(Input $in): array
    {
        ProductFields::refuse($in, ['isActive']);
        $fields = ['updatedAt' => $in->text('updatedAt', 30)];
        foreach (['name', 'slug', 'parentId', 'description', 'imageUploadId', 'sortOrder'] as $key) {
            if ($in->has($key)) {
                $fields[$key] = CategoryFields::read($in, $key);
            }
        }

        return $fields;
    }
}
