<?php

declare(strict_types=1);

namespace App\Validators;

final class FileQueryValidator implements Validator
{
    public static function read(Input $in): array
    {
        return ['download' => $in->oneOf('download', ['0', '1'], required: false) === '1'];
    }
}
