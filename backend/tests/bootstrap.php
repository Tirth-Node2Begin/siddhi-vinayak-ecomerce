<?php

declare(strict_types=1);

// Tests only ever use the second database, sv_test
putenv('SV_DB_NAME=sv_test');
$_SERVER['SV_DB_NAME'] = 'sv_test';

require dirname(__DIR__) . '/src/bootstrap.php';
restore_error_handler(); // PHPUnit has its own
