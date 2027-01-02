<?php

declare(strict_types=1);

namespace App\Validators;

final class OrderCancelValidator implements Validator
{
    /** `from` is the status the staff member saw. */
    public static function read(Input $in): array
    {
        $in->only('from', 'reason');

        return ['from' => $in->oneOf('from', OrderListQueryValidator::STATUSES), 'reason' => $in->text('reason', 300)];
    }
}
