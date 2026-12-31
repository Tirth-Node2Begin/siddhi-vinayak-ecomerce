<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Support\Gst;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class GstTest extends TestCase
{
    public function testRoundsHalvesUp(): void
    {
        foreach ([[0, 100, 0], [49, 100, 0], [50, 100, 1], [51, 100, 1], [149, 100, 1], [150, 100, 2], [1, 3, 0], [2, 3, 1]] as [$a, $b, $result]) {
            self::assertSame($result, Gst::divRoundHalfUp($a, $b), "$a / $b");
        }
    }

    #[DataProvider('lines')]
    public function testLine(int $price, int $quantity, int $rateBp, string $taxType, int $cgst, int $igst, int $total): void
    {
        self::assertSame([
            'taxablePaise' => $price * $quantity,
            'cgstPaise' => $cgst,
            'sgstPaise' => $cgst,
            'igstPaise' => $igst,
            'totalPaise' => $total,
        ], Gst::line($price, $quantity, $rateBp, $taxType));
    }

    /** @return array<string, array{int, int, int, string, int, int, int}> */
    public static function lines(): array
    {
        $gujarat = Gst::INTRA_STATE;
        $other = Gst::INTER_STATE;

        return [
            // price, quantity, rate, type, CGST = SGST, IGST, total
            '0%, Gujarat' => [12345, 3, 0, $gujarat, 0, 0, 37035],
            '0%, other state' => [12345, 3, 0, $other, 0, 0, 37035],
            '5%, Gujarat' => [100000, 1, 500, $gujarat, 2500, 0, 105000],
            '5%, other state' => [100000, 1, 500, $other, 0, 5000, 105000],
            '18%, Gujarat: ₹1,000.00 costs ₹1,180.00' => [100000, 1, 1800, $gujarat, 9000, 0, 118000],
            '18%, other state' => [100000, 1, 1800, $other, 0, 18000, 118000],
            '40%, Gujarat' => [100000, 2, 4000, $gujarat, 40000, 0, 280000],
            '40%, other state' => [100000, 2, 4000, $other, 0, 80000, 280000],
            // odd paise: 18% of 7 paise is 1.26, half of it 0.63
            'the halves are rounded separately' => [7, 1, 1800, $gujarat, 1, 0, 9],
            'the whole tax is rounded once' => [7, 1, 1800, $other, 0, 1, 8],
            // 5% of 10 paise is 0.5; a half goes up. 2.5% of 20 paise is 0.5
            'half a paisa of IGST' => [10, 1, 500, $other, 0, 1, 11],
            'half a paisa of CGST' => [20, 1, 500, $gujarat, 1, 0, 22],
            // the tax is worked out on the line, not on one piece: 18% of 3 × ₹0.33 is 17.82 paise
            'tax on the line, not on each piece' => [33, 3, 1800, $other, 0, 18, 117],
            // backend.md §7.2: a ₹999.00 price can total ₹998.99 within Gujarat
            'one paisa less within Gujarat' => [84661, 1, 1800, $gujarat, 7619, 0, 99899],
            'the same price in another state' => [84661, 1, 1800, $other, 0, 15239, 99900],
            'the largest line' => [1_000_000_00, 9999, 4000, $other, 0, 3999_600_000_00, 13_998_600_000_00],
        ];
    }

    public function testPricesWithAndWithoutGst(): void
    {
        foreach ([[100000, 1800, 118000], [550000, 1800, 649000], [677119, 1800, 799000], [84661, 1800, 99900], [5, 1800, 6], [12345, 0, 12345], [10000, 500, 10500], [10000, 4000, 14000]] as [$ex, $rate, $incl]) {
            self::assertSame($incl, Gst::priceInclGst($ex, $rate), "$ex + $rate");
            self::assertSame($ex, Gst::priceExGst($incl, $rate), "$incl - $rate");
        }
        // nothing gives ₹999.03 at 18%; the nearest price makes it ₹999.04
        self::assertSame(84664, Gst::priceExGst(99903, 1800));
        self::assertSame(99904, Gst::priceInclGst(84664, 1800));
    }

    /** The reason why priceExGst() doesn't try the prices next to its answer. */
    public function testEveryPriceComesBackFromItsPriceWithGst(): void
    {
        foreach ([0, 500, 1800, 4000] as $rate) {
            for ($ex = 0; $ex <= 20000; $ex++) {
                if (Gst::priceExGst(Gst::priceInclGst($ex, $rate), $rate) !== $ex) {
                    self::fail("$ex at $rate");
                }
            }
        }
        $this->addToAssertionCount(1);
    }

    public function testTaxTypeFollowsTheDeliveryState(): void
    {
        self::assertSame(Gst::INTRA_STATE, Gst::taxType('24', '24'));
        self::assertSame(Gst::INTER_STATE, Gst::taxType('27', '24'));
    }

    public function testTotalsWithinGujarat(): void
    {
        $lines = [
            Gst::line(84661, 1, 1800, Gst::INTRA_STATE), // 7619 + 7619
            Gst::line(33333, 2, 500, Gst::INTRA_STATE), // 66666, 1667 + 1667
        ];
        self::assertSame([
            'subtotalPaise' => 151327,
            'deliveryChargePaise' => 15000,
            'deliveryGstRateBp' => 1800,
            'cgstPaise' => 7619 + 1667 + 1350,
            'sgstPaise' => 7619 + 1667 + 1350,
            'igstPaise' => 0,
            'roundOffPaise' => 1,
            'totalPaise' => 187600,
        ], Gst::totals($lines, 15000, 1800, Gst::INTRA_STATE, true));
    }

    public function testTotalsInAnotherStateRoundDownToo(): void
    {
        $lines = [Gst::line(84661, 1, 1800, Gst::INTER_STATE), Gst::line(21, 1, 1800, Gst::INTER_STATE)];
        $exact = Gst::totals($lines, 0, 1800, Gst::INTER_STATE, false);
        self::assertSame([84682, 0, 15243, 0, 99925], [$exact['subtotalPaise'], $exact['cgstPaise'], $exact['igstPaise'], $exact['roundOffPaise'], $exact['totalPaise']]);

        $rounded = Gst::totals($lines, 0, 1800, Gst::INTER_STATE, true);
        self::assertSame([-25, 99900], [$rounded['roundOffPaise'], $rounded['totalPaise']]);
    }

    public function testRoundOffAtExactlyHalfARupeeGoesUp(): void
    {
        foreach ([[100, 0], [149, -49], [150, 50], [199, 1]] as [$price, $roundOff]) {
            $totals = Gst::totals([Gst::line($price, 1, 0, Gst::INTRA_STATE)], 0, 0, Gst::INTRA_STATE, true);
            self::assertSame($roundOff, $totals['roundOffPaise'], "$price");
            self::assertSame($price + $roundOff, $totals['totalPaise'], "$price");
        }
    }
}
