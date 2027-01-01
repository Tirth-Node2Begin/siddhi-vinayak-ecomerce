<?php

declare(strict_types=1);

use App\App;
use App\Http\Request;
use App\Validators\EnquiryCreateValidator;

// Every endpoint of the website API (backend.md §8.4). What the keys mean: Http/Router.php
// It runs as sv_store, a database user with few rights: a new endpoint may need a right in scripts/local.mjs.
return fn (App $app): array => [
    'GET /health' => [
        'access' => 'public',
        'handler' => fn () => $app->health('siddhi-vinayak-website'),
    ],
    'GET /store/catalogue' => [
        'access' => 'public',
        'handler' => fn () => $app->storeCatalogue()->read(),
    ],
    'POST /store/enquiries' => [
        'access' => 'public',
        'body' => EnquiryCreateValidator::class,
        'idempotent' => true,
        'handler' => fn (Request $r) => $app->enquiries()->receive($r->ctx, $r->body),
    ],
];
