<?php

declare(strict_types=1);

namespace App\Validators;

final class RetailerListQueryValidator implements Validator
{
    public static function read(Input $in): array
    {
        return [
            'q' => $in->text('q', 200, required: false),
            'status' => $in->oneOf('status', RetailerStepValidator::STATUSES, required: false),
            'city' => $in->text('city', 80, required: false),
            'from' => $in->date('from', required: false),
            'to' => $in->date('to', required: false),
            'page' => $in->int('page', 1, 1_000_000, required: false) ?? 1,
            'pageSize' => $in->int('pageSize', 1, 100, required: false) ?? 25,
        ];
    }
}
