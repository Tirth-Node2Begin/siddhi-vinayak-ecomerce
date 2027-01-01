<?php

declare(strict_types=1);

namespace App\Validators;

final class SettingValidator implements Validator
{
    public static function read(Input $in): array
    {
        $in->only('updatedAt', 'value');

        return [
            'updatedAt' => $in->text('updatedAt', 30, required: false),
            // the service reads it with the rules of its key
            'value' => $in->object('value', fn (Input $value) => $value),
        ];
    }
}
