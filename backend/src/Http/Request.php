<?php

declare(strict_types=1);

namespace App\Http;

use App\Auth\StaffActor;
use App\Auth\StoreSession;

/** One API request. The router fills in actor, session, params, query and body after checking them. */
final class Request
{
    private const MAX_JSON_BYTES = 1024 * 1024;

    /** The logged-in staff member; set on every /crm endpoint that needs a login. */
    public ?StaffActor $actor = null;
    /** The buyer's or applicant's login on a store endpoint, if there is one. */
    public ?StoreSession $session = null;
    /** @var array<string, string> parts of the path, such as the ID */
    public array $params = [];
    /** @var array<string, mixed> */
    public array $query = [];
    /** @var array<string, mixed> */
    public array $body = [];

    /**
     * @param string $path without /api/v1 and without a slash at the end: /crm/orders
     * @param array<string, string> $headers with lower-case names
     * @param array<string, string> $cookies
     * @param array<string, string> $form text fields of an upload
     * @param array{tmp_name: string, name: string, error: int, size: int}|null $file
     */
    public function __construct(
        public readonly string $method,
        public readonly string $path,
        public readonly Context $ctx,
        public readonly array $headers = [],
        public readonly array $cookies = [],
        public readonly string $rawQuery = '',
        public readonly string $rawBody = '',
        public readonly array $form = [],
        public readonly ?array $file = null,
    ) {
    }

    public static function fromGlobals(string $requestId): self
    {
        $headers = [];
        foreach ($_SERVER as $name => $value) {
            if (str_starts_with($name, 'HTTP_')) {
                $headers[strtolower(strtr(substr($name, 5), '_', '-'))] = (string) $value;
            }
        }
        $headers['content-type'] = (string) ($_SERVER['CONTENT_TYPE'] ?? '');
        $headers['content-length'] = (string) ($_SERVER['CONTENT_LENGTH'] ?? '0');

        $path = mb_scrub(rawurldecode((string) parse_url((string) $_SERVER['REQUEST_URI'], PHP_URL_PATH)));
        $path = rtrim(preg_replace('#^/api/v1(?=/|$)#', '', $path) ?? '', '/');
        $userAgent = $headers['user-agent'] ?? null;

        return new self(
            $_SERVER['REQUEST_METHOD'],
            $path,
            // X-Forwarded-For is ignored, because anyone can write anything in it (backend.md §4.9)
            new Context($requestId, (string) $_SERVER['REMOTE_ADDR'], $userAgent === null ? null : mb_strcut(mb_scrub($userAgent), 0, 300)),
            $headers,
            array_filter($_COOKIE, is_string(...)),
            (string) ($_SERVER['QUERY_STRING'] ?? ''),
            // one byte more than allowed is enough to see that it is too much
            (string) file_get_contents('php://input', length: self::MAX_JSON_BYTES + 1),
            array_filter($_POST, is_string(...)),
            self::uploadedFile(),
        );
    }

    /** Only a file that PHP itself received in this request counts. */
    private static function uploadedFile(): ?array
    {
        $file = $_FILES['file'] ?? null;
        if ($file === null || !is_string($file['tmp_name'])) {
            return null;
        }

        return $file['error'] !== UPLOAD_ERR_OK || is_uploaded_file($file['tmp_name']) ? $file : null;
    }

    public function header(string $name): ?string
    {
        return $this->headers[$name] ?? null;
    }

    /**
     * The query as sent. PHP's own $_GET turns dots and spaces in names into "_" and keeps only the last of several
     * equal names; here "opt.Wattage" keeps its name and a repeated name becomes a list.
     *
     * @return array<string, string|list<string>>
     */
    public function queryValues(): array
    {
        $values = [];
        foreach (explode('&', $this->rawQuery) as $pair) {
            if ($pair !== '') {
                [$name, $value] = array_map(fn (string $part) => mb_scrub(urldecode($part)), explode('=', $pair, 2) + [1 => '']);
                $values[$name][] = $value;
            }
        }

        return array_map(fn (array $list) => count($list) === 1 ? $list[0] : $list, $values);
    }

    /** @return array<string, mixed> empty when nothing was sent, as for "log out" or "delete" */
    public function jsonValues(): array
    {
        if ($this->rawBody === '') {
            return [];
        }
        if (!str_starts_with(strtolower($this->header('content-type') ?? ''), 'application/json')) {
            throw new AppError('VALIDATION_FAILED', 'Send the request as JSON.');
        }
        if (strlen($this->rawBody) > self::MAX_JSON_BYTES) {
            throw new AppError('PAYLOAD_TOO_LARGE', 'That is too much data to save at once.');
        }
        $data = json_decode($this->rawBody, true, 32);
        if (!is_array($data)) {
            throw new AppError('VALIDATION_FAILED', 'The request is not valid JSON.');
        }

        return $data;
    }
}
