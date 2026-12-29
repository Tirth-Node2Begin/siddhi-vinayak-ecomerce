<?php

declare(strict_types=1);

namespace App\Auth;

/** bcrypt, cost 12 (backend.md §2). */
final class Passwords
{
    private const COST = ['cost' => 12];
    /** A hash nobody has the password of. Checking it takes as long as a real one. */
    private const NOBODY = '$2y$12$T6DSBoPDs0DLTAwkeT.qFepNuMDIFKcYpGWvMBPNU5lvlK8TtmKWi';

    public static function hash(#[\SensitiveParameter] string $password): string
    {
        if (!self::fitsBcrypt($password)) {
            throw new \InvalidArgumentException('Passwords must fit in 72 bytes and contain no null bytes.');
        }

        return password_hash($password, PASSWORD_BCRYPT, self::COST);
    }

    /** Without a hash (no such account) it takes just as long, so the time doesn't tell which accounts exist. */
    public static function verify(#[\SensitiveParameter] string $password, ?string $hash): bool
    {
        return self::fitsBcrypt($password) && password_verify($password, $hash ?? self::NOBODY) && $hash !== null;
    }

    /** What is wrong with a new password, or null. The browser checks the same, without the common ones. */
    public static function problem(#[\SensitiveParameter] string $password): ?string
    {
        return match (true) {
            str_contains($password, "\0") => 'Remove the hidden characters.',
            !self::fitsBcrypt($password) => 'Use a shorter password: at most 72 letters and digits. Hindi letters and emoji count as 3 or 4.',
            mb_strlen($password) < 8 => 'Use at least 8 characters.',
            in_array(mb_strtolower($password), self::common(), true) => 'This password is too common. Choose another one.',
            default => null,
        };
    }

    /** @return list<string> */
    private static function common(): array
    {
        // Git may have given the lines Windows endings
        return preg_split('/\R/', (string) file_get_contents(__DIR__ . '/common-passwords.txt'), flags: PREG_SPLIT_NO_EMPTY) ?: [];
    }

    private static function fitsBcrypt(#[\SensitiveParameter] string $password): bool
    {
        return strlen($password) <= 72 && !str_contains($password, "\0");
    }
}
