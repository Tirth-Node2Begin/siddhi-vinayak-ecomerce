<?php

declare(strict_types=1);

namespace App\Auth;

use App\Http\Context;
use App\Support\Clock;
use App\Support\Db;
use App\Support\Uuid;

/** CRM logins: 2 hours without use, 12 hours at most (backend.md §5.1). */
final class StaffSessions
{
    public const MAX_SECONDS = 12 * 3600;
    private const IDLE = '-2 hours';
    private const TOUCH = '-1 minute';

    public function __construct(private readonly Db $db)
    {
    }

    /** Returns the token for the cookie. */
    public function start(string $staffId, Context $ctx): string
    {
        $token = Token::make();
        $now = Clock::now();
        $this->db->insert('staff_sessions', [
            'id' => Uuid::v7(),
            'staffId' => $staffId,
            'tokenHash' => Token::hash($token),
            'createdAt' => $now,
            'lastSeenAt' => $now,
            'expiresAt' => $now->modify('+' . self::MAX_SECONDS . ' seconds'),
            'ip' => $ctx->ip,
            'userAgent' => $ctx->userAgent,
        ]);

        return $token;
    }

    /** Role and permissions are read on every request, so a change works at once. */
    public function find(?string $token): ?StaffActor
    {
        if ($token === null) {
            return null;
        }
        $now = Clock::now();
        $row = $this->read('s.tokenHash = ?', Token::hash($token), $now);
        if ($row === null) {
            return null;
        }
        if ($row['lastSeenAt'] < Clock::forDb($now->modify(self::TOUCH))) {
            $this->db->run('UPDATE staff_sessions SET lastSeenAt = ? WHERE id = ?', [$now, $row['sessionId']]);
        }

        return self::actor($row);
    }

    /** The same login as it is now: null when it was ended, or the person was deactivated, since the request began. */
    public function reload(StaffActor $actor): ?StaffActor
    {
        $row = $this->read('s.id = ?', $actor->sessionId, Clock::now());

        return $row === null ? null : self::actor($row);
    }

    /** @return array<string, mixed>|null */
    private function read(string $which, string $value, \DateTimeImmutable $now): ?array
    {
        return $this->db->one(
            "SELECT s.id AS sessionId, s.lastSeenAt, st.id, st.name, st.mustChangePassword, st.roleId, r.name AS role, r.isSystem,
                    (SELECT GROUP_CONCAT(p.permissionKey) FROM role_permissions p WHERE p.roleId = r.id) AS permissions
               FROM staff_sessions s
               JOIN staff st ON st.id = s.staffId AND st.status = 'ACTIVE'
               JOIN roles r ON r.id = st.roleId
              WHERE $which AND s.revokedAt IS NULL AND s.expiresAt > ? AND s.lastSeenAt > ?",
            [$value, $now, $now->modify(self::IDLE)],
        );
    }

    /** @param array<string, mixed> $row */
    private static function actor(array $row): StaffActor
    {
        return new StaffActor(
            $row['id'],
            $row['sessionId'],
            $row['name'],
            $row['role'],
            (bool) $row['mustChangePassword'],
            $row['permissions'] === null ? [] : explode(',', $row['permissions']),
            $row['roleId'],
            (bool) $row['isSystem'],
        );
    }

    public function end(string $sessionId): void
    {
        $this->db->run('UPDATE staff_sessions SET revokedAt = ? WHERE id = ? AND revokedAt IS NULL', [Clock::now(), $sessionId]);
    }

    /** Signs a staff member out on every device, except the one given. */
    public function endAll(string $staffId, ?string $exceptSessionId = null): void
    {
        $this->db->run(
            'UPDATE staff_sessions SET revokedAt = ? WHERE staffId = ? AND revokedAt IS NULL AND id <> ?',
            [Clock::now(), $staffId, $exceptSessionId ?? ''],
        );
    }
}
