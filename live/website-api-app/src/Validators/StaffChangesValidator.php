<?php

declare(strict_types=1);

namespace App\Validators;

/** Returns only the fields that were sent, and the version (updatedAt) the staff member saw. The email never changes. */
final class StaffChangesValidator implements Validator
{
    public static function read(Input $in): array
    {
        $in->only('updatedAt', 'name', 'mobile', 'roleId');
        $fields = ['updatedAt' => $in->text('updatedAt', 30)];
        if ($in->has('name')) {
            $fields['name'] = $in->text('name', 120);
        }
        if ($in->has('mobile')) {
            $fields['mobile'] = $in->mobile('mobile', required: false);
        }
        if ($in->has('roleId')) {
            $fields['roleId'] = $in->uuid('roleId');
        }

        return $fields;
    }
}
