<?php

declare(strict_types=1);

namespace App\Support;

use DateTimeImmutable;
use DateTimeInterface;
use DateTimeZone;

/** The time. Stored and sent in UTC; days and financial years are Indian ones. */
final class Clock
{
    private static ?DateTimeImmutable $fixed = null;

    public static function now(): DateTimeImmutable
    {
        return self::$fixed ?? new DateTimeImmutable('now', new DateTimeZone('UTC'));
    }

    /** For tests: stops the clock at this moment. null lets it run again. */
    public static function fix(?string $time): void
    {
        self::$fixed = $time === null ? null : new DateTimeImmutable($time, new DateTimeZone('UTC'));
    }

    public static function toIst(DateTimeInterface $time): DateTimeImmutable
    {
        return DateTimeImmutable::createFromInterface($time)->setTimezone(new DateTimeZone('Asia/Kolkata'));
    }

    /** Midnight in India at the start of a day such as "2026-12-24". */
    public static function istDay(string $date): DateTimeImmutable
    {
        return new DateTimeImmutable($date, new DateTimeZone('Asia/Kolkata'));
    }

    /** The financial year a moment falls in: April to March, in India. "2026-27" */
    public static function financialYear(DateTimeInterface $time): string
    {
        $ist = self::toIst($time);
        $start = (int) $ist->format('Y') - ((int) $ist->format('n') < 4 ? 1 : 0);

        return sprintf('%d-%02d', $start, ($start + 1) % 100);
    }

    /** For a DATETIME(6) column. */
    public static function forDb(DateTimeInterface $time): string
    {
        return DateTimeImmutable::createFromInterface($time)->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s.u');
    }

    /** From a DATETIME(6) column to the API's form: 2026-12-24T10:12:00.000Z */
    public static function toApi(?string $dbTime): ?string
    {
        return $dbTime === null ? null : (new DateTimeImmutable($dbTime, new DateTimeZone('UTC')))->format('Y-m-d\TH:i:s.v\Z');
    }
}
