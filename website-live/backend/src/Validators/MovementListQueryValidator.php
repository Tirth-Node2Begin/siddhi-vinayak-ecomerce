<?php

declare(strict_types=1);

namespace App\Validators;

final class MovementListQueryValidator implements Validator
{
    private const TYPES = ['PURCHASE_RECEIVED', 'ORDER_PLACED', 'ORDER_CANCELLED', 'RETURN', 'ADJUSTMENT'];

    public static function read(Input $in): array
    {
        return [
            'type' => $in->oneOf('type', self::TYPES, required: false),
            'from' => $in->date('from', required: false),
            'to' => $in->date('to', required: false),
            'page' => $in->int('page', 1, 1_000_000, required: false) ?? 1,
        ];
    }
}
