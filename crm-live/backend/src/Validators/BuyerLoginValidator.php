<?php

declare(strict_types=1);

namespace App\Validators;

final class BuyerLoginValidator implements Validator
{
    public static function read(Input $in): array
    {
        $in->only('email', 'password');

        return ['email' => $in->email('email'), 'password' => $in->password('password')];
    }
}
