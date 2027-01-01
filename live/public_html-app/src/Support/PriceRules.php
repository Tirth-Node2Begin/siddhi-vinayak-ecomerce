<?php

declare(strict_types=1);

namespace App\Support;

/** The rules between the three prices of a variant, all without GST. The same as frontend/src/shared/pricing.ts. */
final class PriceRules
{
    /** ₹21,00,000: what fits into the column */
    public const MAX_PAISE = 210_000_000;

    /** @return array<string, string> field => message; empty when the prices are fine */
    public static function errors(?int $mrp, ?int $customer, ?int $retailer): array
    {
        $errors = [];
        foreach (['mrpPaise' => $mrp, 'customerPricePaise' => $customer, 'retailerPricePaise' => $retailer] as $field => $paise) {
            if ($paise !== null && $paise < 1) {
                $errors[$field] = 'Enter a price above ₹0.';
            } elseif ($paise !== null && $paise > self::MAX_PAISE) {
                $errors[$field] = 'Enter ₹21,00,000 or less.';
            }
        }
        if ($customer === null && $retailer !== null) {
            $errors['customerPricePaise'] ??= 'Fill in both prices, or leave both empty.';
        }
        if ($retailer === null && $customer !== null) {
            $errors['retailerPricePaise'] ??= 'Fill in both prices, or leave both empty.';
        }
        if ($customer !== null && $retailer !== null && $retailer > $customer) {
            $errors['retailerPricePaise'] ??= "The retailer price can't be above the customer price.";
        }
        if ($mrp !== null && $customer !== null && $customer > $mrp) {
            $errors['mrpPaise'] ??= "The MRP can't be below the customer price.";
        }

        return $errors;
    }
}
