<?php

declare(strict_types=1);

// Adds the confirmed rows of instagram/leads.csv as draft products (docs/instagram-catalogue.md). Safe to run again: a
// row that was imported before is left alone. It reads only that file, never Instagram.
//
//   php backend/database/import-instagram.php --staff=<email>            who confirmed the facts; needs catalog.edit
//   php backend/database/import-instagram.php --staff=<email> --check    the same report, and changes nothing

use App\Support\Db;

$config = require __DIR__ . '/cli.php';
require __DIR__ . '/InstagramImport.php';

$options = array_slice($argv, 1);
$staff = preg_grep('/^--staff=./', $options) ?: [];
// a misspelled --check must not become a real run
if (count($staff) !== 1 || array_diff($options, $staff, ['--check']) !== []) {
    throw new RuntimeException('Usage: php backend/database/import-instagram.php --staff=<email> [--check]');
}
$check = in_array('--check', $options, true);

$db = Db::connect($config); // as sv_app, like the CRM
$actor = InstagramImport::actor($db, substr(current($staff), strlen('--staff=')));
if ($check) {
    echo "This is only a check. Nothing is changed.\n\n";
}

$count = ['imported' => 0, 'skipped' => 0, 'waiting' => 0, 'invalid' => 0, 'failed' => 0];
foreach ((new InstagramImport($db))->run(__DIR__ . '/instagram/leads.csv', $actor, $check) as $row) {
    echo "{$row['key']}: {$row['state']}: {$row['text']}\n";
    $count[$row['state']]++;
}
echo "\nTotal: " . implode(', ', array_map(fn (string $state, int $rows) => "$rows $state", array_keys($count), $count)) . ".\n";
exit($count['invalid'] + $count['failed'] > 0 ? 1 : 0);
