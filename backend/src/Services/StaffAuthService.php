<?php

declare(strict_types=1);

namespace App\Services;

use App\Auth\Passwords;
use App\Auth\StaffActor;
use App\Auth\StaffSessions;
use App\Http\AppError;
use App\Http\Context;
use App\Http\RateLimit;
use App\Support\Clock;
use App\Support\Db;

/** Staff login (backend.md §4.9, §5 and §8.7). */
final class StaffAuthService
{
    private const MAX_FAILED = 5;
    private const LOCKED_SECONDS = 15 * 60;

    public function __construct(
        private readonly Db $db,
        private readonly StaffSessions $sessions,
        private readonly RateLimit $rateLimit,
        private readonly AuditService $audit,
    ) {
    }

    /** @return array{string, StaffActor} the token for the cookie, and who logged in */
    public function login(string $email, #[\SensitiveParameter] string $password, Context $ctx): array
    {
        $this->rateLimit->hit("crm-login:$ctx->ip:$email", 10, 15 * 60);
        $staff = $this->db->one('SELECT id, passwordHash, status, lockedUntil FROM staff WHERE email = ?', [$email]);
        $now = Clock::now();
        if ($staff !== null && $staff['lockedUntil'] !== null && $staff['lockedUntil'] > Clock::forDb($now)) {
            throw new AppError('ACCOUNT_LOCKED', 'Too many wrong passwords. Try again in 15 minutes.', [
                'retryAfterSeconds' => max(1, strtotime($staff['lockedUntil'] . ' UTC') - $now->getTimestamp()),
            ]);
        }
        if (!Passwords::verify($password, $staff['passwordHash'] ?? null)) {
            if ($staff !== null) {
                $this->countFailure($staff['id'], $ctx);
            }
            throw new AppError('UNAUTHENTICATED', 'Email or password is wrong.');
        }
        if ($staff['status'] !== 'ACTIVE') {
            throw new AppError('ACCOUNT_DISABLED', 'This account is switched off. Ask the owner.');
        }

        return $this->db->transaction(function (Db $db) use ($staff, $ctx, $now): array {
            $db->run('UPDATE staff SET failedLoginCount = 0, lockedUntil = NULL, lastLoginAt = ? WHERE id = ?', [$now, $staff['id']]);
            $token = $this->sessions->start($staff['id'], $ctx);
            $actor = $this->sessions->find($token) ?? throw new AppError('ACCOUNT_DISABLED', 'This account is switched off. Ask the owner.');
            $this->audit->write($actor, $ctx, 'staff.login', 'staff', $staff['id']);

            return [$token, $actor];
        });
    }

    /** @return array{id: string, name: string, role: string, permissions: list<string>, mustChangePassword: bool} */
    public static function me(StaffActor $actor): array
    {
        return [
            'id' => $actor->id,
            'name' => $actor->name,
            'role' => $actor->role,
            'permissions' => $actor->permissions,
            'mustChangePassword' => $actor->mustChangePassword,
        ];
    }

    /** Saved on its own: the refusal that follows must not undo it. */
    private function countFailure(string $staffId, Context $ctx): void
    {
        $this->db->transaction(function (Db $db) use ($staffId, $ctx): void {
            $db->run('UPDATE staff SET failedLoginCount = failedLoginCount + 1 WHERE id = ?', [$staffId]);
            // the count starts again, so after the lock there are five new tries
            $db->run(
                'UPDATE staff SET failedLoginCount = 0, lockedUntil = ? WHERE id = ? AND failedLoginCount >= ?',
                [Clock::now()->modify('+' . self::LOCKED_SECONDS . ' seconds'), $staffId, self::MAX_FAILED],
            );
            $this->audit->write(null, $ctx, 'staff.login_failed', 'staff', $staffId);
        });
    }
}
