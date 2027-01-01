<?php

declare(strict_types=1);

namespace App\Validators;

final class StaffLoginValidator implements Validator
{
    public static function read(Input $in): array
    {
        return ['email' => $in->email('email'), 'password' => $in->password('password')];
    }
}
