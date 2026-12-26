<?php

declare(strict_types=1);

namespace App\Http;

use App\Support\Clock;
use App\Support\Db;

/** Counts calls in the rate_limits table. Call it outside a transaction, or a rollback undoes the count. */
final class RateLimit
{
    public function __construct(private readonly Db $db)
    {
    }

    /** Allows $max calls per $seconds for one name, such as "login:203.0.113.7". */
    public function hit(string $name, int $max, int $seconds): void
    {
        $key = strlen($name) > 180 ? hash('sha256', $name) : $name;
        $now = Clock::now();
        $end = $now->modify("+$seconds seconds");
        // One statement, so calls at the same moment are all counted. points is set first: it needs the old expiresAt.
        $this->db->run(
            'INSERT INTO rate_limits (`key`, points, expiresAt) VALUES (?, 1, ?)
             ON DUPLICATE KEY UPDATE
               points = IF(expiresAt <= ?, 1, points + 1),
               expiresAt = IF(expiresAt <= ?, ?, expiresAt)',
            [$key, $end, $now, $now, $end],
        );
        $row = $this->db->one('SELECT points, expiresAt FROM rate_limits WHERE `key` = ?', [$key]);
        if ($row !== null && $row['points'] > $max) {
            $wait = strtotime($row['expiresAt'] . ' UTC') - $now->getTimestamp();
            throw new AppError('RATE_LIMITED', 'Too many requests. Please wait a little and try again.', [
                'retryAfterSeconds' => max(1, $wait),
            ]);
        }
    }
}
