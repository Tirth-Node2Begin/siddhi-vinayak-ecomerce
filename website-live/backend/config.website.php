<?php

declare(strict_types=1);

// The settings of crm-live/ and website-live/: they come from .env, one folder up.
// scripts/build-live.mjs puts this file into both folders. On a PC, scripts/local.mjs writes another one.
$env = dirname(__DIR__) . '/.env';
if (!is_file($env)) {
    throw new RuntimeException('config.php: .env is missing.');
}
$values = [];
foreach (file($env, FILE_IGNORE_NEW_LINES) as $line) {
    // NAME="value", NAME='value' or NAME=value # comment: the same rules as Node.js, which reads the website's .env too
    if (preg_match('/^\s*([A-Z_]+)\s*=\s*(?:"([^"]*)"|\'([^\']*)\'|([^#]*))/', $line, $part, PREG_UNMATCHED_AS_NULL)) {
        $values[$part[1]] = $part[2] ?? $part[3] ?? trim($part[4]);
    }
}

return array_filter($values, fn (string $value): bool => $value !== '') + [
    'STORAGE_DIR' => __DIR__ . '/storage',
    'MEDIA_DIR' => dirname(__DIR__) . '/media',
];
