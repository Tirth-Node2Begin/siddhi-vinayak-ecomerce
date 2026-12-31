<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Support\Gst;
use App\Support\PriceRules;
use PHPUnit\Framework\TestCase;

/** The same examples run against the browser's rules in frontend/tests/shared-examples.test.ts */
final class PriceRulesTest extends TestCase
{
    public function testSharedExamples(): void
    {
        $file = dirname(__DIR__, 3) . '/shared-tests/prices.json';
        $examples = json_decode((string) file_get_contents($file), true, 512, JSON_THROW_ON_ERROR);
        foreach ($examples['prices'] as $prices) {
            $errors = PriceRules::errors($prices['mrpPaise'], $prices['customerPricePaise'], $prices['retailerPricePaise']);
            self::assertEqualsCanonicalizing($prices['wrong'], array_keys($errors), json_encode($prices));
        }
        foreach ($examples['gst'] as $example) {
            $ex = Gst::priceExGst($example['inclPaise'], $example['gstRateBp']);
            self::assertSame([$example['exPaise'], $example['paidPaise']], [$ex, Gst::priceInclGst($ex, $example['gstRateBp'])], $example['why']);
        }
    }
}
