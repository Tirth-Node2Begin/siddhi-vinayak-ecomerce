<?php

declare(strict_types=1);

namespace App\Validators;

/** For approve and reactivate: the status the staff member saw, and the version of the application (updatedAt). */
final class RetailerStepValidator implements Validator
{
    public const STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED'];

    public static function read(Input $in): array
    {
        return ['from' => $in->oneOf('from', self::STATUSES), 'updatedAt' => $in->text('updatedAt', 30)];
    }
}
