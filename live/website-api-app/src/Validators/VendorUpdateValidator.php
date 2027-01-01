<?php

declare(strict_types=1);

namespace App\Validators;

/** Returns only the fields that were sent, and the version (updatedAt) the staff member saw. */
final class VendorUpdateValidator implements Validator
{
    public static function read(Input $in): array
    {
        $fields = ['updatedAt' => $in->text('updatedAt', 30)];
        foreach (VendorFields::KEYS as $key) {
            if ($in->has($key)) {
                $fields[$key] = VendorFields::read($in, $key);
            }
        }
        if ($in->has('isActive')) {
            $fields['isActive'] = $in->bool('isActive');
        }

        return $fields;
    }
}
