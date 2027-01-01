<?php

declare(strict_types=1);

namespace Tests\Http;

use App\Rbac\Permissions;
use App\Support\Uuid;
use PHPUnit\Framework\Attributes\DataProvider;

/** Roles in the CRM (backend.md §6.2 and §8.12). $this->manager is an Owner here. */
final class RoleTest extends CatalogueTestCase
{
    private string $ownerRole;

    protected function setUp(): void
    {
        parent::setUp();
        $this->ownerRole = $this->db->value('SELECT id FROM roles WHERE isSystem = 1');
        $this->manager = $this->staff(staff: ['roleId' => $this->ownerRole]);
    }

    public function testARoleFromCreationToDeletion(): void
    {
        $id = $this->role('Clerk', ['orders.update_status', 'orders.view'], ['description' => '  Sends orders ']);
        $role = $this->ok('GET', "/crm/roles/$id");
        self::assertSame([
            'id' => $id, 'version' => 1, 'name' => "Clerk $this->tag", 'description' => 'Sends orders', 'isSystem' => false,
            'permissionKeys' => ['orders.view', 'orders.update_status'], 'staffCount' => 0, 'activeStaffCount' => 0,
            'canAssign' => true, 'canEdit' => true, 'updatedAt' => $role['updatedAt'],
        ], $role);

        self::assertSame(
            ['id' => $id, 'version' => 2],
            $this->ok('PATCH', "/crm/roles/$id", ['version' => 1, 'description' => '', 'permissionKeys' => ['orders.view', 'catalog.view']]),
        );
        $role = $this->ok('GET', "/crm/roles/$id");
        self::assertSame([2, "Clerk $this->tag", null, ['catalog.view', 'orders.view']], [$role['version'], $role['name'], $role['description'], $role['permissionKeys']]);
        self::assertSame(['id' => $id], $this->ok('DELETE', "/crm/roles/$id"));
        $this->refused('NOT_FOUND', 'GET', "/crm/roles/$id");
        $this->refused('NOT_FOUND', 'PATCH', "/crm/roles/$id", ['version' => 2]);
        $this->refused('NOT_FOUND', 'DELETE', "/crm/roles/$id");

        $name = "Clerk $this->tag";
        self::assertSame([
            ['role.created', null, ['name' => $name, 'description' => 'Sends orders', 'permissionKeys' => ['orders.view', 'orders.update_status']]],
            ['role.updated', ['description' => 'Sends orders', 'permissionKeys' => ['orders.view', 'orders.update_status']], ['description' => null, 'permissionKeys' => ['catalog.view', 'orders.view']]],
            ['role.deleted', ['name' => $name, 'description' => null, 'permissionKeys' => ['catalog.view', 'orders.view']], null],
        ], array_map(fn (array $row) => [$row['action'], $row['before'], $row['after']], $this->audit($id)));
        self::assertSame(['role', $this->manager['id']], [$this->audit($id)[0]['entityType'], $this->audit($id)[0]['staffId']]);
    }

    public function testTheListAndThePermissions(): void
    {
        $id = $this->role('Counted', ['orders.view']);
        $this->staff(staff: ['roleId' => $id]);
        $this->staff(staff: ['roleId' => $id, 'status' => 'DEACTIVATED']);
        $items = $this->ok('GET', '/crm/roles')['items'];
        self::assertSame([$this->ownerRole, true, true, false], [$items[0]['id'], $items[0]['isSystem'], $items[0]['canAssign'], $items[0]['canEdit']]);
        self::assertSame(array_column(Permissions::ALL, 'key'), $items[0]['permissionKeys']);
        $role = array_column($items, null, 'id')[$id];
        self::assertSame([2, 1], [$role['staffCount'], $role['activeStaffCount']]);
        self::assertSame($role, $this->ok('GET', "/crm/roles/$id"));
        self::assertSame(['items' => Permissions::ALL], $this->ok('GET', '/crm/permissions'));
    }

    public function testNobodyChangesTheOwnerRole(): void
    {
        $version = $this->db->value('SELECT version FROM roles WHERE id = ?', [$this->ownerRole]);
        $delegate = $this->staff(array_column(Permissions::ALL, 'key'));
        foreach ([$this->manager, $delegate] as $staff) {
            foreach ([['name' => 'Boss'], ['permissionKeys' => ['staff.manage']]] as $change) {
                self::assertSame('Nobody can change the Owner role.', $this->refused('FORBIDDEN', 'PATCH', "/crm/roles/$this->ownerRole", ['version' => $version] + $change, $staff)['message']);
            }
            $this->refused('FORBIDDEN', 'DELETE', "/crm/roles/$this->ownerRole", staff: $staff);
        }
        self::assertSame($version, $this->db->value('SELECT version FROM roles WHERE id = ?', [$this->ownerRole]));
    }

    public function testADelegatedAdminStaysWithinTheirOwnPermissions(): void
    {
        $delegate = $this->staff(['staff.manage', 'orders.view']);
        $weaker = $this->role('Weaker', ['orders.view']);
        $stronger = $this->role('Stronger', ['orders.view', 'orders.cancel']);

        $may = array_map(
            fn (array $role) => [$role['canAssign'], $role['canEdit']],
            array_column($this->ok('GET', '/crm/roles', staff: $delegate)['items'], null, 'id'),
        );
        self::assertSame(
            [[true, true], [false, false], [true, false], [false, false]],
            [$may[$weaker], $may[$stronger], $may[$delegate['roleId']], $may[$this->ownerRole]],
        );

        $why = 'You can only give permissions you have yourself.';
        $keys = ['permissionKeys' => ['orders.view', 'orders.cancel']];
        foreach ([['POST', '/crm/roles', $keys + ['name' => "Mine $this->tag"]], ['PATCH', "/crm/roles/$weaker", $keys + ['version' => 1]]] as [$method, $path, $body]) {
            $error = $this->refused('FORBIDDEN', $method, $path, $body, $delegate);
            self::assertSame([$why, ['permissionKeys' => $why]], [$error['message'], $error['fields']]);
        }
        foreach ([$stronger, $delegate['roleId']] as $role) {
            $this->refused('FORBIDDEN', 'PATCH', "/crm/roles/$role", ['version' => 1, 'name' => "New $this->tag"], $delegate);
            $this->refused('FORBIDDEN', 'PATCH', "/crm/roles/$role", ['version' => 1, 'permissionKeys' => ['orders.view']], $delegate);
            $this->refused('FORBIDDEN', 'DELETE', "/crm/roles/$role", staff: $delegate);
        }

        $this->ok('PATCH', "/crm/roles/$weaker", ['version' => 1, 'permissionKeys' => ['staff.manage']], $delegate);
        $this->ok('DELETE', "/crm/roles/$weaker", staff: $delegate);
        $this->ok('POST', '/crm/roles', ['name' => "Mine $this->tag", 'permissionKeys' => ['orders.view']], $delegate);
    }

    #[DataProvider('wrongFields')]
    public function testRefusesWrongFields(array $body, array $fields): void
    {
        $id = $this->role('Fine', ['orders.view']);
        $fine = ['name' => "X $this->tag", 'permissionKeys' => ['orders.view']];
        self::assertSame($fields, $this->refused('VALIDATION_FAILED', 'POST', '/crm/roles', $body + $fine)['fields']);
        self::assertSame($fields, $this->refused('VALIDATION_FAILED', 'PATCH', "/crm/roles/$id", $body + ['version' => 1])['fields']);
    }

    public static function wrongFields(): array
    {
        return [
            'long texts' => [
                ['name' => str_repeat('n', 61), 'description' => str_repeat('d', 201)],
                ['name' => 'Use at most 60 characters.', 'description' => 'Use at most 200 characters.'],
            ],
            'no name' => [['name' => ' '], ['name' => 'Fill in this field.']],
            'no permission' => [['permissionKeys' => []], ['permissionKeys' => 'Choose at least one permission.']],
            'an unknown one' => [['permissionKeys' => ['orders.view', 'orders.delete']], ['permissionKeys.1' => 'Choose one from the list.']],
            'one twice' => [['permissionKeys' => ['orders.view', 'orders.view']], ['permissionKeys' => 'Choose each permission only once.']],
            'the system flag' => [['isSystem' => true], ['isSystem' => 'There is no such field.']],
        ];
    }

    public function testNamesAreUnique(): void
    {
        $this->role('Taken', ['orders.view']);
        $id = $this->role('Other', ['orders.view']);
        $taken = ['name' => 'Another role already has this name.'];
        foreach (["Taken $this->tag", "TAKEN $this->tag"] as $name) {
            self::assertSame($taken, $this->refused('CONFLICT', 'POST', '/crm/roles', ['name' => $name, 'permissionKeys' => ['orders.view']])['fields']);
            self::assertSame($taken, $this->refused('CONFLICT', 'PATCH', "/crm/roles/$id", ['version' => 1, 'name' => $name])['fields']);
        }
        $this->ok('PATCH', "/crm/roles/$id", ['version' => 1, 'name' => "OTHER $this->tag"]); // its own name in capitals
    }

    public function testAStaleVersionChangesNothing(): void
    {
        $id = $this->role('Stale', ['orders.view']);
        $this->ok('PATCH', "/crm/roles/$id", ['version' => 1, 'permissionKeys' => ['catalog.view']]);
        $error = $this->refused('VERSION_CONFLICT', 'PATCH', "/crm/roles/$id", ['version' => 1, 'permissionKeys' => ['orders.cancel']]);
        $role = $this->ok('GET', "/crm/roles/$id");
        self::assertSame([2, ['catalog.view'], $error['updatedAt']], [$role['version'], $role['permissionKeys'], $role['updatedAt']]);
    }

    public function testARoleSomebodyHasStays(): void
    {
        $id = $this->role('Used', ['orders.view']);
        $this->staff(staff: ['roleId' => $id, 'status' => 'DEACTIVATED']);
        self::assertSame('1 staff member still has this role. Give them another one first.', $this->refused('CONFLICT', 'DELETE', "/crm/roles/$id")['message']);
        $this->staff(staff: ['roleId' => $id]);
        self::assertSame('2 staff members still have this role. Give them another one first.', $this->refused('CONFLICT', 'DELETE', "/crm/roles/$id")['message']);
    }

    public function testAnEditWorksOnTheNextRequestWithoutANewLogin(): void
    {
        $id = $this->role('Live', ['catalog.view']);
        $clerk = $this->staff(staff: ['roleId' => $id]);
        $this->ok('GET', '/crm/categories', staff: $clerk);
        $this->ok('PATCH', "/crm/roles/$id", ['version' => 1, 'permissionKeys' => ['customers.view']]);
        $this->refused('FORBIDDEN', 'GET', '/crm/categories', staff: $clerk);
        $this->ok('GET', '/crm/customers', staff: $clerk);
    }

    public function testARepeatedRequestAddsNothing(): void
    {
        $key = ['idempotency-key' => Uuid::v7()];
        $body = ['name' => "Once $this->tag", 'permissionKeys' => ['orders.view']];
        self::assertSame($this->ok('POST', '/crm/roles', $body, headers: $key), $this->ok('POST', '/crm/roles', $body, headers: $key));
    }

    /** Through Apache: either the role is given and stays, or it is gone and nobody gets it. */
    public function testDeletingARoleWhileItIsGivenToSomebody(): void
    {
        $spare = $this->role('Spare', ['orders.view']);
        for ($round = 0; $round < 10; $round++) {
            $role = $this->role("Race $round", ['orders.view']);
            $person = $this->staff(staff: ['roleId' => $spare])['id'];
            $calls = [
                ['DELETE', "/crm/roles/$role", []],
                ['PATCH', "/crm/staff/$person", ['updatedAt' => $this->ok('GET', "/crm/staff/$person")['updatedAt'], 'roleId' => $role]],
                ['POST', '/crm/staff', ['name' => 'New Clerk', 'email' => "race-$round-$this->tag@example.com", 'roleId' => $role]],
            ];
            $order = $round % 2 === 0 ? [0, 1, 2] : [2, 1, 0];
            // only the codes: the answer for a new person holds their password
            $codes = [];
            foreach ($this->atOnce(array_map(fn (int $i) => $calls[$i], $order)) as $place => [$status, $answer]) {
                $codes[$order[$place]] = $answer['error']['code'] ?? $status;
            }
            ksort($codes);
            $holders = $this->db->value('SELECT COUNT(*) FROM staff WHERE roleId = ?', [$role]);
            if ($codes[0] === 200) {
                self::assertSame([200, 'VALIDATION_FAILED', 'VALIDATION_FAILED'], $codes);
                self::assertSame([0, $spare], [$holders, $this->db->value('SELECT roleId FROM staff WHERE id = ?', [$person])]);
            } else {
                self::assertSame('CONFLICT', $codes[0]);
                self::assertSame([200, 200, 2], [$codes[1], $codes[2], $holders]);
            }
            self::assertSame(0, $this->db->value('SELECT COUNT(*) FROM staff s LEFT JOIN roles r ON r.id = s.roleId WHERE r.id IS NULL'));
        }
    }

    /** @param list<string> $permissions */
    private function role(string $name, array $permissions, array $fields = []): string
    {
        return $this->ok('POST', '/crm/roles', $fields + ['name' => "$name $this->tag", 'permissionKeys' => $permissions])['id'];
    }
}
