<?php

declare(strict_types=1);

// A year of demo data for this PC, staging and the browser tests (database.md §10). Run it after seed.php. It refuses
// where APP_ENV is production, and running it again changes nothing.
//
//   php backend/database/seed-demo.php

use App\Support\Db;

$config = require __DIR__ . '/cli.php';
require __DIR__ . '/demo/DemoData.php';

$added = Db::connect($config)->transaction(fn (Db $db): ?array => (new DemoData($db, $config))->fill());

echo $added === null
    ? "The demo data is already there. Nothing was changed.\n"
    : "Added {$added['products']} products, {$added['purchases']} purchases, {$added['users']} buyers and {$added['orders']} orders.\n";

$password = DemoData::PASSWORD;
echo <<<TEXT

    Everybody's password: $password
    CRM
      demo.owner@example.com
      demo.manager@example.com
      demo.sales@example.com
      demo.store@example.com
      demo.accounts@example.com
    Store
      asha.sample@example.com   customer
      jignesh.demo@example.com  retailer
      ravi.demo@example.com     retailer, waiting for approval

    TEXT;
