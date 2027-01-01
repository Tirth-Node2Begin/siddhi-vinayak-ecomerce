<?php

declare(strict_types=1);

namespace App\Auth;

use App\Http\Context;
use App\Support\Clock;
use App\Support\Db;
use App\Support\Uuid;

/**
 * Store logins (backend.md §5.1). A full login lasts 30 days, moves on with use and ends after 90 days.
 * A waiting or rejected retailer gets 30 minutes, for the application page only.
 */
final class StoreSessions
{
    /** The cookie of a full login lives as long as the login can at most; the row decides when it really ends. */
    public const COOKIE_SECONDS = 90 * 86400;
    private const FULL_SECONDS = 30 * 86400;
    public const APPLICATION_SECONDS = 30 * 60;
    private const HARD_LIMIT = '+90 days';
    private const TOUCH = '-1 day';

    public function __construct(private readonly Db $db)
    {
    }

    /** Returns the token for the cookie. */
    public function start(string $userId, bool $full, Context $ctx): string
    {
        $token = Token::make();
        $now = Clock::now();
        $this->db->insert('user_sessions', [
            'id' => Uuid::v7(),
            'userId' => $userId,
            'scope' => $full ? 'FULL' : 'RETAILER_APPLICATION',
            'tokenHash' => Token::hash($token),
            'createdAt' => $now,
            'lastSeenAt' => $now,
            'expiresAt' => $now->modify('+' . ($full ? self::FULL_SECONDS : self::APPLICATION_SECONDS) . ' seconds'),
            'ip' => $ctx->ip,
            'userAgent' => $ctx->userAgent,
        ]);

        return $token;
    }

    /** Account and retailer status are read on every request, so a suspension works at once. */
    public function find(?string $token): ?StoreSession
    {
        if ($token === null) {
            return null;
        }
        $now = Clock::now();
        $row = $this->db->one(
            "SELECT s.id, s.userId, s.scope, s.createdAt, s.lastSeenAt, u.name, u.type, p.status AS retailerStatus
               FROM user_sessions s
               JOIN users u ON u.id = s.userId AND u.status = 'ACTIVE'
               LEFT JOIN retailer_profiles p ON p.userId = u.id
              WHERE s.tokenHash = ? AND s.revokedAt IS NULL AND s.expiresAt > ?",
            [Token::hash($token), $now],
        );
        if ($row === null) {
            return null;
        }
        $approved = $row['type'] === 'RETAILER' && $row['retailerStatus'] === 'APPROVED';
        $applicant = $row['type'] === 'RETAILER' && in_array($row['retailerStatus'], ['PENDING', 'REJECTED'], true);
        $valid = match ($row['scope']) {
            'FULL' => $row['type'] === 'CUSTOMER' || $approved,
            'RETAILER_APPLICATION' => $applicant,
            default => false,
        };
        if (!$valid) {
            return null;
        }
        $full = $row['scope'] === 'FULL';
        if ($full && $row['lastSeenAt'] < Clock::forDb($now->modify(self::TOUCH))) {
            $limit = (new \DateTimeImmutable($row['createdAt'] . ' UTC'))->modify(self::HARD_LIMIT);
            $this->db->run(
                'UPDATE user_sessions SET lastSeenAt = ?, expiresAt = ? WHERE id = ?',
                [$now, min($now->modify('+' . self::FULL_SECONDS . ' seconds'), $limit), $row['id']],
            );
        }

        return new StoreSession($row['id'], $row['userId'], $row['name'], $full, $full && $approved);
    }

    public function end(string $sessionId): void
    {
        $this->db->run('UPDATE user_sessions SET revokedAt = ? WHERE id = ? AND revokedAt IS NULL', [Clock::now(), $sessionId]);
    }

    /** Signs a buyer out on every device, except the one given. */
    public function endAll(string $userId, ?string $exceptSessionId = null): void
    {
        $this->db->run(
            'UPDATE user_sessions SET revokedAt = ? WHERE userId = ? AND revokedAt IS NULL AND id <> ?',
            [Clock::now(), $userId, $exceptSessionId ?? ''],
        );
    }
}
