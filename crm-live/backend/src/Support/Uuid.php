<?php

declare(strict_types=1);

namespace App\Support;

/** UUID v7: starts with the time, so rows made later sort later (database.md §1). */
final class Uuid
{
    public static function v7(): string
    {
        $microseconds = (int) (microtime(true) * 1_000_000);
        $milliseconds = intdiv($microseconds, 1000);
        // the 12 bits after the version hold the part below a millisecond
        $fraction = intdiv(($microseconds % 1000) * 4096, 1000);
        $random = random_bytes(8);
        $random[0] = chr((ord($random[0]) & 0x3f) | 0x80);

        $hex = sprintf('%012x7%03x', $milliseconds, $fraction) . bin2hex($random);

        return implode('-', [
            substr($hex, 0, 8), substr($hex, 8, 4), substr($hex, 12, 4), substr($hex, 16, 4), substr($hex, 20),
        ]);
    }

    public static function isValid(string $value): bool
    {
        return preg_match('/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/D', $value) === 1;
    }
}
