<?php

declare(strict_types=1);

namespace App\Support;

use App\Config;

/** One JSON line per event in storage/logs/, one file per day (backend.md §13). Never log passwords, codes or tokens. */
final class Log
{
    private const LEVELS = ['debug' => 0, 'info' => 1, 'error' => 2];

    public function __construct(private readonly Config $config)
    {
    }

    /** @param array<string, mixed> $data */
    public function write(string $level, array $data): void
    {
        if (self::LEVELS[$level] < self::LEVELS[$this->config->get('LOG_LEVEL')]) {
            return;
        }
        $now = Clock::now();
        $line = json_encode(
            ['time' => $now->format('Y-m-d\TH:i:s.v\Z'), 'level' => $level, ...$data],
            JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE | JSON_PARTIAL_OUTPUT_ON_ERROR,
        );
        $folder = $this->config->get('STORAGE_DIR') . '/logs';
        try {
            if (!is_dir($folder)) {
                mkdir($folder, 0700, true);
            }
            file_put_contents("$folder/{$now->format('Y-m-d')}.log", $line . "\n", FILE_APPEND | LOCK_EX);
        } catch (\Throwable) {
            // a full disk must not break the request; the server's own log still gets the line
            error_log($line);
        }
    }

    public function error(\Throwable $error, string $requestId): void
    {
        $this->write('error', [
            'requestId' => $requestId,
            'error' => $error::class,
            'message' => $error instanceof \PDOException ? self::databaseMessage($error) : $error->getMessage(),
            'at' => $error->getFile() . ':' . $error->getLine(),
            // without arguments, because they can hold personal data
            'trace' => array_map(
                fn (array $step) => ($step['file'] ?? '') . ':' . ($step['line'] ?? '') . ' ' . $step['function'],
                array_slice($error->getTrace(), 0, 20),
            ),
        ]);
    }

    /** MySQL repeats the value in some messages, such as "Duplicate entry '<GSTIN>' for key…". Only these numbers never do. */
    private static function databaseMessage(\PDOException $error): string
    {
        $number = (int) ($error->errorInfo[1] ?? $error->getCode());
        if (in_array($number, [1045, 1054, 1064, 1142, 1146, 1205, 1213, 2002, 2006], true)) {
            return $error->getMessage();
        }

        return "MySQL error $number" . (preg_match("/for key '([\w.]+)'$/", $error->getMessage(), $match) ? " for key $match[1]" : '');
    }
}
