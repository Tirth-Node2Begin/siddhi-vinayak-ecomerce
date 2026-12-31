<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Support\Gstin;
use PHPUnit\Framework\TestCase;

final class GstinTest extends TestCase
{
    /** The same examples run against frontend/src/shared/gst.ts */
    public function testSharedExamples(): void
    {
        $file = dirname(__DIR__, 3) . '/shared-tests/gstin.json';
        $examples = json_decode((string) file_get_contents($file), true, 512, JSON_THROW_ON_ERROR);
        foreach ($examples['gstin'] as ['value' => $value, 'valid' => $valid, 'why' => $why]) {
            self::assertSame($valid, Gstin::isValid($value), "$value: $why");
        }
        foreach ($examples['panInGstin'] as ['gstin' => $gstin, 'pan' => $pan, 'matches' => $matches]) {
            self::assertSame($matches, Gstin::pan($gstin) === $pan, "$pan in $gstin");
        }
    }

    public function testExpectsUpperCaseWithoutSpaces(): void
    {
        foreach (['27aapfu0939f1zv', ' 27AAPFU0939F1ZV', "27AAPFU0939F1ZV\n", '27 AAPFU 0939F 1ZV'] as $value) {
            self::assertFalse(Gstin::isValid($value), json_encode($value));
        }
    }
}
