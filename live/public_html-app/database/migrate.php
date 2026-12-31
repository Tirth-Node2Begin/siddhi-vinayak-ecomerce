<?php

declare(strict_types=1);

// Brings the tables up to date: runs the files of migrations/ that haven't run yet, as sv_owner (database.md §13).
//
//   php backend/database/migrate.php           take a backup first, except on a PC
//   php backend/database/migrate.php --fresh   deletes all tables first; only where APP_ENV is local

$config = require __DIR__ . '/cli.php';
require __DIR__ . '/Migrator.php';

$options = array_slice($argv, 1);
if (array_diff($options, ['--fresh']) !== []) {
    throw new RuntimeException('Usage: php backend/database/migrate.php [--fresh]');
}

$migrator = new Migrator(connectAsOwner($config), $config);
if ($options !== []) {
    $migrator->dropEverything();
    echo "Deleted all tables.\n";
}
foreach ($migrator->run(__DIR__ . '/migrations') as $name) {
    echo "Ran $name\n";
}
echo "The tables of {$config->get('DB_NAME')} are up to date.\n";
