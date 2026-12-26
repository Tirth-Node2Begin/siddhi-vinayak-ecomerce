<?php

declare(strict_types=1);

namespace App\Support;

/** GSTIN rules (backend.md §7.11). frontend/src/shared/gst.ts has the same; shared-tests/gstin.json runs against both. */
final class Gstin
{
    /** GST state codes. The browser's copy: frontend/src/shared/constants.ts */
    public const STATES = [
        '01' => 'Jammu and Kashmir',
        '02' => 'Himachal Pradesh',
        '03' => 'Punjab',
        '04' => 'Chandigarh',
        '05' => 'Uttarakhand',
        '06' => 'Haryana',
        '07' => 'Delhi',
        '08' => 'Rajasthan',
        '09' => 'Uttar Pradesh',
        '10' => 'Bihar',
        '11' => 'Sikkim',
        '12' => 'Arunachal Pradesh',
        '13' => 'Nagaland',
        '14' => 'Manipur',
        '15' => 'Mizoram',
        '16' => 'Tripura',
        '17' => 'Meghalaya',
        '18' => 'Assam',
        '19' => 'West Bengal',
        '20' => 'Jharkhand',
        '21' => 'Odisha',
        '22' => 'Chhattisgarh',
        '23' => 'Madhya Pradesh',
        '24' => 'Gujarat',
        '26' => 'Dadra and Nagar Haveli and Daman and Diu',
        '27' => 'Maharashtra',
        '29' => 'Karnataka',
        '30' => 'Goa',
        '31' => 'Lakshadweep',
        '32' => 'Kerala',
        '33' => 'Tamil Nadu',
        '34' => 'Puducherry',
        '35' => 'Andaman and Nicobar Islands',
        '36' => 'Telangana',
        '37' => 'Andhra Pradesh',
        '38' => 'Ladakh',
    ];

    private const FORMAT = '/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/D';
    private const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

    /** Checks the format, the state code and the check digit. Expects upper case without spaces. */
    public static function isValid(string $gstin): bool
    {
        return preg_match(self::FORMAT, $gstin) === 1
            && isset(self::STATES[substr($gstin, 0, 2)])
            && self::checkDigit(substr($gstin, 0, 14)) === $gstin[14];
    }

    /** The PAN of the business: characters 3 to 12. */
    public static function pan(string $gstin): string
    {
        return substr($gstin, 2, 10);
    }

    public static function checkDigit(string $first14): string
    {
        $sum = 0;
        foreach (str_split($first14) as $i => $character) {
            $product = strpos(self::DIGITS, $character) * ($i % 2 + 1);
            $sum += intdiv($product, 36) + $product % 36;
        }

        return self::DIGITS[(36 - $sum % 36) % 36];
    }
}
