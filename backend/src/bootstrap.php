<?php

declare(strict_types=1);

// Loaded first by the API, page.php, cron and the database scripts. Returns the settings.

require dirname(__DIR__) . '/vendor/autoload.php';

date_default_timezone_set('UTC');
mb_internal_encoding('UTF-8');

// every warning becomes an exception, so nothing goes on with a half-right value
set_error_handler(function (int $level, string $message, string $file, int $line): bool {
    // a notice that something ends in a later PHP is only logged, or an update of PHP on the server could stop the site
    if (!(error_reporting() & $level) || $level === E_DEPRECATED || $level === E_USER_DEPRECATED) {
        return false;
    }
    throw new ErrorException($message, 0, $level, $file, $line);
});

return App\Config::fromFile(dirname(__DIR__) . '/config.php');
