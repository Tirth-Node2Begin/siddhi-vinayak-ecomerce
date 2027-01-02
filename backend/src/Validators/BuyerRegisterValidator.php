<?php

declare(strict_types=1);

namespace App\Validators;

final class BuyerRegisterValidator implements Validator
{
    /** Whether the password is good enough: Passwords::problem() */
    public static function read(Input $in): array
    {
        $in->only('name', 'mobile', 'email', 'password');

        return ['name' => $in->text('name', 80), 'mobile' => $in->mobile('mobile'), 'email' => $in->email('email'), 'password' => $in->password('password')];
    }
}
