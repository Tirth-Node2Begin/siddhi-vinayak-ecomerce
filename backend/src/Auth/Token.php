<?php

declare(strict_types=1);

namespace App\Auth;

/** Random login tokens. Only the hash is stored, so a leaked database doesn't leak working logins. */
final class Token
{
    public static function make(): string
    {
        return rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '=');
    }

    public static function hash(string $token): string
    {
        return hash('sha256', $token);
    }
}
