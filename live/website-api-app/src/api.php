<?php

declare(strict_types=1);

// Answers one API request. Included by public/api/index.php for the staff API, and by website.php for the website API.

use App\App;
use App\Http\AppError;
use App\Http\Request;
use App\Http\Router;

ini_set('display_errors', '0');
ini_set('zend.exception_ignore_args', '1');

$requestId = 'req_' . bin2hex(random_bytes(12));

// a fatal error (out of memory, out of time) can't be caught, but it still gets the normal answer
register_shutdown_function(function () use ($requestId): void {
    $error = error_get_last();
    if ($error !== null && in_array($error['type'], [E_ERROR, E_PARSE, E_CORE_ERROR, E_COMPILE_ERROR], true) && !headers_sent()) {
        error_log("$requestId PHP error {$error['type']} at {$error['file']}:{$error['line']}");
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
    $response = (new Router($app, (require __DIR__ . '/' . ($routesFile ?? 'routes.php'))($app)))->handle(Request::fromGlobals($requestId));
} catch (Throwable $error) {
    // config.php is missing or wrong, so our own log may not exist either
    // of the messages, only Config's own are safe to log: they name the key, never its value
    $reason = str_starts_with($error->getMessage(), 'config.php: ') ? $error->getMessage() : $error::class;
    error_log("$requestId $reason at {$error->getFile()}:{$error->getLine()}");
    // the class itself may be missing when vendor/ wasn't uploaded
    if (!class_exists(AppError::class)) {
        http_response_code(500);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['error' => ['code' => 'INTERNAL', 'message' => 'Something went wrong.', 'requestId' => $requestId]]);
        return;
    }
    $response = AppError::internal()->toResponse($requestId);
}
$response->send();
