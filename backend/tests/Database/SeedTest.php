<?php

declare(strict_types=1);

namespace Tests\Database;

use App\Auth\Passwords;
use App\Rbac\Permissions;
use App\Support\Clock;
use App\Support\Db;
use PHPUnit\Framework\TestCase;
use Tests\TestDatabase;

final class SeedTest extends TestCase
{
    private const TABLES = ['permissions', 'roles', 'role_permissions', 'staff', 'settings', 'document_sequences', 'categories', 'brands'];

    private Db $db;

    public static function setUpBeforeClass(): void
    {
        TestDatabase::app();
        TestDatabase::rebuild();
    }

    protected function setUp(): void
    {
        $this->db = TestDatabase::app();
    }

    public static function tearDownAfterClass(): void
    {
        TestDatabase::rebuild();
    }

    public function testFirstRun(): void
    {
        $roles = [];
        foreach ($this->db->all('SELECT id, name FROM roles') as $role) {
            $roles[$role['name']] = array_column($this->db->all(
                'SELECT permissionKey FROM role_permissions JOIN permissions ON `key` = permissionKey WHERE roleId = ? ORDER BY sortOrder',
                [$role['id']],
            ), 'permissionKey');
        }
        self::assertEquals(Permissions::defaultRoles(), $roles);
        self::assertSame(Permissions::ALL, $this->db->all('SELECT `key`, module, label, description FROM permissions ORDER BY sortOrder'));
        self::assertSame([Permissions::OWNER_ROLE], array_column($this->db->all('SELECT name FROM roles WHERE isSystem = 1'), 'name'));

        self::assertSame(
            ['company', 'delivery', 'invoice', 'notifications', 'orders', 'payments', 'pricing', 'retailers', 'website'],
            array_column($this->db->all('SELECT `key` FROM settings ORDER BY `key`'), 'key'),
        );
        self::assertSame(
            ['ENQUIRY' => 1, 'INVOICE:' . Clock::financialYear(Clock::now()) => 1, 'ORDER' => 1, 'PURCHASE' => 1],
            array_column($this->db->all('SELECT `key`, nextValue FROM document_sequences ORDER BY `key`'), 'nextValue', 'key'),
        );
        self::assertSame(
            ['cooling/air-coolers', 'fans-and-ventilation/air-circulators', 'fans-and-ventilation/exhaust-fans',
                'lighting/flood-lights', 'lighting/sensors', 'lighting/street-lights'],
            array_column($this->db->all("SELECT CONCAT(p.slug, '/', c.slug) AS path FROM categories c JOIN categories p ON p.id = c.parentId ORDER BY path"), 'path'),
        );
        self::assertSame(5, $this->db->value('SELECT COUNT(*) FROM categories WHERE parentId IS NULL'));
        self::assertSame(11, $this->db->value('SELECT COUNT(*) FROM brands'));

        $owner = $this->db->all('SELECT s.email, s.mustChangePassword, r.name AS role FROM staff s JOIN roles r ON r.id = s.roleId');
        self::assertSame([['email' => TestDatabase::config()->get('SEED_OWNER_EMAIL'), 'mustChangePassword' => 1, 'role' => 'Owner']], $owner);
    }

    public function testAnotherRunChangesNothing(): void
    {
        $before = $this->rows();
        $output = TestDatabase::script('seed.php');

        self::assertSame($before, $this->rows());
        self::assertStringNotContainsString('assword', $output);
    }

    public function testTheFirstOwnersPasswordIsTheOneItPrints(): void
    {
        $this->db->run('DELETE FROM staff');
        self::assertSame(1, preg_match('/^Temporary password .*: (\S+)$/m', TestDatabase::script('seed.php'), $match));
        self::assertTrue(Passwords::verify($match[1], $this->db->value('SELECT passwordHash FROM staff')));
    }

    public function testWhatStaffChangedStaysAndWhatTheCodeOwnsIsRefreshed(): void
    {
        $changes = [
            "DELETE FROM role_permissions WHERE permissionKey = 'orders.cancel' AND roleId = (SELECT id FROM roles WHERE name = 'Manager')",
            "DELETE FROM roles WHERE name = 'Accounts'",
            "UPDATE roles SET name = 'Shop floor' WHERE name = 'Store / Inventory'",
            "UPDATE settings SET value = '{\"prefix\": \"XY\"}' WHERE `key` = 'invoice'",
            "UPDATE brands SET name = 'Finolex Cables', slug = 'finolex-cables' WHERE slug = 'finolex'",
            "DELETE FROM categories WHERE slug = 'sensors'",
            "UPDATE staff SET name = 'New Name', email = 'new@example.com', passwordHash = 'changed', mustChangePassword = 0",
            "UPDATE document_sequences SET nextValue = 57 WHERE `key` LIKE 'INVOICE:%'",
        ];
        foreach ($changes as $change) {
            self::assertGreaterThan(0, $this->db->run($change)->rowCount(), $change);
        }
        $expected = $this->rows();

        // these two belong to the code
        $this->db->run("UPDATE permissions SET label = 'Old text' WHERE `key` = 'orders.view'");
        $this->db->run("DELETE FROM role_permissions WHERE permissionKey = 'orders.view' AND roleId = (SELECT id FROM roles WHERE isSystem = 1)");
        // and these are missing
        $this->db->run("DELETE FROM settings WHERE `key` = 'delivery'");
        $this->db->run("DELETE FROM document_sequences WHERE `key` = 'PURCHASE'");
        TestDatabase::script('seed.php');

        self::assertSame($expected, $this->rows());
    }

    /** Every row of the starting data, without the times. */
    private function rows(): array
    {
        $rows = [];
        foreach (self::TABLES as $table) {
            foreach ($this->db->all("SELECT * FROM $table") as $row) {
                unset($row['createdAt'], $row['updatedAt']);
                $rows[] = "$table " . json_encode($row, JSON_THROW_ON_ERROR);
            }
        }
        sort($rows);

        return $rows;
    }
}
