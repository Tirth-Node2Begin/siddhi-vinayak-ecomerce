<?php

declare(strict_types=1);

use App\App;
use App\Auth\Cookies;
use App\Auth\StoreSessions;
use App\Http\AppError;
use App\Http\Request;
use App\Http\Response;
use App\Validators\AddressValidator;
use App\Validators\BuyerLoginValidator;
use App\Validators\BuyerProfileValidator;
use App\Validators\BuyerRegisterValidator;
use App\Validators\EnquiryCreateValidator;
use App\Validators\OrderPlaceValidator;
use App\Validators\OrderReasonValidator;
use App\Validators\PasswordChangeValidator;

// Every endpoint of the website API (backend.md §8.4). What the keys mean: Http/Router.php
// It runs as sv_store, a database user with few rights: a new endpoint may need a right in scripts/local.mjs.
return function (App $app): array {
    // whoever was logged in on this browser before isn't any more
    $logIn = function (Request $r, string $token) use ($app): Response {
        $before = $app->storeSessions()->find($app->cookies->read($r, Cookies::STORE));
        if ($before !== null) {
            $app->storeSessions()->end($before->id);
        }

        return Response::json(new stdClass())->withCookie($app->cookies->set(Cookies::STORE, $token, StoreSessions::COOKIE_SECONDS));
    };

    return [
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

    // ---- accounts ----

    'POST /auth/signup/customer' => [
        'access' => 'public',
        'body' => BuyerRegisterValidator::class,
        'handler' => fn (Request $r) => $logIn($r, $app->buyers()->register($r->ctx, $r->body)),
    ],
    'POST /auth/login' => [
        'access' => 'public',
        'body' => BuyerLoginValidator::class,
        'handler' => fn (Request $r) => $logIn($r, $app->buyers()->login($r->ctx, $r->body['email'], $r->body['password'])),
    ],
    'POST /auth/logout' => [
        'access' => 'viewer',
        'handler' => function (Request $r) use ($app) {
            if ($r->session !== null) {
                $app->storeSessions()->end($r->session->id);
            }

            return Response::json(new stdClass())->withCookie($app->cookies->clear(Cookies::STORE));
        },
    ],
    'POST /auth/password/change' => [
        'access' => 'buyer',
        'body' => PasswordChangeValidator::class,
        'handler' => fn (Request $r) => $app->buyers()->changePassword($r->session, $r->body['currentPassword'], $r->body['newPassword']),
    ],
    'GET /account/profile' => [
        'access' => 'buyer',
        'handler' => fn (Request $r) => $app->buyers()->profile($r->session->userId),
    ],
    'PATCH /account/profile' => [
        'access' => 'buyer',
        'body' => BuyerProfileValidator::class,
        'handler' => fn (Request $r) => $app->buyers()->updateProfile($r->session->userId, $r->body),
    ],
    'GET /account/addresses' => [
        'access' => 'buyer',
        'handler' => fn (Request $r) => $app->buyers()->addresses($r->session->userId),
    ],
    'POST /account/addresses' => [
        'access' => 'buyer',
        'body' => AddressValidator::class,
        'handler' => fn (Request $r) => $app->buyers()->saveAddress($r->session->userId, null, $r->body),
    ],
    'PATCH /account/addresses/{id}' => [
        'access' => 'buyer',
        'params' => ['id' => 'uuid'],
        'body' => AddressValidator::class,
        'handler' => fn (Request $r) => $app->buyers()->saveAddress($r->session->userId, $r->params['id'], $r->body),
    ],
    'DELETE /account/addresses/{id}' => [
        'access' => 'buyer',
        'params' => ['id' => 'uuid'],
        'handler' => fn (Request $r) => $app->buyers()->removeAddress($r->session->userId, $r->params['id']),
    ],
    'POST /account/addresses/{id}/default' => [
        'access' => 'buyer',
        'params' => ['id' => 'uuid'],
        'handler' => fn (Request $r) => $app->buyers()->setDefaultAddress($r->session->userId, $r->params['id']),
    ],

    // ---- orders ----

    'POST /store/orders' => [
        'access' => 'buyer',
        'body' => OrderPlaceValidator::class,
        'idempotent' => true,
        'handler' => fn (Request $r) => $app->orders()->place($r->session, $r->body),
    ],
    'GET /account/orders' => [
        'access' => 'buyer',
        'handler' => fn (Request $r) => $app->orderQueries()->ofBuyer($r->session->userId),
    ],
    'GET /account/orders/{orderNumber}' => [
        'access' => 'buyer',
        'handler' => fn (Request $r) => $app->orderQueries()->ofBuyer($r->session->userId, $r->params['orderNumber'])[0] ?? throw AppError::notFound(),
    ],
    'POST /account/orders/{orderNumber}/cancel' => [
        'access' => 'buyer',
        'body' => OrderReasonValidator::class,
        'handler' => fn (Request $r) => $app->orders()->cancelByBuyer($r->session, $r->params['orderNumber'], $r->body['reason']),
    ],
    ];
};
