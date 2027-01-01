<?php

declare(strict_types=1);

namespace App\Http;

use App\Support\Clock;
use App\Support\Db;
use App\Support\Uuid;

/** Runs an action once per Idempotency-Key. A retry gets the first answer again (backend.md §4.5). */
final class Idempotency
{
    private const KEEP = '+24 hours';

    public function __construct(private readonly Db $db)
    {
    }

    /**
     * The key and the business change are saved in one transaction, so both exist or neither does.
     *
     * @param callable(): mixed $action returns plain data
     */
    public function once(string $scope, ?string $key, string $body, callable $action): Response
    {
        if ($key === null || !Uuid::isValid(strtolower($key))) {
            throw new AppError('VALIDATION_FAILED', 'The Idempotency-Key header must be a UUID.');
        }
        // the column holds 120 characters; no real address of ours is that long
        $scope = strlen($scope) > 120 ? hash('sha256', $scope) : $scope;
        $hash = hash('sha256', $body);
        $answered = false;

        $answer = $this->db->transaction(function (Db $db) use ($scope, $key, $hash, $action, &$answered) {
            $answered = !$this->claim($scope, $key, $hash);
            if ($answered) {
                return null;
            }
            $answer = json_encode($action(), JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            $db->run(
                'UPDATE idempotency_keys SET responseStatus = 200, responseBody = ? WHERE scope = ? AND `key` = ?',
                [$answer, $scope, $key],
            );

            return $answer;
        });

        if ($answered) {
            $first = $this->db->one(
                'SELECT requestHash, responseStatus, responseBody FROM idempotency_keys WHERE scope = ? AND `key` = ?',
                [$scope, $key],
            );
            if ($first === null || $first['requestHash'] !== $hash) {
                throw new AppError('IDEMPOTENCY_KEY_REUSED', 'This request was already used for something else. Reload the page.');
            }
            $answer = $first['responseBody'];
        }

        // objects, not arrays: an empty {} must not come back as []
        return Response::json(json_decode($answer, false, 512, JSON_THROW_ON_ERROR));
    }

    /** true: this request goes first. false: an earlier one has already finished. */
    private function claim(string $scope, string $key, string $hash): bool
    {
        try {
            $this->db->insert('idempotency_keys', [
                'scope' => $scope,
                'key' => $key,
                'requestHash' => $hash,
                'expiresAt' => Clock::now()->modify(self::KEEP),
            ]);

            return true;
        } catch (\PDOException $error) {
            if (Db::isDuplicateKey($error)) {
                return false;
            }
            // the first request still holds the row
            if (Db::isLockTimeout($error)) {
                throw new AppError('REQUEST_IN_PROGRESS', 'This is already being saved. Please wait a moment.');
            }
            throw $error;
        }
    }
}
