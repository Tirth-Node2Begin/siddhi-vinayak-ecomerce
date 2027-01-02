<?php

declare(strict_types=1);

namespace App\Validators;

final class BuyerProfileValidator implements Validator
{
    private const MAX_PHOTO = 80_000;

    public static function read(Input $in): array
    {
        $in->only('name', 'mobile', 'businessName', 'gstin', 'photo');
        $photo = $in->text('photo', self::MAX_PHOTO, required: false);
        // it goes into an <img> as it is, so nothing but a JPEG gets in
        if ($photo !== null && !preg_match('~^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$~D', $photo)) {
            $in->fail('photo', "That photo couldn't be used. Try another one.");
        }

        return [
            'name' => $in->text('name', 80), 'mobile' => $in->mobile('mobile'),
            'businessName' => $in->text('businessName', 120, required: false), 'gstin' => $in->gstin('gstin', required: false), 'photo' => $photo,
        ];
    }
}
