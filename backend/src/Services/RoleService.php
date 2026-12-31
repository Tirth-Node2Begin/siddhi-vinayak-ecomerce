<?php

declare(strict_types=1);

namespace App\Services;

use App\Auth\StaffActor;
use App\Http\AppError;
use App\Http\Context;
use App\Rbac\Permissions;
use App\Rbac\StaffPolicy;
use App\Support\Clock;
use App\Support\Db;
use App\Support\Uuid;

/** Roles and what they allow (backend.md §6). A change works on the next request of everyone who has the role. */
final class RoleService
{
    public function __construct(
        private readonly Db $db,
        private readonly StaffPolicy $policy,
        private readonly AuditService $audit,
    ) {
    }

    /** @return array{items: list<array{key: string, module: string, label: string, description: string}>} */
    public function permissions(StaffActor $actor): array
    {
        $actor->assertCan('staff.manage');

        return ['items' => Permissions::ALL];
    }

    /** @return array{items: list<array<string, mixed>>} the Owner role first */
    public function list(StaffActor $actor): array
    {
        $actor->assertCan('staff.manage');

        return ['items' => $this->read($actor)];
    }

    /** @return array<string, mixed> */
    public function detail(StaffActor $actor, string $id): array
    {
        $actor->assertCan('staff.manage');

        return $this->read($actor, $id)[0] ?? throw AppError::notFound();
    }

    /**
     * @param array{name: string, description: ?string, permissionKeys: list<string>} $fields from RoleValidator
     * @return array{id: string, version: int}
     */
    public function create(StaffActor $actor, Context $ctx, array $fields): array
    {
        return $this->db->transaction(function () use ($actor, $ctx, $fields): array {
            $actor = $this->policy->begin($actor);
            self::assertHolds($actor, $fields['permissionKeys']);
            $id = Uuid::v7();
            self::uniqueName(fn () => $this->db->insert('roles', ['id' => $id, 'name' => $fields['name'], 'description' => $fields['description']]));
            $this->savePermissions($id, $fields['permissionKeys']);
            $this->audit->write($actor, $ctx, 'role.created', 'role', $id, null, $fields);

            return ['id' => $id, 'version' => 1];
        });
    }

    /**
     * @param array<string, mixed> $fields version and the fields that were sent
     * @return array{id: string, version: int}
     */
    public function update(StaffActor $actor, Context $ctx, string $id, array $fields): array
    {
        return $this->db->transaction(function () use ($actor, $ctx, $id, $fields): array {
            $actor = $this->policy->begin($actor);
            $role = $this->policy->role($id) ?? throw AppError::notFound();
            if ($fields['version'] !== $role['version']) {
                throw new AppError(
                    'VERSION_CONFLICT',
                    'This role has changed since you opened it. Load the latest version and try again.',
                    ['updatedAt' => Clock::toApi($role['updatedAt'])],
                );
            }
            self::assertMayChange($actor, $role);
            unset($fields['version']);
            self::assertHolds($actor, $fields['permissionKeys'] ?? []);

            $after = $fields + $role;
            $version = $role['version'] + 1;
            self::uniqueName(fn () => $this->db->run(
                'UPDATE roles SET name = ?, description = ?, version = ? WHERE id = ?',
                [$after['name'], $after['description'], $version, $id],
            ));
            if ($after['permissionKeys'] !== $role['permissionKeys']) {
                $this->db->run('DELETE FROM role_permissions WHERE roleId = ?', [$id]);
                $this->savePermissions($id, $after['permissionKeys']);
            }
            $this->audit->write($actor, $ctx, 'role.updated', 'role', $id, $role, $fields);

            return ['id' => $id, 'version' => $version];
        });
    }

    /** @return array{id: string} */
    public function delete(StaffActor $actor, Context $ctx, string $id): array
    {
        return $this->db->transaction(function () use ($actor, $ctx, $id): array {
            $actor = $this->policy->begin($actor);
            $role = $this->policy->role($id) ?? throw AppError::notFound();
            self::assertMayChange($actor, $role);
            $staff = $this->db->value('SELECT COUNT(*) FROM staff WHERE roleId = ?', [$id]); // deactivated ones too
            if ($staff > 0) {
                throw new AppError('CONFLICT', $staff === 1
                    ? '1 staff member still has this role. Give them another one first.'
                    : "$staff staff members still have this role. Give them another one first.");
            }
            $this->db->run('DELETE FROM roles WHERE id = ?', [$id]); // its role_permissions go with it
            $this->audit->write($actor, $ctx, 'role.deleted', 'role', $id, array_intersect_key($role, array_flip(['name', 'description', 'permissionKeys'])));

            return ['id' => $id];
        });
    }

    /** @return list<array<string, mixed>> */
    private function read(StaffActor $actor, ?string $id = null): array
    {
        $rows = $this->db->all(
            "SELECT r.id, r.version, r.name, r.description, r.isSystem, r.updatedAt,
                    (SELECT GROUP_CONCAT(p.permissionKey) FROM role_permissions p WHERE p.roleId = r.id) AS permissions,
                    (SELECT COUNT(*) FROM staff s WHERE s.roleId = r.id) AS staffCount,
                    (SELECT COUNT(*) FROM staff s WHERE s.roleId = r.id AND s.status = 'ACTIVE') AS activeStaffCount
               FROM roles r" . ($id === null ? '' : ' WHERE r.id = ?') . ' ORDER BY r.isSystem DESC, r.name, r.id',
            $id === null ? [] : [$id],
        );

        return array_map(function (array $row) use ($actor): array {
            $isSystem = (bool) $row['isSystem'];
            $keys = Permissions::sorted(explode(',', $row['permissions'] ?? ''));
            $covers = StaffPolicy::covers($actor, $isSystem, $keys);

            return [
                'id' => $row['id'],
                'version' => $row['version'],
                'name' => $row['name'],
                'description' => $row['description'],
                'isSystem' => $isSystem,
                'permissionKeys' => $keys,
                'staffCount' => $row['staffCount'],
                'activeStaffCount' => $row['activeStaffCount'],
                'canAssign' => $covers,
                'canEdit' => $covers && !$isSystem && $row['id'] !== $actor->roleId,
                'updatedAt' => Clock::toApi($row['updatedAt']),
            ];
        }, $rows);
    }

    /** @param array<string, mixed> $role from StaffPolicy::role() */
    private static function assertMayChange(StaffActor $actor, array $role): void
    {
        $why = match (true) {
            $role['isSystem'] => 'Nobody can change the Owner role.',
            $role['id'] === $actor->roleId => "You can't change the role you have yourself. Ask the owner.",
            !StaffPolicy::covers($actor, false, $role['permissionKeys']) => "This role has permissions you don't have. Ask the owner.",
            default => null,
        };
        if ($why !== null) {
            throw new AppError('FORBIDDEN', $why);
        }
    }

    /** @param list<string> $permissionKeys */
    private static function assertHolds(StaffActor $actor, array $permissionKeys): void
    {
        if (!StaffPolicy::covers($actor, false, $permissionKeys)) {
            $why = 'You can only give permissions you have yourself.';
            throw new AppError('FORBIDDEN', $why, ['fields' => ['permissionKeys' => $why]]);
        }
    }

    /** @param list<string> $permissionKeys */
    private function savePermissions(string $roleId, array $permissionKeys): void
    {
        foreach ($permissionKeys as $key) {
            $this->db->insert('role_permissions', ['roleId' => $roleId, 'permissionKey' => $key]);
        }
    }

    private static function uniqueName(callable $write): void
    {
        try {
            $write();
        } catch (\PDOException $error) {
            $taken = 'Another role already has this name.';
            throw Db::isDuplicateKey($error) ? new AppError('CONFLICT', $taken, ['fields' => ['name' => $taken]]) : $error;
        }
    }
}
