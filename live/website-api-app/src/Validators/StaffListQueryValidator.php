<?php

declare(strict_types=1);

namespace App\Validators;

final class StaffListQueryValidator implements Validator
{
    public static function read(Input $in): array
    {
        return [
            'q' => $in->text('q', 200, required: false),
            'state' => $in->oneOf('state', ['ACTIVE', 'LOCKED', 'DEACTIVATED'], required: false),
            'roleId' => $in->uuid('roleId', required: false),
            'page' => $in->int('page', 1, 1_000_000, required: false) ?? 1,
            'pageSize' => $in->int('pageSize', 1, 100, required: false) ?? 25,
        ];
    }
}
