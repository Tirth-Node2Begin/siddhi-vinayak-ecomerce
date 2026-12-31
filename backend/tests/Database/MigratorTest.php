<?php

declare(strict_types=1);

namespace Tests\Database;

use App\Config;
use App\Support\Db;
use Migrator;
use PHPUnit\Framework\TestCase;
use Tests\TestDatabase;

require_once dirname(__DIR__, 2) . '/database/Migrator.php';

/** Uses files and tables named zz_… of its own and removes them afterwards. */
final class MigratorTest extends TestCase
{
    private Db $db;
    private string $folder;

    protected function setUp(): void
    {
        $this->db = TestDatabase::owner();
        $this->folder = sys_get_temp_dir() . '/sv-migrations-' . bin2hex(random_bytes(6));
        mkdir($this->folder);
    }

    protected function tearDown(): void
    {
        array_map(unlink(...), glob("$this->folder/*") ?: []);
        rmdir($this->folder);
        $this->db->run('DROP TABLE IF EXISTS zz_one, zz_two');
        $this->db->run("DELETE FROM schema_migrations WHERE name LIKE 'zz\\_%'");
    }

    public function testTheRealFilesAreNoted(): void
    {
        self::assertSame(
            array_map(basename(...), glob(dirname(__DIR__, 2) . '/database/migrations/*.sql') ?: []),
            array_column($this->db->all('SELECT name FROM schema_migrations ORDER BY name'), 'name'),
        );
    }

    public function testDatabaseMdShowsTheSameSql(): void
    {
        preg_match_all('/```sql\n(.*?)```/s', str_replace("\r\n", "\n", (string) file_get_contents(dirname(__DIR__, 3) . '/docs/database.md')), $blocks);
        foreach (glob(dirname(__DIR__, 2) . '/database/migrations/*.sql') ?: [] as $i => $file) {
            $sql = str_replace("\r\n", "\n", (string) file_get_contents($file));
            self::assertSame(trim($sql), trim($blocks[1][$i] ?? ''), basename($file));
        }
    }

    public function testTheConnectionIsStrict(): void
    {
        $db = TestDatabase::app();
        self::assertStringContainsString('STRICT_TRANS_TABLES', $db->value('SELECT @@sql_mode'));
        self::assertSame('+00:00', $db->value('SELECT @@time_zone'));
        $name = str_contains($db->value('SELECT VERSION()'), 'MariaDB') ? 'tx_isolation' : 'transaction_isolation';
        self::assertSame('READ-COMMITTED', $db->value("SELECT @@$name"));
    }

    public function testTwoRunsAtOnce(): void
    {
        $other = TestDatabase::owner();
        self::assertSame(1, $other->value("SELECT GET_LOCK('sv_test_migrate', 0)"));
        self::assertStringContainsString('Another migrate.php is running', $this->failure());
    }

    public function testRunsNewFilesOnceAndInOrder(): void
    {
        $this->file('zz_2.sql', "-- a comment; with a semicolon;\nALTER TABLE zz_one ADD b INT;\nINSERT INTO zz_one VALUES (1, 2);\n");
        $this->file('zz_1.sql', "CREATE TABLE zz_one (\n  a INT -- one\n);\n");

        self::assertSame(['zz_1.sql', 'zz_2.sql'], $this->migrate());
        self::assertSame([], $this->migrate());
        self::assertSame([['a' => 1, 'b' => 2]], $this->db->all('SELECT * FROM zz_one'));
        $this->file('zz_3.sql', 'CREATE TABLE zz_two (a INT)');
        self::assertSame(['zz_3.sql'], $this->migrate());
    }

    public function testAFileThatStopsHalfwayBlocksEverythingUntilItIsSortedOut(): void
    {
        $this->file('zz_1.sql', "SET @x = 1;\nCREATE TABLE zz_one (a INT);\nCREATE TABEL zz_two (a INT);\nCREATE TABLE zz_two (a INT);\n");
        $this->file('zz_2.sql', "ALTER TABLE zz_one ADD b INT;\n");

        $message = $this->failure();
        self::assertStringContainsString('zz_1.sql stopped at statement 3 of 4', $message);
        self::assertStringContainsString('CREATE TABEL zz_two (a INT)', $message);
        self::assertStringContainsString("UPDATE schema_migrations SET name = 'zz_1.sql' WHERE name = 'zz_1.sql (half done)'", $message);

        // running it again doesn't try anything
        self::assertStringContainsString('zz_1.sql stopped halfway in an earlier run, so nothing was run now', $this->failure());
        self::assertSame(['zz_1.sql (half done)'], $this->noted());

        // the advice works: mark it as done, and the next file goes on from there
        $this->db->run("UPDATE schema_migrations SET name = 'zz_1.sql' WHERE name = 'zz_1.sql (half done)'");
        self::assertSame(['zz_2.sql'], $this->migrate());
        self::assertSame(['zz_1.sql', 'zz_2.sql'], $this->noted());
    }

    public function testAFileThatFailsBeforeChangingAnythingCanSimplyBeFixed(): void
    {
        $this->file('zz_1.sql', "CREATE TABEL zz_one (a INT);\nCREATE TABLE zz_two (a INT);\n");
        self::assertStringContainsString('Nothing in this file was saved', $this->failure());
        self::assertSame([], $this->noted());

        $this->file('zz_1.sql', "CREATE TABLE zz_one (a INT);\nCREATE TABLE zz_two (a INT);\n");
        self::assertSame(['zz_1.sql'], $this->migrate());
    }

    public function testRefusesTablesThatNobodyNoted(): void
    {
        try {
            $this->db->transaction(function (Db $db): void {
                $db->run('DELETE FROM schema_migrations');
                self::assertStringContainsString("schema_migrations doesn't say which files made them", $this->failure());
                throw new \DomainException('take it back');
            });
        } catch (\DomainException) {
        }
        $this->testTheRealFilesAreNoted();
    }

    public function testFreshWorksOnlyOnAPc(): void
    {
        foreach (['staging', 'production'] as $env) {
            $config = new Config(['APP_ENV' => $env, 'APP_ORIGIN' => 'https://store.example', 'DB_NAME' => 'sv_test'] + require dirname(__DIR__, 2) . '/config.php');
            try {
                (new Migrator($this->db, $config))->dropEverything();
                self::fail("It deleted everything with APP_ENV $env.");
            } catch (\RuntimeException $error) {
                self::assertStringContainsString('only works where APP_ENV is local', $error->getMessage());
            }
        }
        $this->testTheRealFilesAreNoted();
    }

    private function file(string $name, string $sql): void
    {
        file_put_contents("$this->folder/$name", $sql);
    }

    /** @return list<string> the files that ran */
    private function migrate(): array
    {
        return iterator_to_array((new Migrator($this->db, TestDatabase::config()))->run($this->folder), false);
    }

    private function failure(): string
    {
        try {
            $this->migrate();
        } catch (\RuntimeException $error) {
            return $error->getMessage();
        }
        self::fail('It should have stopped.');
    }

    /** @return list<string> */
    private function noted(): array
    {
        return array_column($this->db->all("SELECT name FROM schema_migrations WHERE name LIKE 'zz\\_%' ORDER BY name"), 'name');
    }
}
