<?php

declare(strict_types=1);

namespace App\Validators;

/** For publish, unpublish, archive and restore. */
final class ProductVersionValidator implements Validator
{
    public static function read(Input $in): array
    {
        ProductFields::refuseOnProduct($in);

        return ['version' => $in->int('version', 1, PHP_INT_MAX)];
    }
}
