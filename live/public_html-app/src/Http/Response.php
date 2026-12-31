<?php

declare(strict_types=1);

namespace App\Http;

final class Response
{
    /** @param array<string, string> $headers */
    private function __construct(
        public readonly int $status,
        public array $headers,
        public readonly string $body = '',
        /** Sent instead of the body */
        public readonly ?string $file = null,
        /** @var list<string> Set-Cookie headers */
        public array $cookies = [],
    ) {
    }

    public static function json(mixed $data, int $status = 200): self
    {
        $body = json_encode($data, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

        return new self($status, [
            'Content-Type' => 'application/json; charset=utf-8',
            'Content-Security-Policy' => "default-src 'none'; frame-ancestors 'none'",
        ], $body);
    }

    /** A private file. Shown in the browser, or saved with $download (backend.md §7.10). */
    public static function file(string $path, string $type, string $name, bool $download): self
    {
        $plain = preg_replace('/[^A-Za-z0-9._ -]/', '_', $name);

        return new self(200, [
            'Content-Type' => $type,
            'Content-Length' => (string) filesize($path),
            'Content-Disposition' => sprintf(
                '%s; filename="%s"; filename*=UTF-8\'\'%s',
                $download ? 'attachment' : 'inline',
                $plain,
                rawurlencode($name),
            ),
            // the CRM shows a document inside its own page
            'Content-Security-Policy' => "frame-ancestors 'self'",
        ], file: $path);
    }

    public function withCookie(string $cookie): self
    {
        $this->cookies[] = $cookie;

        return $this;
    }

    public function send(): void
    {
        http_response_code($this->status);
        header_remove('X-Powered-By');
        foreach ($this->headers as $name => $value) {
            header("$name: $value");
        }
        foreach ($this->cookies as $cookie) {
            header("Set-Cookie: $cookie", false);
        }
        if ($this->file !== null) {
            readfile($this->file);
        } else {
            echo $this->body;
        }
    }
}
