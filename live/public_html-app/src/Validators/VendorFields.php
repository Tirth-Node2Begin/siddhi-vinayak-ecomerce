<?php

declare(strict_types=1);

namespace App\Validators;

/** What the two validators of vendors share. Only the name is needed; anything else left empty becomes null. */
final class VendorFields
{
    public const KEYS = ['name', 'contactPerson', 'mobile', 'email', 'gstin', 'addressLine1', 'city', 'stateCode', 'pincode', 'notes'];

    /** @return string|null the clean value of one field of a vendor */
    public static function read(Input $in, string $key): ?string
    {
        return match ($key) {
            'name' => $in->text($key, 160),
            'contactPerson' => $in->text($key, 120, required: false),
            'mobile' => $in->mobile($key, required: false),
            'email' => $in->email($key, required: false),
            'gstin' => $in->gstin($key, required: false),
            'addressLine1' => $in->text($key, 160, required: false),
            'city' => $in->text($key, 80, required: false),
            'stateCode' => $in->state($key, required: false),
            'pincode' => $in->pincode($key, required: false),
            'notes' => $in->multiline($key, 500, required: false),
        };
    }
}
