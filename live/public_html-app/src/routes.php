<?php

declare(strict_types=1);

use App\App;
use App\Http\Request;
use App\Http\Response;
use App\Validators\FileQueryValidator;
use App\Validators\StaffUploadValidator;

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
