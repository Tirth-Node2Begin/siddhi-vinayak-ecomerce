<?php

declare(strict_types=1);

namespace App\Rbac;

use App\Auth\StaffActor;
use App\Auth\StaffSessions;
use App\Http\AppError;
use App\Support\Db;

/** Who may change which staff member and which role. Used inside every write of StaffService and RoleService. */
final class StaffPolicy
{
    public function __construct(private readonly Db $db, private readonly StaffSessions $sessions)
    {
    }

    /**
     * Call it first in the transaction, and use only the actor it returns.
     *
     * The system role's row is one lock for every change to staff and roles, so these run one after the other and see
     * what the one before saved. The last active Owner is safe because of it: only an active Owner, read again here, may
     * touch an Owner, and nobody may deactivate themselves or change their own role. So the one who acts always remains.
     */
    public function begin(StaffActor $actor): StaffActor
    {
        if (!$this->db->inTransaction()) {
            throw new \LogicException('StaffPolicy::begin() needs a transaction');
        }
        $this->db->all('SELECT id FROM roles WHERE isSystem = 1 FOR UPDATE');

        $fresh = $this->sessions->reload($actor) ?? throw new AppError('UNAUTHENTICATED', 'Please log in.');
        if ($fresh->mustChangePassword) {
            throw new AppError('PASSWORD_CHANGE_REQUIRED', 'Choose a new password before you continue.');
        }
        $fresh->assertCan('staff.manage');

        return $fresh;
    }

    /**
     * Whether the actor is at least as strong as the role.
     *
     * @param list<string> $rolePermissions
     */
    public static function covers(StaffActor $actor, bool $roleIsSystem, array $rolePermissions): bool
    {
        return $actor->isOwner || (!$roleIsSystem && array_diff($rolePermissions, $actor->permissions) === []);
    }

    /** @return array{id: string, name: string, description: ?string, isSystem: bool, version: int, updatedAt: string, permissionKeys: list<string>}|null */
    public function role(string $roleId): ?array
    {
        $role = $this->db->one('SELECT id, name, description, isSystem, version, updatedAt FROM roles WHERE id = ?', [$roleId]);
        if ($role === null) {
            return null;
        }
        $keys = $this->db->all('SELECT permissionKey FROM role_permissions WHERE roleId = ?', [$roleId]);

        return [
            ...$role,
            'isSystem' => (bool) $role['isSystem'],
            'permissionKeys' => Permissions::sorted(array_column($keys, 'permissionKey')),
        ];
    }

    /** @return array{id: string, name: string, description: ?string, isSystem: bool, version: int, updatedAt: string, permissionKeys: list<string>} */
    public function assertMayGive(StaffActor $actor, string $roleId): array
    {
        $role = $this->role($roleId) ?? throw AppError::fields(['roleId' => 'Choose one from the list.']);
        if (!self::covers($actor, $role['isSystem'], $role['permissionKeys'])) {
            throw new AppError('FORBIDDEN', $role['isSystem']
                ? 'Only an Owner can give the Owner role.'
                : 'You can only give a role whose permissions you all have yourself.');
        }

        return $role;
    }

    /**
     * @param string $targetRoleId the role the person has now
     * @return array{id: string, name: string, description: ?string, isSystem: bool, version: int, updatedAt: string, permissionKeys: list<string>}
     */
    public function assertMayManage(StaffActor $actor, string $targetRoleId): array
    {
        $role = $this->role($targetRoleId) ?? throw AppError::notFound();
        if (!self::covers($actor, $role['isSystem'], $role['permissionKeys'])) {
            throw new AppError('FORBIDDEN', $role['isSystem']
                ? 'Only an Owner can change another Owner.'
                : "This person has permissions you don't have. Ask the owner.");
        }

        return $role;
    }
}
