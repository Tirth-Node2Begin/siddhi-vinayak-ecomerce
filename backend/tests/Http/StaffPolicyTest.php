<?php

declare(strict_types=1);

namespace Tests\Http;

use App\Auth\StaffActor;
use App\Http\AppError;
use App\Rbac\Permissions;
use App\Rbac\StaffPolicy;
use App\Support\Uuid;
use PHPUnit\Framework\Attributes\DataProvider;

/** Who may change whom (backend.md §6.2). */
final class StaffPolicyTest extends ApiTestCase
{
    #[DataProvider('strengths')]
    public function testCovers(bool $expected, bool $isOwner, array $held, bool $roleIsSystem, array $rolePermissions): void
    {
        $actor = new StaffActor('id', 'session', 'Name', 'Role', false, $held, 'role', $isOwner);
        self::assertSame($expected, StaffPolicy::covers($actor, $roleIsSystem, $rolePermissions));
    }

    public static function strengths(): array
    {
        $all = array_column(Permissions::ALL, 'key');

        return [
            'an Owner covers the Owner role' => [true, true, $all, true, $all],
            'an Owner covers a permission that was not added to the role yet' => [true, true, [], false, ['orders.view']],
            'all permissions are still not the Owner role' => [false, false, $all, true, $all],
            'a system role without permissions neither' => [false, false, $all, true, []],
            'the same permissions' => [true, false, ['staff.manage', 'orders.view'], false, ['orders.view', 'staff.manage']],
            'fewer' => [true, false, ['staff.manage', 'orders.view'], false, ['orders.view']],
            'none' => [true, false, ['staff.manage'], false, []],
            'one more' => [false, false, ['staff.manage'], false, ['staff.manage', 'orders.view']],
        ];
    }

    #[DataProvider('changesDuringARequest')]
    public function testBeginReadsTheLoginAgain(string $code, string $sql, string $column): void
    {
        $staff = $this->staff(['staff.manage']);
        $actor = $this->actor($staff);
        $this->db->run($sql, [$staff[$column]]);
        self::assertSame($code, $this->refusal(fn (StaffPolicy $policy) => $policy->begin($actor)));
    }

    public static function changesDuringARequest(): array
    {
        return [
            'logged out' => ['UNAUTHENTICATED', 'UPDATE staff_sessions SET revokedAt = NOW(6) WHERE staffId = ?', 'id'],
            'deactivated' => ['UNAUTHENTICATED', "UPDATE staff SET status = 'DEACTIVATED' WHERE id = ?", 'id'],
            'password reset' => ['PASSWORD_CHANGE_REQUIRED', 'UPDATE staff SET mustChangePassword = 1 WHERE id = ?', 'id'],
            'right removed' => ['FORBIDDEN', "DELETE FROM role_permissions WHERE permissionKey = 'staff.manage' AND roleId = ?", 'roleId'],
        ];
    }

    public function testBeginReturnsTheActorAsItIsNow(): void
    {
        $staff = $this->staff(['staff.manage', 'orders.view']);
        $actor = $this->actor($staff);
        $this->db->run("DELETE FROM role_permissions WHERE permissionKey = 'orders.view' AND roleId = ?", [$staff['roleId']]);
        $fresh = $this->db->transaction(fn () => $this->app->staffPolicy()->begin($actor));
        self::assertSame([$staff['id'], ['staff.manage']], [$fresh->id, $fresh->permissions]);
    }

    public function testBeginNeedsATransaction(): void
    {
        $this->expectException(\LogicException::class);
        $this->app->staffPolicy()->begin($this->actor($this->staff(['staff.manage'])));
    }

    public function testGivingARoleAndManagingAPerson(): void
    {
        $actor = $this->actor($this->staff(['staff.manage', 'orders.view']));
        $ownerRole = $this->db->value('SELECT id FROM roles WHERE isSystem = 1');
        $weaker = $this->staff(['orders.view'])['roleId'];
        $stronger = $this->staff(['orders.cancel'])['roleId'];
        $policy = $this->app->staffPolicy();
        self::assertSame(['orders.view'], $policy->assertMayGive($actor, $weaker)['permissionKeys']);
        self::assertSame($weaker, $policy->assertMayManage($actor, $weaker)['id']);
        foreach ([$stronger, $ownerRole] as $role) {
            self::assertSame('FORBIDDEN', $this->refusal(fn () => $policy->assertMayGive($actor, $role)));
            self::assertSame('FORBIDDEN', $this->refusal(fn () => $policy->assertMayManage($actor, $role)));
        }
        self::assertSame('VALIDATION_FAILED', $this->refusal(fn () => $policy->assertMayGive($actor, Uuid::v7())));

        $owner = $this->actor($this->staff(staff: ['roleId' => $ownerRole]));
        self::assertTrue($policy->assertMayGive($owner, $ownerRole)['isSystem']);
        self::assertTrue($policy->assertMayManage($owner, $ownerRole)['isSystem']);
    }

    private function actor(array $staff): StaffActor
    {
        return $this->app->staffSessions()->find($staff['cookies']['sv_staff']) ?? self::fail('not logged in');
    }

    private function refusal(callable $work): string
    {
        try {
            $this->db->transaction(fn () => $work($this->app->staffPolicy()));
        } catch (AppError $error) {
            return $error->errorCode;
        }

        return 'nothing';
    }
}
