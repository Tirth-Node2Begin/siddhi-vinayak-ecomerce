<?php

declare(strict_types=1);

namespace Tests;

use App\Config;
use App\Support\Db;

/**
 * The database of the tests, sv_test. The first use in a PHPUnit run makes it new: all tables and the starting data.
 * A test that spoils more than its own rows calls rebuild() when it is done.
 */
final class TestDatabase
{
    private static ?Db $app = null;

    /** As sv_app, the way the site connects */
    public static function app(): Db
    {
        if (self::$app === null) {
            $app = Db::connect(self::config());
            // two PHPUnit runs at once would drop each other's tables, so the second one waits here
            if ($app->value("SELECT GET_LOCK('sv_test', 120)") !== 1) {
                throw new \RuntimeException('Another PHPUnit run is still using sv_test.');
            }
            self::rebuild();
            self::$app = $app;
        }

        return self::$app;
    }

    /** As sv_owner, who may change tables */
    public static function owner(): Db
    {
        self::app();

        return Db::connect(self::config(), 'sv_owner', (string) getenv('DB_OWNER_PASSWORD'));
    }

    public static function config(): Config
    {
        $config = Config::fromFile(dirname(__DIR__) . '/config.php');
        if ($config->get('DB_NAME') !== 'sv_test') {
            throw new \RuntimeException('Tests delete everything, so they only run on sv_test, where APP_ENV is local.');
        }

        return $config;
    }

    public static function rebuild(): void
    {
        self::script('migrate.php', '--fresh');
        self::script('seed.php');
    }

    /** Runs a script of backend/database/ as from the command line and returns what it printed. */
    public static function script(string $name, string ...$options): string
    {
        $command = [
            PHP_BINARY, '-c', (string) php_ini_loaded_file(), '-d', 'display_errors=stderr',
            dirname(__DIR__) . "/database/$name", ...$options,
        ];
        $process = proc_open($command, [1 => ['pipe', 'w'], 2 => ['redirect', 1]], $pipes);
        $output = (string) stream_get_contents($pipes[1]);
        if (proc_close($process) !== 0) {
            throw new \RuntimeException("$name failed:\n$output");
        }

        return $output;
    }
}
