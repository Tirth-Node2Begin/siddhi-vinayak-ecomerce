<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Support\Clock;
use App\Support\Uuid;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class ClockTest extends TestCase
{
    #[DataProvider('years')]
    public function testFinancialYearStartsInAprilInIndia(string $utc, string $expected): void
    {
        self::assertSame($expected, Clock::financialYear(new \DateTimeImmutable("$utc UTC")));
    }

    public static function years(): array
    {
        return [
            'last minute of March in India' => ['2027-03-31 18:29:59', '2026-27'],
            'first minute of April in India, still March in UTC' => ['2027-03-31 18:30:00', '2027-28'],
            'December' => ['2026-12-26 10:00:00', '2026-27'],
            'the century' => ['2099-12-01 00:00:00', '2099-00'],
        ];
    }

    public function testTimesGoToTheDatabaseInUtcAndToTheApiInIsoForm(): void
    {
        self::assertSame('2026-12-24 10:12:00.500000', Clock::forDb(new \DateTimeImmutable('2026-12-24T15:42:00.5+05:30')));
        self::assertSame('2026-12-24T10:12:00.500Z', Clock::toApi('2026-12-24 10:12:00.500000'));
    }

    public function testUuidsAreValidAndSortByTime(): void
    {
        $made = [];
        for ($i = 0; $i < 50; $i++) {
            $made[] = Uuid::v7();
            usleep(2);
        }
        $sorted = $made;
        sort($sorted);
        self::assertSame($sorted, $made);
        self::assertCount(50, array_unique($made));
        self::assertTrue(Uuid::isValid($made[0]));
        self::assertSame('7', $made[0][14]);
        self::assertContains($made[0][19], ['8', '9', 'a', 'b']);
        self::assertFalse(Uuid::isValid($made[0] . "\n"));
    }
}
