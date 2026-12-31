<?php

declare(strict_types=1);

use App\Config;
use App\Support\Db;

/**
 * Runs the numbered .sql files and notes each one in schema_migrations (database.md §13).
 *
 * MySQL saves every table change at once and can't take it back. A file that stops in the middle therefore stays half
 * done, and running it again could do its first part twice. While a file runs, its name is noted with "(half done)"
 * behind it; as long as that note is there, nothing else runs.
 */
final class Migrator
{
    private const HALF_DONE = ' (half done)';

    public function __construct(private readonly Db $db, private readonly Config $config)
    {
    }

    public function dropEverything(): void
    {
        if (!$this->config->isLocal()) {
            throw new RuntimeException('--fresh deletes all data, so it only works where APP_ENV is local.');
        }
        $tables = $this->tables();
        if ($tables !== []) {
            $this->db->run('SET FOREIGN_KEY_CHECKS = 0');
            $this->db->run('DROP TABLE ' . implode(', ', array_map(fn (string $table) => "`$table`", $tables)));
            $this->db->run('SET FOREIGN_KEY_CHECKS = 1');
        }
    }

    /** @return Generator<string> the name of each file, once it is done */
    public function run(string $folder): Generator
    {
        // a second run at the same time would take the first one for a file that stopped halfway
        if ($this->db->value("SELECT GET_LOCK(CONCAT(DATABASE(), '_migrate'), 0)") !== 1) {
            throw new RuntimeException('Another migrate.php is running on this database. Wait until it has finished.');
        }
        $done = $this->canNote() ? array_column($this->db->all('SELECT name FROM schema_migrations'), 'name') : [];
        foreach ($done as $name) {
            if (str_ends_with($name, self::HALF_DONE)) {
                $name = substr($name, 0, -strlen(self::HALF_DONE));
                throw new RuntimeException("$name stopped halfway in an earlier run, so nothing was run now.\n" . self::advice($name));
            }
        }
        if ($done === [] && $this->tables() !== []) {
            throw new RuntimeException(
                "This database has tables, but schema_migrations doesn't say which files made them. Nothing was run.\n"
                . "- If the very first run stopped halfway, there is no data yet: delete all tables and run this again"
                . " (on a PC: migrate.php --fresh).\n"
                . '- If you imported the files in phpMyAdmin, add their names to schema_migrations first.'
            );
        }

        $notNoted = []; // the table for the names is itself made by a file, 002_rules.sql
        foreach (glob("$folder/*.sql") ?: [] as $file) {
            $name = basename($file);
            if (in_array($name, $done, true)) {
                continue;
            }
            $this->runFile($name, (string) file_get_contents($file));
            $notNoted[] = $name;
            if ($this->canNote()) {
                foreach ($notNoted as $finished) {
                    $this->db->insert('schema_migrations', ['name' => $finished]);
                }
                $notNoted = [];
            }
            yield $name;
        }
    }

    private function runFile(string $name, string $sql): void
    {
        $note = $this->canNote() ? $name . self::HALF_DONE : null;
        if ($note !== null) {
            $this->db->insert('schema_migrations', ['name' => $note]);
        }
        $statements = self::statements($sql);
        $changed = false;
        foreach ($statements as $i => $statement) {
            try {
                $this->db->run($statement);
            } catch (PDOException $error) {
                if (!$changed && $note !== null) {
                    $this->db->run('DELETE FROM schema_migrations WHERE name = ?', [$note]);
                }
                if (($error->errorInfo[1] ?? 0) === 1419) {
                    throw new RuntimeException(
                        "This server doesn't let you make triggers, so $name was not run.\n"
                        . "- Best: ask the host to set log_bin_trust_function_creators = 1, then run this again.\n"
                        . "- If they can't, only the PHP code protects these tables. Mark the file as done:\n"
                        . "  INSERT INTO schema_migrations (name) VALUES ('$name');",
                        previous: $error,
                    );
                }
                throw new RuntimeException(
                    sprintf("%s stopped at statement %d of %d:\n\n%s\n\n%s\n\n", $name, $i + 1, count($statements), $statement, $error->getMessage())
                    . ($changed ? "The statements before it are saved; MySQL can't undo them.\n" . self::advice($name) : 'Nothing in this file was saved. Fix it and run this again.'),
                    previous: $error,
                );
            }
            $changed = $changed || !preg_match('/^SET\s/i', $statement); // SET only changes this connection
        }
        if ($note !== null) {
            $this->db->run('DELETE FROM schema_migrations WHERE name = ?', [$note]);
        }
    }

    private static function advice(string $name): string
    {
        return "- Best: restore the backup, fix the file and run this again (on a PC: migrate.php --fresh).\n"
            . "- Or finish the change with a new numbered file, after marking this one as done:\n"
            . '  UPDATE schema_migrations SET name = \'' . $name . '\' WHERE name = \'' . $name . self::HALF_DONE . '\';';
    }

    /**
     * shortcut: a statement ends with ; at the end of a line, so a trigger body with BEGIN … END can't be used, nor a
     * comment behind code that ends with ; (lines that are only a comment may). Read DELIMITER lines here when a
     * trigger needs them.
     *
     * @return list<string>
     */
    private static function statements(string $sql): array
    {
        $withoutComments = (string) preg_replace('/^\s*--.*$/m', '', $sql);
        $parts = array_map(trim(...), preg_split('/;\s*$/m', $withoutComments) ?: []);

        return array_values(array_filter($parts, fn (string $part) => $part !== ''));
    }

    private function canNote(): bool
    {
        return in_array('schema_migrations', $this->tables(), true);
    }

    /** @return list<string> */
    private function tables(): array
    {
        return array_column($this->db->all(
            "SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'",
        ), 'name');
    }
}
