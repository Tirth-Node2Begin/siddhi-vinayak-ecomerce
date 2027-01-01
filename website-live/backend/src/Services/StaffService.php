<?php

declare(strict_types=1);

namespace App\Services;

use App\Auth\Passwords;
use App\Auth\StaffActor;
use App\Auth\StaffSessions;
use App\Http\AppError;
use App\Http\Context;
use App\Rbac\StaffPolicy;
use App\Support\Clock;
use App\Support\Db;
use App\Support\Uuid;

/** The staff accounts (backend.md §6.2 and §8.12). Nobody is deleted: their name stays on what they did. */
final class StaffService
{
    private const SELECT = 'SELECT s.id, s.name, s.email, s.mobile, s.status, s.lockedUntil, s.mustChangePassword, s.lastLoginAt,
            s.createdAt, s.deactivatedAt, s.updatedAt, s.roleId, r.name AS role, r.isSystem,
            (SELECT GROUP_CONCAT(p.permissionKey) FROM role_permissions p WHERE p.roleId = r.id) AS permissions
        FROM staff s JOIN roles r ON r.id = s.roleId';

    public function __construct(
        private readonly Db $db,
        private readonly StaffPolicy $policy,
        private readonly StaffSessions $sessions,
        private readonly AuditService $audit,
    ) {
    }

    /**
     * @param array{q: ?string, state: ?string, roleId: ?string, page: int, pageSize: int} $query
     * @return array{items: list<array<string, mixed>>, page: int, pageSize: int, total: int}
     */
    public function list(StaffActor $actor, array $query): array
    {
        $actor->assertCan('staff.manage');
        [$where, $params] = self::search($query['q']);
        if ($query['state'] !== null) {
            $where .= ' AND s.status = ?';
            $params[] = $query['state'] === 'DEACTIVATED' ? 'DEACTIVATED' : 'ACTIVE';
        }
        if ($query['state'] === 'LOCKED' || $query['state'] === 'ACTIVE') {
            $where .= $query['state'] === 'LOCKED' ? ' AND s.lockedUntil > ?' : ' AND (s.lockedUntil IS NULL OR s.lockedUntil <= ?)';
            $params[] = Clock::now();
        }
        if ($query['roleId'] !== null) {
            $where .= ' AND s.roleId = ?';
            $params[] = $query['roleId'];
        }

        $rows = $this->db->all(
            self::SELECT . " WHERE $where ORDER BY s.name, s.id LIMIT ? OFFSET ?",
            [...$params, $query['pageSize'], ($query['page'] - 1) * $query['pageSize']],
        );

        return [
            'items' => array_map(fn (array $row) => self::member($actor, $row), $rows),
            'page' => $query['page'],
            'pageSize' => $query['pageSize'],
            'total' => $this->db->value("SELECT COUNT(*) FROM staff s WHERE $where", $params),
        ];
    }

    /** @return array<string, mixed> */
    public function detail(StaffActor $actor, string $id): array
    {
        $actor->assertCan('staff.manage');

        return self::member($actor, $this->db->one(self::SELECT . ' WHERE s.id = ?', [$id]) ?? throw AppError::notFound());
    }

    /**
     * @param array{name: string, email: string, mobile: ?string, roleId: string} $fields
     * @return array{id: string, updatedAt: string, temporaryPassword: string} the password is nowhere else, so it can't be shown again
     */
    public function create(StaffActor $actor, Context $ctx, array $fields): array
    {
        $actor->assertCan('staff.manage');
        [$password, $hash] = self::temporaryPassword();

        return $this->db->transaction(function () use ($actor, $ctx, $fields, $password, $hash): array {
            $actor = $this->policy->begin($actor);
            $role = $this->policy->assertMayGive($actor, $fields['roleId']);
            $id = Uuid::v7();
            $now = Clock::now();
            try {
                $this->db->insert('staff', $fields + [
                    'id' => $id, 'passwordHash' => $hash, 'mustChangePassword' => true, 'createdAt' => $now, 'updatedAt' => $now,
                ]);
            } catch (\PDOException $error) {
                if (!Db::isDuplicateKey($error)) {
                    throw $error;
                }
                $message = 'Another staff member already uses this email.';
                throw new AppError('CONFLICT', $message, ['fields' => ['email' => $message]]);
            }
            $this->audit->write($actor, $ctx, 'staff.created', 'staff', $id, null, [
                'name' => $fields['name'], 'email' => $fields['email'], 'mobile' => $fields['mobile'], 'role' => $role['name'],
            ]);

            return self::saved($id, $now) + ['temporaryPassword' => $password];
        });
    }

    /**
     * @param array{updatedAt: string, name?: string, mobile?: ?string, roleId?: string} $fields only what was sent
     * @return array{id: string, updatedAt: string}
     */
    public function update(StaffActor $actor, Context $ctx, string $id, array $fields): array
    {
        return $this->db->transaction(function () use ($actor, $ctx, $id, $fields): array {
            $actor = $this->policy->begin($actor);
            $staff = $this->lock($id);
            CatalogueRecords::assertVersion('staff member', $staff, $fields['updatedAt']);
            unset($fields['updatedAt']);

            $newRole = ($fields['roleId'] ?? $staff['roleId']) === $staff['roleId'] ? null : $fields['roleId'];
            if ($id === $actor->id) {
                if ($newRole !== null) {
                    throw new AppError('FORBIDDEN', "You can't change your own role.");
                }
            } else {
                $oldRole = $this->policy->assertMayManage($actor, $staff['roleId']);
            }
            if ($newRole !== null) {
                $newRole = $this->policy->assertMayGive($actor, $newRole);
            }

            $updatedAt = CatalogueRecords::nextUpdatedAt($staff['updatedAt']);
            (new CatalogueRecords($this->db))->change('staff', $id, $fields + ['updatedAt' => $updatedAt]);
            $details = array_diff_key($fields, ['roleId' => 0]);
            if (AuditService::changed($staff, $details)[1] !== []) {
                $this->audit->write($actor, $ctx, 'staff.updated', 'staff', $id, $staff, $details);
            }
            if ($newRole !== null) {
                $this->sessions->endAll($id);
                $this->audit->write($actor, $ctx, 'staff.role_changed', 'staff', $id, ['role' => $oldRole['name']], ['role' => $newRole['name']]);
            }

            return self::saved($id, $updatedAt);
        });
    }

    /** @return array{id: string, updatedAt: string} */
    public function deactivate(StaffActor $actor, Context $ctx, string $id): array
    {
        return $this->changeStatus($actor, $ctx, $id, 'DEACTIVATED');
    }

    /** @return array{id: string, updatedAt: string} */
    public function reactivate(StaffActor $actor, Context $ctx, string $id): array
    {
        return $this->changeStatus($actor, $ctx, $id, 'ACTIVE');
    }

    /** @return array{id: string, updatedAt: string, temporaryPassword: string} */
    public function resetPassword(StaffActor $actor, Context $ctx, string $id): array
    {
        $actor->assertCan('staff.manage');
        [$password, $hash] = self::temporaryPassword();

        return $this->db->transaction(function () use ($actor, $ctx, $id, $password, $hash): array {
            $actor = $this->policy->begin($actor);
            $staff = $this->lock($id);
            if ($id === $actor->id) {
                throw new AppError('FORBIDDEN', 'Use Change password for your own account.');
            }
            $this->policy->assertMayManage($actor, $staff['roleId']);
            $updatedAt = CatalogueRecords::nextUpdatedAt($staff['updatedAt']);
            (new CatalogueRecords($this->db))->change('staff', $id, [
                'passwordHash' => $hash, 'mustChangePassword' => true, 'failedLoginCount' => 0, 'lockedUntil' => null, 'updatedAt' => $updatedAt,
            ]);
            $this->sessions->endAll($id);
            $this->audit->write($actor, $ctx, 'staff.password_reset', 'staff', $id);

            return self::saved($id, $updatedAt) + ['temporaryPassword' => $password];
        });
    }

    /**
     * @param 'ACTIVE'|'DEACTIVATED' $to
     * @return array{id: string, updatedAt: string}
     */
    private function changeStatus(StaffActor $actor, Context $ctx, string $id, string $to): array
    {
        return $this->db->transaction(function () use ($actor, $ctx, $id, $to): array {
            $actor = $this->policy->begin($actor);
            $staff = $this->lock($id);
            if ($id === $actor->id && $to === 'DEACTIVATED') {
                throw new AppError('FORBIDDEN', "You can't deactivate your own account.");
            }
            $this->policy->assertMayManage($actor, $staff['roleId']);
            if ($staff['status'] === $to) {
                $message = $to === 'ACTIVE' ? 'This account is already active.' : 'This account is already deactivated.';
                throw new AppError('INVALID_STATUS_TRANSITION', $message, ['currentStatus' => $to]);
            }
            $updatedAt = CatalogueRecords::nextUpdatedAt($staff['updatedAt']);
            (new CatalogueRecords($this->db))->change('staff', $id, $to === 'ACTIVE'
                ? ['status' => $to, 'deactivatedAt' => null, 'failedLoginCount' => 0, 'lockedUntil' => null, 'updatedAt' => $updatedAt]
                : ['status' => $to, 'deactivatedAt' => $updatedAt, 'updatedAt' => $updatedAt]);
            $this->sessions->endAll($id);
            $this->audit->write(
                $actor,
                $ctx,
                $to === 'ACTIVE' ? 'staff.reactivated' : 'staff.deactivated',
                'staff',
                $id,
                ['status' => $staff['status']],
                ['status' => $to],
            );

            return self::saved($id, $updatedAt);
        });
    }

    /** @return array<string, mixed> */
    private function lock(string $id): array
    {
        return $this->db->one('SELECT name, mobile, roleId, status, updatedAt FROM staff WHERE id = ? FOR UPDATE', [$id]) ?? throw AppError::notFound();
    }

    /** @return array{string, string} the password and its hash; made before the transaction, because hashing is slow on purpose */
    private static function temporaryPassword(): array
    {
        $password = bin2hex(random_bytes(8));

        return [$password, Passwords::hash($password)];
    }

    /** @return array{id: string, updatedAt: string} */
    private static function saved(string $id, \DateTimeImmutable $updatedAt): array
    {
        return ['id' => $id, 'updatedAt' => Clock::toApi(Clock::forDb($updatedAt))];
    }

    /**
     * @param array<string, mixed> $row
     * @return array<string, mixed>
     */
    private static function member(StaffActor $actor, array $row): array
    {
        $isLocked = $row['status'] === 'ACTIVE' && $row['lockedUntil'] !== null && $row['lockedUntil'] > Clock::forDb(Clock::now());
        $permissions = $row['permissions'] === null ? [] : explode(',', $row['permissions']);

        return [
            'id' => $row['id'],
            'name' => $row['name'],
            'email' => $row['email'],
            'mobile' => $row['mobile'],
            'role' => ['id' => $row['roleId'], 'name' => $row['role'], 'isSystem' => (bool) $row['isSystem']],
            'state' => $isLocked ? 'LOCKED' : $row['status'],
            'lockedUntil' => $isLocked ? Clock::toApi($row['lockedUntil']) : null,
            'mustChangePassword' => (bool) $row['mustChangePassword'],
            'lastLoginAt' => Clock::toApi($row['lastLoginAt']),
            'canManage' => StaffPolicy::covers($actor, (bool) $row['isSystem'], $permissions),
            'createdAt' => Clock::toApi($row['createdAt']),
            'deactivatedAt' => Clock::toApi($row['deactivatedAt']),
            'updatedAt' => Clock::toApi($row['updatedAt']),
        ];
    }

    /**
     * Every word somewhere in the name, email or mobile, or the whole text as a mobile number (like VendorQueryService).
     *
     * @return array{string, list<string>} a condition and its values
     */
    private static function search(?string $q): array
    {
        $words = preg_split('/\s+/u', $q ?? '', flags: PREG_SPLIT_NO_EMPTY) ?: [];
        if ($words === []) {
            return ['1 = 1', []];
        }
        // the number without its +91, or "91" would find everyone
        $where = implode(' AND ', array_fill(0, count($words), "CONCAT_WS(' ', s.name, s.email, SUBSTRING(s.mobile, 4)) LIKE ?"));
        $params = array_map(fn (string $word) => '%' . addcslashes($word, '%_\\') . '%', $words);

        // 99983 20254, 099983-20254, +91 99983 20254, or only a part of it
        if (preg_match('/^\+?[0-9\s().-]+$/u', (string) $q)) {
            $digits = preg_replace('/^(\+91|0*91(?=[0-9]{10}$)|0+)/', '', (string) preg_replace('/[^0-9+]/', '', (string) $q));
            if ($digits !== '') {
                $where = "($where) OR SUBSTRING(s.mobile, 4) LIKE ?";
                $params[] = "%$digits%";
            }
        }

        return ["($where)", $params];
    }
}
