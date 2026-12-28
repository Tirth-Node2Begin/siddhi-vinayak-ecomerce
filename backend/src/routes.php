<?php

declare(strict_types=1);

use App\App;
use App\Auth\Cookies;
use App\Auth\StaffSessions;
use App\Http\Request;
use App\Http\Response;
use App\Services\StaffAuthService;
use App\Validators\FileQueryValidator;
use App\Validators\ProductCreateValidator;
use App\Validators\ProductImagesValidator;
use App\Validators\ProductListQueryValidator;
use App\Validators\ProductSpecsValidator;
use App\Validators\ProductUpdateValidator;
use App\Validators\ProductVersionValidator;
use App\Validators\StaffLoginValidator;
use App\Validators\StaffUploadValidator;
use App\Validators\VariantCreateValidator;
use App\Validators\VariantPricesValidator;
use App\Validators\VariantUpdateValidator;

// Every endpoint of the API (backend.md §8). What the keys mean: Http/Router.php
return fn (App $app): array => [
    'GET /health' => [
        'access' => 'public',
        'handler' => function () use ($app) {
            try {
                $app->db()->value('SELECT 1');
            } catch (PDOException $error) {
                $app->log->error($error, 'health');

                return Response::json(['app' => 'siddhi-vinayak', 'status' => 'error', 'db' => 'error'], 503);
            }
            // the release writes version.txt
            $version = dirname(__DIR__) . '/version.txt';

            // start.bat recognises its own website by "app"
            return ['app' => 'siddhi-vinayak', 'status' => 'ok', 'db' => 'ok', 'version' => is_file($version) ? trim((string) file_get_contents($version)) : 'dev'];
        },
    ],

    // ---- CRM: login ----

    'POST /crm/auth/login' => [
        'access' => 'public',
        'body' => StaffLoginValidator::class,
        'handler' => function (Request $r) use ($app) {
            [$token, $actor] = $app->staffAuth()->login($r->body['email'], $r->body['password'], $r->ctx);
            // whoever was logged in on this browser before isn't any more
            $before = $app->staffSessions()->find($app->cookies->read($r, Cookies::STAFF));
            if ($before !== null) {
                $app->staffSessions()->end($before->sessionId);
            }

            return Response::json(StaffAuthService::me($actor))
                ->withCookie($app->cookies->set(Cookies::STAFF, $token, StaffSessions::MAX_SECONDS));
        },
    ],
    'POST /crm/auth/logout' => [
        'access' => 'staff-session',
        'handler' => function (Request $r) use ($app) {
            $app->staffSessions()->end($r->actor->sessionId);

            return Response::json(new stdClass())->withCookie($app->cookies->clear(Cookies::STAFF));
        },
    ],
    'GET /crm/auth/me' => [
        'access' => 'staff-session',
        'handler' => fn (Request $r) => StaffAuthService::me($r->actor),
    ],

    // ---- CRM: catalogue ----

    'GET /crm/products' => [
        'access' => ['staff' => 'catalog.view'],
        'query' => ProductListQueryValidator::class,
        'handler' => fn (Request $r) => $app->productQueries()->list($r->actor, $r->query),
    ],
    'POST /crm/products' => [
        'access' => ['staff' => 'catalog.edit'],
        'body' => ProductCreateValidator::class,
        'idempotent' => true,
        'handler' => fn (Request $r) => $app->products()->create($r->actor, $r->ctx, $r->body),
    ],
    'GET /crm/products/{id}' => [
        'access' => ['staff' => 'catalog.view'],
        'params' => ['id' => 'uuid'],
        'handler' => fn (Request $r) => $app->productQueries()->detail($r->actor, $r->params['id']),
    ],
    'PATCH /crm/products/{id}' => [
        'access' => ['staff' => 'catalog.edit'],
        'params' => ['id' => 'uuid'],
        'body' => ProductUpdateValidator::class,
        'handler' => fn (Request $r) => $app->products()->update($r->actor, $r->ctx, $r->params['id'], $r->body),
    ],
    'PUT /crm/products/{id}/images' => [
        'access' => ['staff' => 'catalog.edit'],
        'params' => ['id' => 'uuid'],
        'body' => ProductImagesValidator::class,
        'handler' => fn (Request $r) => $app->products()->saveImages($r->actor, $r->ctx, $r->params['id'], $r->body),
    ],
    'PUT /crm/products/{id}/specs' => [
        'access' => ['staff' => 'catalog.edit'],
        'params' => ['id' => 'uuid'],
        'body' => ProductSpecsValidator::class,
        'handler' => fn (Request $r) => $app->products()->saveSpecs($r->actor, $r->ctx, $r->params['id'], $r->body),
    ],
    'POST /crm/products/{id}/publish' => [
        'access' => ['staff' => 'catalog.edit'],
        'params' => ['id' => 'uuid'],
        'body' => ProductVersionValidator::class,
        'handler' => fn (Request $r) => $app->products()->setState($r->actor, $r->ctx, $r->params['id'], 'publish', $r->body['version']),
    ],
    'POST /crm/products/{id}/unpublish' => [
        'access' => ['staff' => 'catalog.edit'],
        'params' => ['id' => 'uuid'],
        'body' => ProductVersionValidator::class,
        'handler' => fn (Request $r) => $app->products()->setState($r->actor, $r->ctx, $r->params['id'], 'unpublish', $r->body['version']),
    ],
    'POST /crm/products/{id}/archive' => [
        'access' => ['staff' => 'catalog.edit'],
        'params' => ['id' => 'uuid'],
        'body' => ProductVersionValidator::class,
        'handler' => fn (Request $r) => $app->products()->setState($r->actor, $r->ctx, $r->params['id'], 'archive', $r->body['version']),
    ],
    'POST /crm/products/{id}/restore' => [
        'access' => ['staff' => 'catalog.edit'],
        'params' => ['id' => 'uuid'],
        'body' => ProductVersionValidator::class,
        'handler' => fn (Request $r) => $app->products()->setState($r->actor, $r->ctx, $r->params['id'], 'restore', $r->body['version']),
    ],
    'POST /crm/products/{id}/variants' => [
        'access' => ['staff' => 'catalog.edit'], // and prices.edit when a price is sent
        'params' => ['id' => 'uuid'],
        'body' => VariantCreateValidator::class,
        'idempotent' => true,
        'handler' => fn (Request $r) => $app->products()->createVariant($r->actor, $r->ctx, $r->params['id'], $r->body),
    ],
    'PATCH /crm/variants/{id}' => [
        'access' => ['staff' => 'catalog.edit'],
        'params' => ['id' => 'uuid'],
        'body' => VariantUpdateValidator::class,
        'handler' => fn (Request $r) => $app->products()->updateVariant($r->actor, $r->ctx, $r->params['id'], $r->body),
    ],
    'PATCH /crm/variants/{id}/prices' => [
        'access' => ['staff' => 'prices.edit'],
        'params' => ['id' => 'uuid'],
        'body' => VariantPricesValidator::class,
        'handler' => fn (Request $r) => $app->products()->updatePrices($r->actor, $r->ctx, $r->params['id'], $r->body),
    ],
    'GET /crm/categories' => [
        'access' => ['staff' => 'catalog.view'],
        'handler' => fn (Request $r) => $app->productQueries()->categories($r->actor),
    ],
    'GET /crm/brands' => [
        'access' => ['staff' => 'catalog.view'],
        'handler' => fn (Request $r) => $app->productQueries()->brands($r->actor),
    ],
    'GET /crm/gst-rates' => [
        'access' => ['staff' => 'catalog.view'],
        'handler' => fn (Request $r) => $app->productQueries()->gstRates($r->actor),
    ],

    // ---- CRM: files ----

    'POST /crm/uploads' => [
        'access' => 'staff', // the purpose decides which permission is needed
        'upload' => true,
        'body' => StaffUploadValidator::class,
        'handler' => fn (Request $r) => $app->uploads()->receiveFromStaff($r->actor, $r->body['purpose'], $r->file),
    ],
    'GET /crm/files/{id}' => [
        'access' => 'staff',
        'params' => ['id' => 'uuid'],
        'query' => FileQueryValidator::class,
        'handler' => fn (Request $r) => $app->uploads()->open($r->actor, $r->params['id'], $r->query['download']),
    ],
];
