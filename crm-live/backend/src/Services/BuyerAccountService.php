<?php

declare(strict_types=1);

namespace App\Services;

use App\Auth\Passwords;
use App\Auth\StoreSession;
use App\Auth\StoreSessions;
use App\Http\AppError;
use App\Http\Context;
use App\Http\RateLimit;
use App\Support\Clock;
use App\Support\Db;
use App\Support\Uuid;

/** Accounts of the website's buyers (backend.md §5.2, §8.2 and §8.6). Every query carries the buyer's own ID. */
final class BuyerAccountService
{
    private const MAX_FAILED = 5;
    private const LOCKED_SECONDS = 15 * 60;
    private const MAX_ADDRESSES = 30;
    private const WRONG = 'Email or password is wrong.';

    public function __construct(private readonly Db $db, private readonly StoreSessions $sessions, private readonly RateLimit $rateLimit)
    {
    }

    /**
     * The mobile number is not checked by SMS yet, so mobileVerifiedAt stays empty.
     *
     * @param array{name: string, mobile: string, email: string, password: string} $fields
     * @return string the token for the cookie
     */
    public function register(Context $ctx, #[\SensitiveParameter] array $fields): string
    {
        $this->rateLimit->hit("register:{$fields['email']}", 10, 3600);
        $problem = Passwords::problem($fields['password']);
        if ($problem !== null) {
            throw AppError::fields(['password' => $problem]);
        }
        $this->assertFree($fields['email'], $fields['mobile']);
        $hash = Passwords::hash($fields['password']);

        try {
            return $this->db->transaction(function (Db $db) use ($ctx, $fields, $hash): string {
                $id = Uuid::v7();
                $now = Clock::now();
                $db->insert('users', [
                    'id' => $id, 'type' => 'CUSTOMER', 'name' => $fields['name'], 'mobile' => $fields['mobile'], 'email' => $fields['email'],
                    'passwordHash' => $hash, 'passwordChangedAt' => $now, 'lastLoginAt' => $now, 'createdAt' => $now, 'updatedAt' => $now,
                ]);

                return $this->sessions->start($id, true, $ctx);
            });
        } catch (\PDOException $error) {
            if (Db::isDuplicateKey($error)) {
                $this->assertFree($fields['email'], $fields['mobile']); // someone took it a moment ago
            }
            throw $error;
        }
    }

    /** @return string the token for the cookie */
    public function login(Context $ctx, string $email, #[\SensitiveParameter] string $password): string
    {
        $this->rateLimit->hit("store-login:$email", 20, 15 * 60);
        $user = $this->db->one('SELECT id, passwordHash, lockedUntil FROM users WHERE email = ?', [$email]);
        if ($user !== null) {
            self::assertNotLocked($user);
        }
        if (!Passwords::verify($password, $user['passwordHash'] ?? null)) {
            if ($user !== null) {
                $this->countFailure($user['id']);
            }
            throw new AppError('UNAUTHENTICATED', self::WRONG);
        }

        return $this->db->transaction(function (Db $db) use ($user, $ctx): string {
            // checking the password takes a while: it may have been changed or the account switched off in the meantime
            $latest = $db->one('SELECT type, status, passwordHash, lockedUntil FROM users WHERE id = ? FOR UPDATE', [$user['id']]);
            self::assertNotLocked($latest);
            if ($latest['passwordHash'] !== $user['passwordHash']) {
                throw new AppError('UNAUTHENTICATED', self::WRONG);
            }
            if ($latest['status'] !== 'ACTIVE') {
                throw new AppError('ACCOUNT_DISABLED', 'This account is switched off. Contact us.');
            }
            // the website shows customer prices only, and a retailer must never be charged those by mistake
            if ($latest['type'] !== 'CUSTOMER') {
                throw new AppError('FORBIDDEN', "Retailer accounts can't be used on the website yet. Contact us to order.");
            }
            $db->run(
                'UPDATE users SET failedLoginCount = 0, lockedUntil = NULL, lastLoginAt = ?, updatedAt = updatedAt WHERE id = ?',
                [Clock::now(), $user['id']],
            );

            return $this->sessions->start($user['id'], true, $ctx);
        });
    }

    /** Every other device is logged out. */
    public function changePassword(StoreSession $session, #[\SensitiveParameter] string $current, #[\SensitiveParameter] string $new): void
    {
        $this->rateLimit->hit("store-password:$session->userId", 10, 15 * 60);
        $oldHash = $this->db->value('SELECT passwordHash FROM users WHERE id = ?', [$session->userId]);
        $wrong = ['currentPassword' => "This isn't your current password."];
        $problem = Passwords::problem($new);
        $fields = (Passwords::verify($current, $oldHash) ? [] : $wrong) + ($problem === null ? [] : ['newPassword' => $problem]);
        if ($fields !== []) {
            throw AppError::fields($fields);
        }
        $newHash = Passwords::hash($new);
        $this->db->transaction(function (Db $db) use ($session, $oldHash, $newHash, $wrong): void {
            if ($db->value('SELECT passwordHash FROM users WHERE id = ? FOR UPDATE', [$session->userId]) !== $oldHash) {
                throw AppError::fields($wrong);
            }
            $db->run('UPDATE users SET passwordHash = ?, passwordChangedAt = ? WHERE id = ?', [$newHash, Clock::now(), $session->userId]);
            $this->sessions->endAll($session->userId, $session->id);
        });
    }

    /** @return array<string, mixed> */
    public function profile(string $userId): array
    {
        $user = $this->db->one('SELECT id, name, email, mobile, businessName, gstin, photo, createdAt FROM users WHERE id = ?', [$userId])
            ?? throw AppError::notFound();

        return ['createdAt' => Clock::toApi($user['createdAt'])] + $user;
    }

    /** @param array{name: string, mobile: string, businessName: ?string, gstin: ?string, photo: ?string} $fields */
    public function updateProfile(string $userId, array $fields): void
    {
        $taken = ['mobile' => 'This number belongs to another account.'];
        if ($this->db->value('SELECT 1 FROM users WHERE mobile = ? AND id <> ?', [$fields['mobile'], $userId]) !== null) {
            throw AppError::fields($taken);
        }
        try {
            // a new number has not been checked. MySQL sets the columns from left to right, so this one comes before the number.
            $this->db->run(
                'UPDATE users SET mobileVerifiedAt = IF(mobile = ?, mobileVerifiedAt, NULL), mobile = ?, name = ?, businessName = ?, gstin = ?, photo = ? WHERE id = ?',
                [$fields['mobile'], $fields['mobile'], $fields['name'], $fields['businessName'], $fields['gstin'], $fields['photo'], $userId],
            );
        } catch (\PDOException $error) {
            throw Db::isDuplicateKey($error) ? AppError::fields($taken) : $error;
        }
    }

    /** @return list<array<string, mixed>> the default one first */
    public function addresses(string $userId): array
    {
        $rows = $this->db->all(
            'SELECT id, label, contactName, mobile, line1, line2, landmark, city, stateCode, pincode, isDefault
             FROM addresses WHERE userId = ? ORDER BY isDefault DESC, createdAt, id',
            [$userId],
        );

        return array_map(fn (array $row) => ['isDefault' => (bool) $row['isDefault']] + $row, $rows);
    }

    /**
     * @param string|null $id null = a new one
     * @param array<string, mixed> $fields from AddressValidator
     * @return array{id: string}
     */
    public function saveAddress(string $userId, ?string $id, array $fields): array
    {
        $makeDefault = $fields['isDefault'];
        unset($fields['isDefault']);

        return $this->db->transaction(function (Db $db) use ($userId, $id, $fields, $makeDefault): array {
            $this->lock($userId);
            if ($id === null) {
                if ($db->value('SELECT COUNT(*) FROM addresses WHERE userId = ?', [$userId]) >= self::MAX_ADDRESSES) {
                    throw new AppError('CONFLICT', 'You have ' . self::MAX_ADDRESSES . ' addresses. Remove one first.');
                }
                $id = Uuid::v7();
                $now = Clock::now();
                $db->insert('addresses', $fields + ['id' => $id, 'userId' => $userId, 'createdAt' => $now, 'updatedAt' => $now]);
            } else {
                $this->assertOwn($userId, $id);
                $set = implode(', ', array_map(fn (string $column) => "$column = ?", array_keys($fields)));
                $db->run("UPDATE addresses SET $set WHERE id = ? AND userId = ?", [...array_values($fields), $id, $userId]);
            }
            if ($makeDefault || $db->value('SELECT 1 FROM addresses WHERE userId = ? AND isDefault = 1', [$userId]) === null) {
                $this->makeDefault($userId, $id);
            }

            return ['id' => $id];
        });
    }

    public function setDefaultAddress(string $userId, string $id): void
    {
        $this->db->transaction(function () use ($userId, $id): void {
            $this->lock($userId);
            $this->assertOwn($userId, $id);
            $this->makeDefault($userId, $id);
        });
    }

    /** Orders keep their own copy of an address. */
    public function removeAddress(string $userId, string $id): void
    {
        $this->db->transaction(function (Db $db) use ($userId, $id): void {
            $this->lock($userId);
            $this->assertOwn($userId, $id);
            $db->run('DELETE FROM addresses WHERE id = ? AND userId = ?', [$id, $userId]);
            $first = $db->one('SELECT id, isDefault FROM addresses WHERE userId = ? ORDER BY isDefault DESC, createdAt, id LIMIT 1', [$userId]);
            if ($first !== null && !$first['isDefault']) {
                $this->makeDefault($userId, $first['id']);
            }
        });
    }

    /** The database allows one default per buyer, so the old one goes first. */
    private function makeDefault(string $userId, string $id): void
    {
        $this->db->run('UPDATE addresses SET isDefault = 0 WHERE userId = ? AND isDefault = 1 AND id <> ?', [$userId, $id]);
        $this->db->run('UPDATE addresses SET isDefault = 1 WHERE id = ? AND userId = ?', [$id, $userId]);
    }

    private function assertOwn(string $userId, string $id): void
    {
        if ($this->db->value('SELECT 1 FROM addresses WHERE id = ? AND userId = ?', [$id, $userId]) === null) {
            throw AppError::notFound();
        }
    }

    /** One change to the address book at a time. */
    private function lock(string $userId): void
    {
        $this->db->value('SELECT id FROM users WHERE id = ? FOR UPDATE', [$userId]);
    }

    private function assertFree(string $email, string $mobile): void
    {
        $fields = [];
        if ($this->db->value('SELECT 1 FROM users WHERE email = ?', [$email]) !== null) {
            $fields['email'] = 'This email already has an account. Log in instead.';
        }
        if ($this->db->value('SELECT 1 FROM users WHERE mobile = ?', [$mobile]) !== null) {
            $fields['mobile'] = 'This number already has an account. Log in instead.';
        }
        if ($fields !== []) {
            throw AppError::fields($fields);
        }
    }

    /** @param array{lockedUntil: ?string} $user */
    private static function assertNotLocked(array $user): void
    {
        $now = Clock::now();
        if ($user['lockedUntil'] !== null && $user['lockedUntil'] > Clock::forDb($now)) {
            throw new AppError('ACCOUNT_LOCKED', 'Too many attempts. Try again in 15 minutes.', [
                'retryAfterSeconds' => max(1, strtotime($user['lockedUntil'] . ' UTC') - $now->getTimestamp()),
            ]);
        }
    }

    /** Saved on its own: the refusal that follows must not undo it. */
    private function countFailure(string $userId): void
    {
        $this->db->transaction(function (Db $db) use ($userId): void {
            $failed = $db->value('SELECT failedLoginCount FROM users WHERE id = ? FOR UPDATE', [$userId]) + 1;
            $locks = $failed >= self::MAX_FAILED;
            $db->run(
                'UPDATE users SET failedLoginCount = ?, lockedUntil = ?, updatedAt = updatedAt WHERE id = ?',
                // the count starts again, so after the lock there are five new tries
                [$locks ? 0 : $failed, $locks ? Clock::now()->modify('+' . self::LOCKED_SECONDS . ' seconds') : null, $userId],
            );
        });
    }
}
