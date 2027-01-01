<?php

declare(strict_types=1);

namespace App\Validators;

/** For receive and cancel. */
final class PurchaseVersionValidator implements Validator
{
    public static function read(Input $in): array
    {
        return ['version' => $in->int('version', 1, PHP_INT_MAX)];
    }
}
