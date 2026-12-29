<?php

declare(strict_types=1);

namespace App\Validators;

final class BrandCreateValidator implements Validator
{
    public static function read(Input $in): array
    {
        ProductFields::refuse($in, ['isActive']); // a new brand is active

        return [
            'name' => $in->text('name', 80),
            'slug' => $in->slug('slug', required: false, max: 100),
            'logoUploadId' => $in->uuid('logoUploadId', required: false),
        ];
    }
}
