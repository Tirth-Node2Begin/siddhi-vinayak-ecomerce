<?php

declare(strict_types=1);

namespace App\Validators;

final class OrderReasonValidator implements Validator
{
    public static function read(Input $in): array
    {
        $in->only('reason');

        return ['reason' => $in->text('reason', 300)];
    }
}
