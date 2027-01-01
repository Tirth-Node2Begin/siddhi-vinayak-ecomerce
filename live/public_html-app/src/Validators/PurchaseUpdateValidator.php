<?php

declare(strict_types=1);

namespace App\Validators;

/** The version the staff member saw, and the whole draft: what is left out is removed. */
final class PurchaseUpdateValidator implements Validator
{
    public static function read(Input $in): array
    {
        return PurchaseVersionValidator::read($in) + PurchaseFields::read($in);
    }
}
