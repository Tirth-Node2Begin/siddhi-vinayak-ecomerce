<?php

declare(strict_types=1);

// Answers one API request. Included by public/api/index.php.

use App\App;
use App\Http\AppError;
use App\Http\Request;
use App\Http\Router;

$requestId = 'req_' . bin2hex(random_bytes(12));

// a fatal error (out of memory, out of time) can't be caught, but it still gets the normal answer
register_shutdown_function(function () use ($requestId): void {
    $error = error_get_last();
    if ($error !== null && in_array($error['type'], [E_ERROR, E_PARSE, E_CORE_ERROR, E_COMPILE_ERROR], true) && !headers_sent()) {
        error_log("$requestId {$error['message']} at {$error['file']}:{$error['line']}");
        // PHP has already set 500, unless errors are shown on the page
        if (http_response_code() !== 500) {
            http_response_code(500);
        }
        header('Content-Type: application/json; charset=utf-8');
        header("X-Request-Id: $requestId");
        echo json_encode(['error' => [
            'code' => 'INTERNAL',
            'message' => 'Something went wrong. Please try again.',
            'requestId' => $requestId,
        ]]);
    }
});

try {
    $config = require __DIR__ . '/bootstrap.php'; // also loads the classes
    $app = new App($config);
    $response = (new Router($app, (require __DIR__ . '/routes.php')($app)))->handle(Request::fromGlobals($requestId));
} catch (Throwable $error) {
    // config.php is missing or wrong, so our own log may not exist either
    error_log("$requestId $error");
    // the class itself may be missing when vendor/ wasn't uploaded
    if (!class_exists(AppError::class)) {
        throw $error;
    }
    $response = AppError::internal()->toResponse($requestId);
}
$response->send();
