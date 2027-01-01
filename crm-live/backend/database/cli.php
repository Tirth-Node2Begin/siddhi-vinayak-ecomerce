<?php

declare(strict_types=1);

// Shared by the scripts in this folder: command line only, plain error messages, the settings and the sv_owner login.

use App\Config;
use App\Support\Db;

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

// the server doesn't show PHP errors (display_errors is off), so say here what went wrong
set_exception_handler(function (Throwable $error): never {
    fwrite(STDERR, $error->getMessage() . PHP_EOL . "  ({$error->getFile()}, line {$error->getLine()})" . PHP_EOL);
    exit(1);
});

/** Only migrations and starting data use this login. Its password is never stored on the server (backend.md §14). */
function connectAsOwner(Config $config): Db
{
    // cPanel puts the same account name in front of both users
    $user = str_replace('sv_app', 'sv_owner', $config->get('DB_USER'));

    return Db::connect($config, $user, getenv('DB_OWNER_PASSWORD') ?: askPassword($user));
}

function askPassword(string $user): string
{
    // stty hides what is typed. Windows has no stty: scripts/local.mjs passes the password there.
    if (!stream_isatty(STDIN) || PHP_OS_FAMILY === 'Windows' || !function_exists('shell_exec') || shell_exec('stty -g') === null) {
        throw new RuntimeException("Can't ask for the password of $user here. Set the environment variable DB_OWNER_PASSWORD.");
    }
    fwrite(STDERR, "Password of $user (not shown): ");
    shell_exec('stty -echo');
    try {
        $password = rtrim((string) fgets(STDIN), "\r\n");
    } finally {
        shell_exec('stty echo');
        fwrite(STDERR, PHP_EOL);
    }

    return $password;
}

return require dirname(__DIR__) . '/src/bootstrap.php';
