<?php

declare(strict_types=1);

// The website API: its own endpoints, settings and database user. Included by public-website/api/index.php.
// Everything else is shared with the staff API.

$configFile = 'config.website.php';
$routesFile = 'website-routes.php';

require __DIR__ . '/api.php';
