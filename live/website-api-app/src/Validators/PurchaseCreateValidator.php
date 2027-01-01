<?php

declare(strict_types=1);

namespace App\Validators;

final class PurchaseCreateValidator implements Validator
{
    public static function read(Input $in): array
    {
        return PurchaseFields::read($in);
    }
}
