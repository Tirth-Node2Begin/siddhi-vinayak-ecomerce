<?php

declare(strict_types=1);

namespace App\Validators;

final class PasswordChangeValidator implements Validator
{
    /** Whether the new one is good enough: Passwords::problem() */
    public static function read(Input $in): array
    {
        $in->only('currentPassword', 'newPassword');

        return ['currentPassword' => $in->password('currentPassword'), 'newPassword' => $in->password('newPassword')];
    }
}
