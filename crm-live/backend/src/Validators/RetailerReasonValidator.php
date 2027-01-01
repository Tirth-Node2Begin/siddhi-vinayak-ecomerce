<?php

declare(strict_types=1);

namespace App\Validators;

/** For reject and suspend. */
final class RetailerReasonValidator implements Validator
{
    public static function read(Input $in): array
    {
        return RetailerStepValidator::read($in) + ['reason' => $in->multiline('reason', 500)];
    }
}
