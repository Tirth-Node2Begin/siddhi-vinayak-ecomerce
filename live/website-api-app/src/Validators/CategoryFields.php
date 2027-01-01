<?php

declare(strict_types=1);

namespace App\Validators;

/** What the two validators of categories share. */
final class CategoryFields
{
    /** @return mixed the clean value of one field of a category */
    public static function read(Input $in, string $key): mixed
    {
        return match ($key) {
            'name' => $in->text($key, 80),
            'slug' => $in->slug($key, max: 100),
            'parentId', 'imageUploadId' => $in->uuid($key, required: false),
            'description' => $in->multiline($key, 500, required: false),
            'sortOrder' => $in->int($key, 0, 9999),
        };
    }
}
