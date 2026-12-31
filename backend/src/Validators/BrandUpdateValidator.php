<?php

declare(strict_types=1);

namespace App\Validators;

/** Returns only the fields that were sent, and the version (updatedAt) the staff member saw. */
final class BrandUpdateValidator implements Validator
{
    public static function read(Input $in): array
    {
        $fields = ['updatedAt' => $in->text('updatedAt', 30)];
        foreach (['name', 'slug', 'logoUploadId', 'isActive'] as $key) {
            if ($in->has($key)) {
                $fields[$key] = match ($key) {
                    'name' => $in->text($key, 80),
                    'slug' => $in->slug($key, max: 100),
                    'logoUploadId' => $in->uuid($key, required: false),
                    'isActive' => $in->bool($key),
                };
            }
        }

        return $fields;
    }
}
