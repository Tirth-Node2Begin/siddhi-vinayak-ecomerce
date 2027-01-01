<?php

declare(strict_types=1);

namespace App\Support;

/**
 * GST sums (backend.md §7.1 and §7.2) in whole paise and basis points: 18% is 1800. Never decimals.
 * The keys of line() and totals() are the column names of order_items and orders.
 */
final class Gst
{
    public const INTRA_STATE = 'INTRA_STATE';
    public const INTER_STATE = 'INTER_STATE';

    /** Whole-number division, half rounded up. For values of 0 and above. */
    public static function divRoundHalfUp(int $a, int $b): int
    {
        return intdiv(2 * $a + $b, 2 * $b);
    }

    public static function priceInclGst(int $exPaise, int $rateBp): int
    {
        return $exPaise + self::divRoundHalfUp($exPaise * $rateBp, 10000);
    }

    /**
     * The price without GST for a price typed with GST.
     *
     * Not every figure can be reached: at 18% nothing gives ₹999.03. So compare priceInclGst() of the answer with
     * what was typed, and warn when it differs. If any price gives exactly the typed figure, it is this one: rounding
     * moves a sum by half a paisa at most, so there is no need to try the prices next to it.
     */
    public static function priceExGst(int $inclPaise, int $rateBp): int
    {
        return self::divRoundHalfUp($inclPaise * 10000, 10000 + $rateBp);
    }

    public static function taxType(string $deliveryStateCode, string $companyStateCode): string
    {
        return $deliveryStateCode === $companyStateCode ? self::INTRA_STATE : self::INTER_STATE;
    }

    /**
     * @return array{taxablePaise: int, cgstPaise: int, sgstPaise: int, igstPaise: int, totalPaise: int}
     */
    public static function line(int $unitPricePaise, int $quantity, int $rateBp, string $taxType): array
    {
        $taxable = $unitPricePaise * $quantity;
        // CGST and SGST are half the rate each and are rounded separately
        $half = $taxType === self::INTRA_STATE ? self::divRoundHalfUp($taxable * $rateBp, 20000) : 0;
        $igst = $taxType === self::INTRA_STATE ? 0 : self::divRoundHalfUp($taxable * $rateBp, 10000);

        return [
            'taxablePaise' => $taxable,
            'cgstPaise' => $half,
            'sgstPaise' => $half,
            'igstPaise' => $igst,
            'totalPaise' => $taxable + 2 * $half + $igst,
        ];
    }

    /**
     * The sums of a whole order. Delivery is taxed like one more line.
     *
     * @param list<array{taxablePaise: int, cgstPaise: int, sgstPaise: int, igstPaise: int, totalPaise: int, ...}> $lines
     * @return array{subtotalPaise: int, deliveryChargePaise: int, deliveryGstRateBp: int, cgstPaise: int, sgstPaise: int, igstPaise: int, roundOffPaise: int, totalPaise: int}
     */
    public static function totals(array $lines, int $deliveryChargePaise, int $deliveryGstRateBp, string $taxType, bool $roundToRupee): array
    {
        $all = [...$lines, self::line($deliveryChargePaise, 1, $deliveryGstRateBp, $taxType)];
        $sum = fn (string $key): int => array_sum(array_column($all, $key));
        $total = $sum('totalPaise');
        $roundOff = $roundToRupee ? self::divRoundHalfUp($total, 100) * 100 - $total : 0;

        return [
            'subtotalPaise' => $sum('taxablePaise') - $deliveryChargePaise,
            'deliveryChargePaise' => $deliveryChargePaise,
            'deliveryGstRateBp' => $deliveryGstRateBp,
            'cgstPaise' => $sum('cgstPaise'),
            'sgstPaise' => $sum('sgstPaise'),
            'igstPaise' => $sum('igstPaise'),
            'roundOffPaise' => $roundOff,
            'totalPaise' => $total + $roundOff,
        ];
    }
}
