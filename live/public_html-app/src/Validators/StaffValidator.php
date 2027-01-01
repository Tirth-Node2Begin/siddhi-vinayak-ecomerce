<?php

declare(strict_types=1);

namespace App\Validators;

final class StaffValidator implements Validator
{
    public static function read(Input $in): array
    {
        $in->only('name', 'email', 'mobile', 'roleId');

        return [
            'name' => $in->text('name', 120),
            'email' => $in->email('email'),
            'mobile' => $in->mobile('mobile', required: false),
            'roleId' => $in->uuid('roleId'),
        ];
    }
}
