<?php

declare(strict_types=1);

namespace App\Validators;

final class VendorListQueryValidator implements Validator
{
    public static function read(Input $in): array
    {
        $active = $in->oneOf('active', ['true', 'false'], required: false);

        return [
            'q' => $in->text('q', 200, required: false),
            'active' => $active === null ? null : $active === 'true',
            'page' => $in->int('page', 1, 1_000_000, required: false) ?? 1,
            'pageSize' => $in->int('pageSize', 1, 100, required: false) ?? 25,
        ];
    }
}
