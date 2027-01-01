<?php

declare(strict_types=1);

namespace App\Support;

use App\Config;
use PDO;
use PDOException;
use PDOStatement;

/** The database connection with the settings of database.md §8. Every value goes through a prepared statement. */
final class Db
{
    private const DUPLICATE_KEY = 1062;
    private const LOCK_TIMEOUT = 1205;
    private const DEADLOCK = 1213;
    private const TRIES = 3;

    private function __construct(private readonly PDO $pdo)
    {
    }

    /** Connects as the app's own user. Migrations and seeds pass the owner's name and password. */
    public static function connect(Config $config, ?string $user = null, #[\SensitiveParameter] ?string $password = null): self
    {
        $dsn = sprintf(
            'mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4',
            $config->get('DB_HOST'),
            (int) $config->get('DB_PORT', '3306'),
            $config->get('DB_NAME'),
        );
        $pdo = new PDO($dsn, $user ?? $config->get('DB_USER'), $password ?? $config->get('DB_PASSWORD'), [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
        $pdo->exec(
            "SET time_zone = '+00:00',
                 sql_mode = 'STRICT_TRANS_TABLES,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION',
                 innodb_lock_wait_timeout = 5"
        );
        $pdo->exec('SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED');

        return new self($pdo);
    }

    /**
     * Runs one statement. A date is sent in UTC, true and false as 1 and 0.
     *
     * @param array<int|string, mixed> $params
     */
    public function run(string $sql, array $params = []): PDOStatement
    {
        $statement = $this->pdo->prepare($sql);
        foreach ($params as $name => $value) {
            if ($value instanceof \DateTimeInterface) {
                $value = Clock::forDb($value);
            } elseif (is_bool($value)) {
                $value = (int) $value;
            }
            $type = match (true) {
                $value === null => PDO::PARAM_NULL,
                is_int($value) => PDO::PARAM_INT,
                default => PDO::PARAM_STR,
            };
            $statement->bindValue(is_int($name) ? $name + 1 : $name, $value, $type);
        }
        $statement->execute();

        return $statement;
    }

    /**
     * @param array<int|string, mixed> $params
     * @return list<array<string, mixed>>
     */
    public function all(string $sql, array $params = []): array
    {
        return $this->run($sql, $params)->fetchAll();
    }

    /**
     * @param array<int|string, mixed> $params
     * @return array<string, mixed>|null
     */
    public function one(string $sql, array $params = []): ?array
    {
        return $this->run($sql, $params)->fetch() ?: null;
    }

    /**
     * The first column of the first row, or null.
     *
     * @param array<int|string, mixed> $params
     */
    public function value(string $sql, array $params = []): mixed
    {
        $row = $this->run($sql, $params)->fetch(PDO::FETCH_NUM);

        return $row === false ? null : $row[0];
    }

    /**
     * Adds one row. Table and column names come from our code, never from a request.
     *
     * @param array<string, mixed> $row column => value
     */
    public function insert(string $table, array $row): void
    {
        $columns = implode(', ', array_map(fn (string $column) => "`$column`", array_keys($row)));
        $marks = implode(', ', array_fill(0, count($row), '?'));
        $this->run("INSERT INTO `$table` ($columns) VALUES ($marks)", array_values($row));
    }

    /**
     * Runs the work in one transaction: all of it is saved, or nothing. A deadlock or lock timeout runs the whole
     * work again, so it must not send emails or call other servers. Inside an open transaction it joins that one.
     *
     * @template T
     * @param callable(self): T $work
     * @return T
     */
    public function transaction(callable $work): mixed
    {
        if ($this->pdo->inTransaction()) {
            return $work($this);
        }
        for ($try = 1; ; $try++) {
            $this->pdo->beginTransaction();
            try {
                $result = $work($this);
                $this->pdo->commit();

                return $result;
            } catch (\Throwable $error) {
                if ($this->pdo->inTransaction()) {
                    $this->pdo->rollBack();
                }
                $busy = self::isLockTimeout($error) || self::errorNumber($error) === self::DEADLOCK;
                if (!$busy || $try === self::TRIES) {
                    throw $error;
                }
                usleep(random_int(20_000, 80_000));
            }
        }
    }

    public function inTransaction(): bool
    {
        return $this->pdo->inTransaction();
    }

    public static function isDuplicateKey(\Throwable $error): bool
    {
        return self::errorNumber($error) === self::DUPLICATE_KEY;
    }

    public static function isLockTimeout(\Throwable $error): bool
    {
        return self::errorNumber($error) === self::LOCK_TIMEOUT;
    }

    /** MySQL's own error number, or 0. */
    private static function errorNumber(\Throwable $error): int
    {
        return $error instanceof PDOException ? (int) ($error->errorInfo[1] ?? 0) : 0;
    }
}
