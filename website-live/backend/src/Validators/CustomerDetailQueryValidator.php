<?php

declare(strict_types=1);

namespace App\Validators;

final class CustomerDetailQueryValidator implements Validator
{
    public static function read(Input $in): array
    {
        return ['ordersPage' => $in->int('ordersPage', 1, 1_000_000, required: false) ?? 1];
    }
}
