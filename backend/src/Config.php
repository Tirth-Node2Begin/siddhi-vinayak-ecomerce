<?php

declare(strict_types=1);

namespace App;

/** The values of config.php, checked when they are read, so a mistake shows at once and names the key. */
final class Config
{
    private const REQUIRED = [
        'APP_ENV', 'APP_ORIGIN', 'DB_HOST', 'DB_NAME', 'DB_USER', 'DB_PASSWORD',
        'OTP_SECRET', 'STORAGE_DIR', 'MEDIA_DIR', 'LOG_LEVEL',
    ];

    /** @param array<string, mixed> $values */
    public function __construct(#[\SensitiveParameter] private readonly array $values)
    {
        foreach (self::REQUIRED as $key) {
            if (!is_string($values[$key] ?? null) || $values[$key] === '') {
                throw new \RuntimeException("config.php: $key is missing.");
            }
        }
        $allowed = [
            'APP_ENV' => ['local', 'staging', 'production'],
            'LOG_LEVEL' => ['debug', 'info', 'error'],
        ];
        foreach ($allowed as $key => $options) {
            if (!in_array($values[$key], $options, true)) {
                throw new \RuntimeException("config.php: $key must be " . implode(', ', $options) . '.');
            }
        }
        $origin = $values['APP_ORIGIN'];
        if (!preg_match('#^https?://[a-zA-Z0-9.-]+(?::[0-9]{1,5})?$#D', $origin)
            || (!$this->isLocal() && !str_starts_with($origin, 'https://'))) {
            throw new \RuntimeException('config.php: APP_ORIGIN must look like https://example.com, without a slash at the end.');
        }
        if (strlen($values['OTP_SECRET']) < 32) {
            throw new \RuntimeException('config.php: OTP_SECRET must have 32 characters or more.');
        }
    }

    public static function fromFile(string $file): self
    {
        if (!is_file($file)) {
            throw new \RuntimeException("$file is missing. Copy config.example.php.");
        }
        $values = require $file;
        // PHPUnit and the local test address use a second database (scripts/local.mjs)
        $testDatabase = getenv('SV_DB_NAME') ?: ($_SERVER['SV_DB_NAME'] ?? '');
        if ($testDatabase !== '' && ($values['APP_ENV'] ?? '') === 'local') {
            $values['DB_NAME'] = $testDatabase;
        }

        return new self($values);
    }

    public function get(string $key, string $default = ''): string
    {
        return (string) ($this->values[$key] ?? $default);
    }

    public function isLocal(): bool
    {
        return $this->values['APP_ENV'] === 'local';
    }

    public function isProduction(): bool
    {
        return $this->values['APP_ENV'] === 'production';
    }
}
