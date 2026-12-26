<?php

declare(strict_types=1);

namespace App\Http;

use App\App;
use App\Auth\Cookies;
use App\Support\Db;
use App\Support\Uuid;
use App\Validators\Input;

/**
 * Finds the endpoint and does everything that is the same for all of them, in the order of backend.md §4.11.
 *
 * A route is 'METHOD /path/{id}' => [
 *   'access'     => public         anyone
 *                   viewer         anyone; $request->session is set when a buyer is logged in
 *                   application    a retailer who waits for approval or was rejected
 *                   buyer          a customer or an approved retailer
 *                   retailer       an approved retailer
 *                   staff-session  any staff login, even if the password must still be changed
 *                   staff          any staff login
 *                   ['staff' => 'orders.view']  staff whose role has that permission
 *                   signature      no login and no origin check; the handler checks the signature
 *   'params'     => ['id' => 'uuid'],
 *   'query'      => a Validator class, for the address after "?"
 *   'body'       => a Validator class, for the JSON body or the text fields of an upload
 *   'upload'     => true when it receives a file
 *   'idempotent' => true for the endpoints marked 🔁 in backend.md §8; the handler then returns plain data
 *   'handler'    => fn (Request $request) => array or Response
 * ]
 */
final class Router
{
    private const PER_MINUTE = 300;
    private const PER_MINUTE_STAFF = 600;

    /** @param array<string, array<string, mixed>> $routes */
    public function __construct(private readonly App $app, private readonly array $routes)
    {
    }

    public function handle(Request $request): Response
    {
        $started = hrtime(true);
        $route = null;
        try {
            [$route, $request->params] = $this->find($request);
            $response = $this->answer($request, $this->routes[$route]);
        } catch (AppError $error) {
            $response = $error->toResponse($request->ctx->requestId);
        } catch (\Throwable $error) {
            $this->app->log->error($error, $request->ctx->requestId);
            // a service that knows which field it was gives a better message; this catches the rest
            $answer = Db::isDuplicateKey($error) ? new AppError('CONFLICT', 'This is already in use. Reload the page and check.') : AppError::internal();
            $response = $answer->toResponse($request->ctx->requestId);
        }

        $response->headers += [
            'X-Request-Id' => $request->ctx->requestId,
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ];
        $this->app->log->write('info', [
            'requestId' => $request->ctx->requestId,
            'method' => $request->method,
            // the pattern, not the address: it holds no IDs or search words
            'route' => $route ?? 'none',
            'status' => $response->status,
            'ms' => intdiv(hrtime(true) - $started, 1_000_000),
            'actor' => self::actor($request) ?? 'visitor',
        ]);

        return $response;
    }

    /** @return array{string, array<string, string>} the route and the values in its path */
    private function find(Request $request): array
    {
        $method = $request->method === 'HEAD' ? 'GET' : $request->method;
        foreach ($this->routes as $route => $options) {
            [$routeMethod, $pattern] = explode(' ', $route, 2);
            if ($routeMethod !== $method) {
                continue;
            }
            $regex = preg_replace('/\{(\w+)\}/', '(?<$1>[^/]+)', $pattern);
            if (!preg_match("#^$regex$#D", $request->path, $match)) {
                continue;
            }
            $params = array_filter($match, is_string(...), ARRAY_FILTER_USE_KEY);
            foreach ($options['params'] ?? [] as $name => $type) {
                if ($type === 'uuid' && !Uuid::isValid($params[$name])) {
                    throw AppError::notFound();
                }
            }

            return [$route, $params];
        }
        throw AppError::notFound();
    }

    /** @param array<string, mixed> $route */
    private function answer(Request $request, array $route): Response
    {
        $access = $route['access'];
        if ($access !== 'signature') {
            Origin::check($request, $this->app->config);
        }
        $this->loadLogin($request, $access);
        if ($access !== 'signature' && $request->path !== '/health') {
            $this->limit($request);
        }
        $this->checkAccess($request, $access);

        if (isset($route['query'])) {
            $request->query = self::read($route['query'], $request->queryValues());
        }
        if ($route['upload'] ?? false) {
            $this->checkUploadArrived($request);
            $request->body = self::read($route['body'], $request->form);
        } elseif ($request->method !== 'GET' && $request->method !== 'HEAD' && $access !== 'signature') {
            $values = $request->jsonValues();
            $request->body = isset($route['body']) ? self::read($route['body'], $values) : [];
        }

        if ($route['idempotent'] ?? false) {
            return $this->app->idempotency()->once(
                (self::actor($request) ?? 'public') . ":$request->method $request->path",
                $request->header('idempotency-key'),
                $request->rawBody,
                fn () => $route['handler']($request) ?? new \stdClass(),
            );
        }
        $result = $route['handler']($request);

        return $result instanceof Response ? $result : Response::json($result ?? new \stdClass());
    }

    /** @param string|array{staff: string} $access */
    private function loadLogin(Request $request, string|array $access): void
    {
        if (is_array($access) || str_starts_with($access, 'staff')) {
            $request->actor = $this->app->staffSessions()->find($this->app->cookies->read($request, Cookies::STAFF));
        } elseif (in_array($access, ['viewer', 'application', 'buyer', 'retailer'], true)) {
            $request->session = $this->app->storeSessions()->find($this->app->cookies->read($request, Cookies::STORE));
        }
    }

    /** Counted per login. Without a valid login it counts per address, so made-up cookies don't help. */
    private function limit(Request $request): void
    {
        $login = self::actor($request);
        $max = $request->actor === null ? self::PER_MINUTE : self::PER_MINUTE_STAFF;
        $this->app->rateLimit()->hit($login ?? "ip:{$request->ctx->ip}", $max, 60);
    }

    /** @param string|array{staff: string} $access */
    private function checkAccess(Request $request, string|array $access): void
    {
        if (in_array($access, ['public', 'viewer', 'signature'], true)) {
            return;
        }
        if (is_array($access) || str_starts_with($access, 'staff')) {
            $actor = $request->actor ?? throw new AppError('UNAUTHENTICATED', 'Please log in.');
            if ($access !== 'staff-session' && $actor->mustChangePassword) {
                throw new AppError('PASSWORD_CHANGE_REQUIRED', 'Choose a new password before you continue.');
            }
            if (is_array($access)) {
                $actor->assertCan($access['staff']);
            }

            return;
        }
        $session = $request->session ?? throw new AppError('UNAUTHENTICATED', 'Please log in.');
        $allowed = match ($access) {
            'application' => !$session->isFull,
            'buyer' => $session->isFull,
            'retailer' => $session->isApprovedRetailer,
        };
        if (!$allowed) {
            throw new AppError('FORBIDDEN', 'Your account has no access to this.');
        }
    }

    /** When a request is larger than post_max_size, PHP drops all of it without an error. */
    private function checkUploadArrived(Request $request): void
    {
        if (!str_starts_with($request->header('content-type') ?? '', 'multipart/form-data')) {
            throw new AppError('VALIDATION_FAILED', 'Send the file as a form.');
        }
        if ($request->form === [] && $request->file === null && (int) $request->header('content-length') > 0) {
            throw new AppError('PAYLOAD_TOO_LARGE', 'This file is too large.');
        }
    }

    /**
     * @param class-string<\App\Validators\Validator> $validator
     * @param array<array-key, mixed> $values
     * @return array<string, mixed>
     */
    private static function read(string $validator, array $values): array
    {
        $in = new Input($values);
        $clean = $validator::read($in);
        $in->check();

        return $clean;
    }

    private static function actor(Request $request): ?string
    {
        return match (true) {
            $request->actor !== null => "staff:{$request->actor->id}",
            $request->session !== null => "user:{$request->session->userId}",
            default => null,
        };
    }
}
