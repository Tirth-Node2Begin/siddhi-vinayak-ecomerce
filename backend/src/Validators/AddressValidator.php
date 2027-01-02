<?php

declare(strict_types=1);

namespace App\Validators;

final class AddressValidator implements Validator
{
    /** An address is always sent whole. Without line2 and landmark they are emptied. */
    public static function read(Input $in): array
    {
        $in->only('label', 'contactName', 'mobile', 'line1', 'line2', 'landmark', 'city', 'stateCode', 'pincode', 'isDefault');

        return [
            'label' => $in->text('label', 40, required: false),
            'contactName' => $in->text('contactName', 120),
            'mobile' => $in->mobile('mobile'),
            'line1' => $in->text('line1', 160),
            'line2' => $in->text('line2', 160, required: false),
            'landmark' => $in->text('landmark', 120, required: false),
            'city' => $in->text('city', 80),
            'stateCode' => $in->state('stateCode'),
            'pincode' => $in->pincode('pincode'),
            'isDefault' => $in->bool('isDefault', required: false) ?? false,
        ];
    }
}
