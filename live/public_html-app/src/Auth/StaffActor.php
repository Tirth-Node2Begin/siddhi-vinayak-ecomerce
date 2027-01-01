<?php

declare(strict_types=1);

namespace App\Auth;

use App\Http\AppError;

/** A logged-in staff member. */
final class StaffActor
{
    /** @param list<string> $permissions */
    public function __construct(
        public readonly string $id,
        public readonly string $sessionId,
        public readonly string $name,
        public readonly string $role,
        public readonly bool $mustChangePassword,
        public readonly array $permissions,
        public readonly string $roleId,
        /** Has the system role, which nobody can change */
        public readonly bool $isOwner,
    ) {
    }

    public function can(string $permission): bool
    {
        return in_array($permission, $this->permissions, true);
    }

    /** Services call this too, so a new endpoint or script can't skip the check (backend.md §4.11). */
    public function assertCan(string $permission): void
    {
        if (!$this->can($permission)) {
            throw new AppError('FORBIDDEN', "You don't have access to this. Ask the owner.");
        }
    }
}
