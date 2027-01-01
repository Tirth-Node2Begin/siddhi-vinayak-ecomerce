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

/** Staff login and the own password (backend.md §4.9, §5 and §8.7). */
final class StaffAuthService
{
    private const MAX_FAILED = 5;
    private const LOCKED_SECONDS = 15 * 60;
    private const WRONG = 'Email or password is wrong.';

    public function __construct(
        private readonly Db $db,
        private readonly StaffSessions $sessions,
        private readonly RateLimit $rateLimit,
        private readonly NotificationService $notifications,
        private readonly AuditService $audit,
    ) {
    }

    /** @return array{string, StaffActor} the token for the cookie, and who logged in */
    public function login(string $email, #[\SensitiveParameter] string $password, Context $ctx): array
    {
        $this->rateLimit->hit("crm-login:$ctx->ip:$email", 10, 15 * 60);
        $staff = $this->db->one('SELECT id, passwordHash, status, lockedUntil FROM staff WHERE email = ?', [$email]);
        if ($staff !== null) {
            self::assertNotLocked($staff);
        }
        if (!Passwords::verify($password, $staff['passwordHash'] ?? null)) {
            if ($staff !== null) {
                $this->countFailure($staff['id'], $ctx);
            }
            throw new AppError('UNAUTHENTICATED', self::WRONG);
        }
        if ($staff['status'] !== 'ACTIVE') {
            throw new AppError('ACCOUNT_DISABLED', 'This account is switched off. Ask the owner.');
        }

        return $this->db->transaction(function (Db $db) use ($staff, $ctx): array {
            // checking the password takes a while: in the meantime it may have been reset, or the account locked or switched off
            $latest = $db->one('SELECT passwordHash, status, lockedUntil FROM staff WHERE id = ? FOR UPDATE', [$staff['id']]);
            self::assertNotLocked($latest);
            if ($latest['passwordHash'] !== $staff['passwordHash']) {
                throw new AppError('UNAUTHENTICATED', self::WRONG);
            }
            // updatedAt is the version of the edit form, and a login changes nothing in it
            $db->run(
                'UPDATE staff SET failedLoginCount = 0, lockedUntil = NULL, lastLoginAt = ?, updatedAt = updatedAt WHERE id = ?',
                [Clock::now(), $staff['id']],
            );
            $token = $this->sessions->start($staff['id'], $ctx);
            $actor = $this->sessions->find($token) ?? throw new AppError('ACCOUNT_DISABLED', 'This account is switched off. Ask the owner.');
            $this->audit->write($actor, $ctx, 'staff.login', 'staff', $staff['id']);

            return [$token, $actor];
        });
    }

    /**
     * Also ends the state in which only this is allowed. Every other login of this person ends.
     *
     * @return array<string, mixed> the account as it is now, like me()
     */
    public function changePassword(
        StaffActor $actor,
        Context $ctx,
        #[\SensitiveParameter] string $current,
        #[\SensitiveParameter] string $new,
    ): array {
        $this->rateLimit->hit("crm-password:$actor->id", 10, 15 * 60);
        $oldHash = $this->db->value('SELECT passwordHash FROM staff WHERE id = ?', [$actor->id]);
        // 422 and not 401, which would lead the browser to the login page
        $wrong = ['currentPassword' => 'This is not your current password.'];
        $problem = Passwords::problem($new) ?? ($new === $current ? 'Choose a password that is different from the current one.' : null);
        $fields = (Passwords::verify($current, $oldHash) ? [] : $wrong) + ($problem === null ? [] : ['newPassword' => $problem]);
        if ($fields !== []) {
            throw AppError::fields($fields);
        }
        $newHash = Passwords::hash($new);

        return $this->db->transaction(function (Db $db) use ($actor, $ctx, $oldHash, $newHash, $wrong): array {
            $hash = $db->value('SELECT passwordHash FROM staff WHERE id = ? FOR UPDATE', [$actor->id]);
            // a reset in the meantime ended this login
            $this->sessions->reload($actor) ?? throw new AppError('UNAUTHENTICATED', 'Please log in.');
            if ($hash !== $oldHash) {
                throw AppError::fields($wrong);
            }
            $db->run('UPDATE staff SET passwordHash = ?, mustChangePassword = 0, updatedAt = updatedAt WHERE id = ?', [$newHash, $actor->id]);
            $this->sessions->endAll($actor->id, $actor->sessionId);
            $this->audit->write($actor, $ctx, 'staff.password_changed', 'staff', $actor->id);

            return self::me($this->sessions->reload($actor));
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

    /** @param array{lockedUntil: ?string} $staff */
    private static function assertNotLocked(array $staff): void
    {
        $now = Clock::now();
        if ($staff['lockedUntil'] !== null && $staff['lockedUntil'] > Clock::forDb($now)) {
            throw new AppError('ACCOUNT_LOCKED', 'Too many wrong passwords. Try again in 15 minutes.', [
                'retryAfterSeconds' => max(1, strtotime($staff['lockedUntil'] . ' UTC') - $now->getTimestamp()),
            ]);
        }
    }

    /** Saved on its own: the refusal that follows must not undo it. */
    private function countFailure(string $staffId, Context $ctx): void
    {
        $this->db->transaction(function (Db $db) use ($staffId, $ctx): void {
            $staff = $db->one('SELECT name, failedLoginCount, lockedUntil FROM staff WHERE id = ? FOR UPDATE', [$staffId]);
            $this->audit->write(null, $ctx, 'staff.login_failed', 'staff', $staffId);
            $now = Clock::now();
            if ($staff['lockedUntil'] !== null && $staff['lockedUntil'] > Clock::forDb($now)) {
                return; // another wrong password at the same moment locked it, and the owner is told only once
            }
            $failed = $staff['failedLoginCount'] + 1;
            $lockedUntil = $failed >= self::MAX_FAILED ? $now->modify('+' . self::LOCKED_SECONDS . ' seconds') : null;
            $db->run(
                'UPDATE staff SET failedLoginCount = ?, lockedUntil = ?, updatedAt = updatedAt WHERE id = ?',
                // the count starts again, so after the lock there are five new tries
                [$lockedUntil === null ? $failed : 0, $lockedUntil, $staffId],
            );
            if ($lockedUntil !== null) {
                $this->notifications->queueForStaff('account.locked', [
                    'staffName' => $staff['name'], 'lockedUntil' => Clock::toApi(Clock::forDb($lockedUntil)),
                ]);
            }
        });
    }
}
