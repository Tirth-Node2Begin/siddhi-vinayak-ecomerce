<?php

declare(strict_types=1);

namespace App\Validators;

use App\Services\SettingsService;
use App\Services\StoreCatalogue;
use App\Support\Gstin;
use App\Support\PriceRules;

/** The rules of each settings key. The same as frontend/src/shared/schemas/settings.ts. */
final class SettingRules
{
    private const DISPLAYS = ['INCL_GST', 'PLUS_GST'];

    /**
     * @param key-of<SettingsService::DEFAULTS> $key
     * @return array<string, mixed> the value to save; it counts only after $in->check()
     */
    public static function read(string $key, Input $in): array
    {
        self::whole($in, SettingsService::DEFAULTS[$key]);

        return match ($key) {
            'company' => self::company($in),
            'invoice' => [
                'prefix' => self::invoicePrefix($in, 'prefix'),
                'footerNote' => $in->multiline('footerNote', 500, required: false) ?? '',
                'terms' => $in->multiline('terms', 2000, required: false) ?? '',
            ],
            'pricing' => [
                'customerDisplay' => $in->oneOf('customerDisplay', self::DISPLAYS),
                'retailerDisplay' => $in->oneOf('retailerDisplay', self::DISPLAYS),
                'allowedGstRatesBp' => self::gstRates($in),
            ],
            'delivery' => [
                'flatChargePaise' => self::paise($in, 'flatChargePaise'),
                'freeAboveTaxablePaise' => self::paise($in, 'freeAboveTaxablePaise'),
                'gstRateBp' => $in->int('gstRateBp', 0, 4000),
                'serviceablePincodePrefixes' => self::pincodePrefixes($in, 'serviceablePincodePrefixes'),
            ],
            'payments' => self::payments($in),
            'orders' => [
                'buyerCanCancelUntil' => $in->oneOf('buyerCanCancelUntil', ['PLACED', 'CONFIRMED']),
                'buyerCancelReasons' => self::reasons($in, 'buyerCancelReasons'),
                'staffCancelReasons' => self::reasons($in, 'staffCancelReasons'),
                'roundTotalToRupee' => $in->bool('roundTotalToRupee'),
            ],
            'retailers' => ['rejectReasons' => self::reasons($in, 'rejectReasons')],
            'notifications' => [
                'smsEnabled' => $in->bool('smsEnabled'),
                'whatsappEnabled' => $in->bool('whatsappEnabled'),
                'staffAlertEmails' => self::noDoubles($in, 'staffAlertEmails', $in->values('staffAlertEmails', fn (Input $list, string $i) => $list->email($i), max: 20)),
            ],
            'website' => ['heroProduct' => $in->oneOf('heroProduct', StoreCatalogue::HERO_PRODUCTS)],
        };
    }

    public static function ifsc(Input $in, string $key): ?string
    {
        return self::code($in, $key, '/^[A-Z]{4}0[A-Z0-9]{6}$/D', 'Enter an IFSC like SBIN0001234.');
    }

    public static function accountNumber(Input $in, string $key): ?string
    {
        return self::code($in, $key, '/^[0-9]{6,18}$/D', 'Enter the account number, digits only.');
    }

    /** Short, so the whole number fits in the 16 characters that GST allows: SV/26-27/00001 */
    public static function invoicePrefix(Input $in, string $key): ?string
    {
        return self::code($in, $key, '/^[A-Z0-9]{1,4}$/D', 'Use 1 to 4 letters or digits.');
    }

    public static function pincodePrefix(Input $in, string $key): ?string
    {
        return self::code($in, $key, '/^[1-9][0-9]{0,5}$/D', 'Enter the first digits of a pincode.');
    }

    /** @return array<string, mixed> */
    private static function company(Input $in): array
    {
        $company = [
            'legalName' => $in->text('legalName', 160),
            'gstin' => $in->gstin('gstin', required: false),
            'pan' => $in->pan('pan', required: false),
            'stateCode' => $in->state('stateCode'),
            'address' => $in->object('address', function (Input $address): array {
                self::whole($address, SettingsService::DEFAULTS['company']['address']);

                return [
                    'line1' => $address->text('line1', 160),
                    'line2' => $address->text('line2', 160, required: false),
                    'city' => $address->text('city', 80),
                    'pincode' => $address->pincode('pincode'),
                ];
            }),
            'phone' => $in->mobile('phone'),
            'whatsapp' => $in->mobile('whatsapp'),
            'email' => $in->email('email'),
            'bank' => $in->object('bank', function (Input $bank): array {
                self::whole($bank, SettingsService::BANK);

                return [
                    'name' => $bank->text('name', 120),
                    'accountNumber' => self::accountNumber($bank, 'accountNumber'),
                    'ifsc' => self::ifsc($bank, 'ifsc'),
                    'branch' => $bank->text('branch', 120),
                ];
            }, required: false),
            'logoUploadId' => $in->uuid('logoUploadId', required: false),
        ];
        if ($company['gstin'] !== null) {
            if ($company['pan'] !== null && $company['pan'] !== Gstin::pan($company['gstin'])) {
                $in->fail('pan', 'This PAN does not match the GSTIN.');
            }
            // it decides between CGST + SGST and IGST
            if ($company['stateCode'] !== null && $company['stateCode'] !== substr($company['gstin'], 0, 2)) {
                $in->fail('stateCode', 'The GSTIN belongs to another state.');
            }
        }

        return $company;
    }

    /** @return array<string, mixed> */
    private static function payments(Input $in): array
    {
        $payments = [
            'onlineEnabled' => $in->bool('onlineEnabled'),
            'codEnabled' => $in->bool('codEnabled'),
            'codPincodePrefixes' => self::pincodePrefixes($in, 'codPincodePrefixes'),
            'paymentWindowMinutes' => $in->int('paymentWindowMinutes', 10, 1440),
        ];
        if ($payments['codEnabled'] && $payments['codPincodePrefixes'] === []) {
            $in->fail('codPincodePrefixes', 'Add at least one pincode area, or switch cash on delivery off.');
        }

        return $payments;
    }

    private static function paise(Input $in, string $key): ?int
    {
        $paise = $in->int($key, 0, PHP_INT_MAX);

        return $paise !== null && $paise > PriceRules::MAX_PAISE ? $in->fail($key, 'Enter ₹21,00,000 or less.') : $paise;
    }

    /** @return list<int> */
    private static function gstRates(Input $in): array
    {
        $rates = $in->values('allowedGstRatesBp', fn (Input $list, string $i) => $list->int($i, 0, 4000), min: 1, max: 20);
        self::noDoubles($in, 'allowedGstRatesBp', $rates);
        sort($rates);

        return $rates;
    }

    /** @return list<string> */
    private static function pincodePrefixes(Input $in, string $key): array
    {
        return self::noDoubles($in, $key, $in->values($key, self::pincodePrefix(...)));
    }

    /** @return list<string> in the order in which staff and buyers see them */
    private static function reasons(Input $in, string $key): array
    {
        return self::noDoubles($in, $key, $in->values($key, fn (Input $list, string $i) => $list->text($i, 300), min: 1, max: 30));
    }

    /**
     * @template T of list<string|int|null>
     * @param T $values
     * @return T
     */
    private static function noDoubles(Input $in, string $key, array $values): array
    {
        $seen = [];
        foreach ($values as $i => $value) {
            $same = mb_strtolower((string) $value);
            if ($value !== null && isset($seen[$same])) {
                $in->fail("$key.$i", 'This is already in the list.');
            }
            $seen[$same] = true;
        }

        return $values;
    }

    /**
     * A save replaces the whole value, so a field that is left out would be lost without a word.
     *
     * @param array<string, mixed> $fields field => anything
     */
    private static function whole(Input $in, array $fields): void
    {
        $in->only(...array_keys($fields));
        foreach (array_keys($fields) as $field) {
            if (!$in->has($field)) {
                $in->fail($field, 'Fill in this field.');
            }
        }
    }

    private static function code(Input $in, string $key, string $pattern, string $message): ?string
    {
        $value = $in->text($key, 40);
        $value = $value === null ? null : strtoupper($value);

        return $value === null || preg_match($pattern, $value) ? $value : $in->fail($key, $message);
    }
}
