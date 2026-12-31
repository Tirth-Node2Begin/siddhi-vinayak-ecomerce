<?php

declare(strict_types=1);

namespace App\Validators;

/** Returns only the fields that were sent, and the version the staff member saw. */
final class RoleChangesValidator implements Validator
{
    public static function read(Input $in): array
    {
        $in->only('version', ...RoleValidator::FIELDS);
        $fields = ['version' => $in->int('version', 1, PHP_INT_MAX)];
        foreach (RoleValidator::FIELDS as $key) {
            if ($in->has($key)) {
                $fields[$key] = RoleValidator::field($in, $key);
            }
        }

        return $fields;
    }
}
