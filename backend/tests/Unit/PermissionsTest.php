<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Rbac\Permissions;
use PHPUnit\Framework\TestCase;

final class PermissionsTest extends TestCase
{
    /** The same list is checked against frontend/src/shared/permissions.ts, so both sides stay equal. */
    public function testSharedList(): void
    {
        $file = dirname(__DIR__, 3) . '/shared-tests/permissions.json';
        $shared = json_decode((string) file_get_contents($file), true, 512, JSON_THROW_ON_ERROR);

        self::assertSame($shared['permissions'], Permissions::ALL);
        self::assertSame($shared['roles'], Permissions::defaultRoles());
    }

    public function testRolesUseOnlyKeysThatExist(): void
    {
        $keys = array_column(Permissions::ALL, 'key');
        self::assertSame($keys, array_values(array_unique($keys)));
        foreach (Permissions::defaultRoles() as $role => $permissions) {
            self::assertSame([], array_diff($permissions, $keys), $role);
        }
    }
}
