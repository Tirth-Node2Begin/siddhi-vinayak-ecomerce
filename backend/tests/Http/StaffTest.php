<?php

declare(strict_types=1);

namespace Tests\Http;

use App\Http\Context;
use App\Http\Response;
use App\Support\Clock;
use App\Support\Uuid;

/** Staff accounts in the CRM (backend.md §6.2 and §8.12). */
final class StaffTest extends CatalogueTestCase
{
    /** @var array{id: string, roleId: string, cookies: array<string, string>} */
    private array $owner;
    private string $ownerRole;

    protected function setUp(): void
    {
        parent::setUp();
        $this->ownerRole = $this->db->value('SELECT id FROM roles WHERE isSystem = 1');
        $this->owner = $this->owner();
        $this->manager = $this->staff(['staff.manage', 'orders.view']); // a delegated admin
    }

    /** Without the answer in the message: it could hold a temporary password. */
    protected function refused(string $code, string $method, string $path, array $body = [], ?array $staff = null, array $headers = []): array
    {
        $answer = $this->call($method, $path, $body, $staff, $headers);
        self::assertSame($code, self::code($answer), "$method $path");

        return json_decode($answer->body, true)['error'];
    }

    public function testANewPersonGetsATemporaryPasswordThatIsKeptNowhere(): void
    {
        $role = $this->role(['orders.view']);
        $saved = $this->ok('POST', '/crm/staff', [
            'name' => " Clerk $this->tag ", 'email' => " $this->tag@Example.com ", 'mobile' => '099983 20254', 'roleId' => $role,
        ]);
        self::assertSame(['id', 'updatedAt', 'temporaryPassword'], array_keys($saved));
        $first = $saved['temporaryPassword'];
        $member = $this->detail($saved['id']);
        self::assertEquals([
            'id' => $saved['id'], 'name' => "Clerk $this->tag", 'email' => "$this->tag@example.com", 'mobile' => '+919998320254',
            'role' => ['id' => $role, 'name' => "Test $role", 'isSystem' => false], 'state' => 'ACTIVE', 'lockedUntil' => null,
            'mustChangePassword' => true, 'lastLoginAt' => null, 'canManage' => true, 'createdAt' => $saved['updatedAt'],
            'deactivatedAt' => null, 'updatedAt' => $saved['updatedAt'],
        ], $member);
        self::assertEquals([[
            'action' => 'staff.created', 'entityType' => 'staff', 'staffId' => $this->manager['id'], 'before' => null,
            'after' => ['name' => "Clerk $this->tag", 'email' => "$this->tag@example.com", 'mobile' => '+919998320254', 'role' => "Test $role"],
        ]], $this->audit($saved['id']));

        // first login: nothing else opens until the password is changed
        $clerk = ['cookies' => $this->logIn($member['email'], $first)];
        $order = '/crm/orders/' . Uuid::v7();
        $this->refused('PASSWORD_CHANGE_REQUIRED', 'GET', $order, staff: $clerk);
        $this->ok('POST', '/crm/auth/password/change', ['currentPassword' => $first, 'newPassword' => "$this->tag of my own"], $clerk);
        $this->refused('NOT_FOUND', 'GET', $order, staff: $clerk);
        self::assertSame('UNAUTHENTICATED', self::code($this->tryLogIn($member['email'], $first)));

        $second = $this->ok('POST', "/crm/staff/{$saved['id']}/reset-password")['temporaryPassword'];
        $this->refused('UNAUTHENTICATED', 'GET', '/crm/auth/me', staff: $clerk);
        self::assertSame('UNAUTHENTICATED', self::code($this->tryLogIn($member['email'], "$this->tag of my own")));
        self::assertTrue($this->detail($saved['id'])['mustChangePassword']);
        $this->logIn($member['email'], $second);

        foreach (['audit_logs', 'notifications', 'idempotency_keys'] as $table) {
            $rows = (string) json_encode($this->db->all("SELECT * FROM $table"));
            self::assertFalse(str_contains($rows, $first) || str_contains($rows, $second), $table);
        }
    }

    public function testRefusesWrongFields(): void
    {
        $fine = ['name' => 'X', 'email' => "$this->tag@example.com", 'roleId' => $this->role()];
        foreach ([
            [['name' => str_repeat('x', 121)], ['name' => 'Use at most 120 characters.']],
            [['email' => 'x@'], ['email' => 'Enter a valid email address.']],
            [['mobile' => '123'], ['mobile' => 'Enter a 10-digit mobile number.']],
            [['roleId' => Uuid::v7()], ['roleId' => 'Choose one from the list.']],
            [['status' => 'ACTIVE'], ['status' => 'There is no such field.']],
        ] as [$body, $fields]) {
            self::assertSame($fields, $this->refused('VALIDATION_FAILED', 'POST', '/crm/staff', $body + $fine)['fields']);
        }
        $clerk = $this->staff();
        $version = $this->version($clerk['id']);
        $this->refused('VALIDATION_FAILED', 'PATCH', "/crm/staff/{$clerk['id']}", ['updatedAt' => $version, 'email' => 'new@example.com']);

        $taken = ['email' => strtoupper("{$clerk['id']}@example.com")] + $fine;
        self::assertSame(['email' => 'Another staff member already uses this email.'], $this->refused('CONFLICT', 'POST', '/crm/staff', $taken)['fields']);
    }

    public function testAnEditAndANewRole(): void
    {
        $clerk = $this->staff(['orders.view']);
        $path = "/crm/staff/{$clerk['id']}";
        $old = $this->version($clerk['id']);
        $new = $this->ok('PATCH', $path, ['updatedAt' => $old, 'name' => 'Renamed', 'mobile' => '9998320254', 'roleId' => $clerk['roleId']])['updatedAt'];
        self::assertSame($new, $this->refused('VERSION_CONFLICT', 'PATCH', $path, ['updatedAt' => $old, 'name' => 'Lost'])['updatedAt']);
        $this->ok('GET', '/crm/auth/me', staff: $clerk); // the same role: still logged in

        $role = $this->role(['staff.manage']);
        $this->ok('PATCH', $path, ['updatedAt' => $new, 'name' => 'Again', 'roleId' => $role]);
        $this->refused('UNAUTHENTICATED', 'GET', '/crm/auth/me', staff: $clerk);
        self::assertSame(['Again', '+919998320254', $role], [$this->detail($clerk['id'])['name'], $this->detail($clerk['id'])['mobile'], $this->detail($clerk['id'])['role']['id']]);
        $log = array_map(fn (array $row) => [$row['action'], $row['before'], $row['after']], $this->audit($clerk['id']));
        self::assertSame([
            ['staff.updated', ['name' => 'Test Staff', 'mobile' => null], ['name' => 'Renamed', 'mobile' => '+919998320254']],
            ['staff.updated', ['name' => 'Renamed'], ['name' => 'Again']],
            ['staff.role_changed', ['role' => "Test {$clerk['roleId']}"], ['role' => "Test $role"]],
        ], $log);
    }

    public function testDeactivatingAndResettingEndEveryLogin(): void
    {
        $clerk = $this->staff(staff: ['failedLoginCount' => 3]);
        $path = "/crm/staff/{$clerk['id']}";
        $phone = $this->session($clerk['id']);
        $this->ok('POST', "$path/deactivate");
        foreach ([$clerk, $phone] as $device) {
            $this->refused('UNAUTHENTICATED', 'GET', '/crm/auth/me', staff: $device);
        }
        self::assertSame('DEACTIVATED', $this->detail($clerk['id'])['state']);
        self::assertNotNull($this->detail($clerk['id'])['deactivatedAt']);
        self::assertSame('DEACTIVATED', $this->refused('INVALID_STATUS_TRANSITION', 'POST', "$path/deactivate")['currentStatus']);

        $this->db->run('UPDATE staff SET lockedUntil = ? WHERE id = ?', [Clock::now()->modify('+10 minutes'), $clerk['id']]);
        $this->ok('POST', "$path/reactivate");
        self::assertSame(['ACTIVE', null], [$this->detail($clerk['id'])['state'], $this->detail($clerk['id'])['deactivatedAt']]);
        self::assertSame('ACTIVE', $this->refused('INVALID_STATUS_TRANSITION', 'POST', "$path/reactivate")['currentStatus']);
        $this->refused('UNAUTHENTICATED', 'GET', '/crm/auth/me', staff: $clerk); // no login comes back

        $devices = [$this->session($clerk['id']), $this->session($clerk['id'])];
        $this->db->run('UPDATE staff SET lockedUntil = ? WHERE id = ?', [Clock::now()->modify('+10 minutes'), $clerk['id']]);
        $this->ok('POST', "$path/reset-password");
        foreach ($devices as $device) {
            $this->refused('UNAUTHENTICATED', 'GET', '/crm/auth/me', staff: $device);
        }
        self::assertSame(['ACTIVE', true], [$this->detail($clerk['id'])['state'], $this->detail($clerk['id'])['mustChangePassword']]);
        self::assertSame(['staff.deactivated', 'staff.reactivated', 'staff.password_reset'], array_column($this->audit($clerk['id']), 'action'));
    }

    public function testNobodyChangesTheirOwnRoleOrAccess(): void
    {
        foreach ([$this->manager, $this->owner] as $self) {
            $path = "/crm/staff/{$self['id']}";
            $this->refused('FORBIDDEN', 'PATCH', $path, ['updatedAt' => $this->version($self['id']), 'roleId' => $this->role()], $self);
            $this->refused('FORBIDDEN', 'POST', "$path/deactivate", staff: $self);
            $this->refused('FORBIDDEN', 'POST', "$path/reset-password", staff: $self);
            $this->ok('PATCH', $path, ['updatedAt' => $this->version($self['id']), 'name' => 'My New Name'], $self);
            self::assertSame('My New Name', $this->ok('GET', '/crm/auth/me', staff: $self)['name']);
        }
    }

    public function testADelegatedAdminStaysBelowStrongerRoles(): void
    {
        $stronger = $this->staff(['orders.view', 'orders.cancel']);
        $weaker = $this->staff(['orders.view']);
        foreach ([[$stronger, "permissions you don't have"], [$this->owner, 'Only an Owner']] as [$target, $why]) {
            self::assertFalse($this->detail($target['id'])['canManage']);
            $path = "/crm/staff/{$target['id']}";
            $edit = ['updatedAt' => $this->version($target['id'])];
            self::assertStringContainsString($why, $this->refused('FORBIDDEN', 'PATCH', $path, $edit + ['name' => 'X'])['message']);
            $this->refused('FORBIDDEN', 'PATCH', $path, $edit + ['roleId' => $weaker['roleId']]);
            foreach (['deactivate', 'reactivate', 'reset-password'] as $step) {
                $this->refused('FORBIDDEN', 'POST', "$path/$step");
            }
            $this->ok('GET', '/crm/auth/me', staff: $target);
        }
        foreach ([$stronger['roleId'], $this->ownerRole] as $roleId) {
            $this->refused('FORBIDDEN', 'PATCH', "/crm/staff/{$weaker['id']}", ['updatedAt' => $this->version($weaker['id']), 'roleId' => $roleId]);
            $this->refused('FORBIDDEN', 'POST', '/crm/staff', ['name' => 'X', 'email' => "$this->tag@example.com", 'roleId' => $roleId]);
        }
        self::assertNull($this->db->value('SELECT id FROM staff WHERE email = ?', ["$this->tag@example.com"]));

        // an Owner may do all of it
        $second = $this->owner();
        self::assertTrue($this->ok('GET', "/crm/staff/{$second['id']}", staff: $this->owner)['canManage']);
        $this->ok('POST', "/crm/staff/{$second['id']}/deactivate", staff: $this->owner);
        $this->ok('PATCH', "/crm/staff/{$weaker['id']}", ['updatedAt' => $this->version($weaker['id']), 'roleId' => $this->ownerRole], $this->owner);
        self::assertTrue($this->detail($weaker['id'])['role']['isSystem']);
    }

    public function testTheList(): void
    {
        $role = $this->role();
        $soon = Clock::now()->modify('+10 minutes');
        $add = fn (string $name, array $fields = []) => $this->staff(staff: ['name' => "$name $this->tag", 'roleId' => $role] + $fields)['id'];
        $locked = $add('Locked', ['lockedUntil' => $soon]);
        $before = $add('Before', ['lockedUntil' => Clock::now()->modify('-1 minute'), 'mobile' => '+919123456780']);
        $gone = $add('Gone', ['status' => 'DEACTIVATED', 'lockedUntil' => $soon]);
        $ids = fn (string $query) => array_column($this->ok('GET', "/crm/staff?roleId=$role&$query")['items'], 'id');
        self::assertSame([$before, $gone, $locked], $ids(''));
        self::assertSame([[$before], [$locked], [$gone]], [$ids('state=ACTIVE'), $ids('state=LOCKED'), $ids('state=DEACTIVATED')]);
        self::assertSame(['LOCKED', 'DEACTIVATED', null], [$this->detail($locked)['state'], $this->detail($gone)['state'], $this->detail($gone)['lockedUntil']]);
        self::assertSame(Clock::toApi(Clock::forDb($soon)), $this->detail($locked)['lockedUntil']);

        self::assertSame([$gone], $ids("q=gone+$this->tag"));
        self::assertSame([$gone], $ids("q=$gone@example"));
        self::assertSame([$before], $ids('q=' . urlencode('091234 56780')));
        self::assertSame([$locked], $ids('pageSize=2&page=2'));
        self::assertSame(3, $this->ok('GET', "/crm/staff?roleId=$role&pageSize=1")['total']);
        $this->refused('VALIDATION_FAILED', 'GET', '/crm/staff?state=GONE');
    }

    /** @param list<string> $permissions */
    private function role(array $permissions = []): string
    {
        $staff = $this->staff($permissions);
        $this->db->run('DELETE FROM staff WHERE id = ?', [$staff['id']]);

        return $staff['roleId'];
    }

    private function owner(): array
    {
        return $this->staff(staff: ['roleId' => $this->ownerRole]);
    }

    /** @return array{cookies: array<string, string>} one more device */
    private function session(string $staffId): array
    {
        return ['cookies' => ['sv_staff' => $this->app->staffSessions()->start($staffId, new Context('req_test', $this->ip))]];
    }

    /** @return array<string, mixed> */
    private function detail(string $id): array
    {
        return $this->ok('GET', "/crm/staff/$id");
    }

    private function version(string $id): string
    {
        return Clock::toApi($this->db->value('SELECT updatedAt FROM staff WHERE id = ?', [$id]));
    }

    private function tryLogIn(string $email, #[\SensitiveParameter] string $password): Response
    {
        return $this->send('POST /crm/auth/login', body: ['email' => $email, 'password' => $password]);
    }

    /** @return array<string, string> cookies */
    private function logIn(string $email, #[\SensitiveParameter] string $password): array
    {
        $answer = $this->tryLogIn($email, $password);
        self::assertSame(200, $answer->status, 'login');

        return ['sv_staff' => explode(';', substr($answer->cookies[0], 9))[0]];
    }
}
