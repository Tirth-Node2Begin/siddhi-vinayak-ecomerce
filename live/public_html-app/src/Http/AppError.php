<?php

declare(strict_types=1);

namespace App\Http;

/**
 * An expected failure. The message is shown to the user.
 * Throw it before a transaction commits, never after: idempotency relies on "AppError = nothing was saved".
 */
final class AppError extends \RuntimeException
{
    /** Codes and their HTTP status: backend.md §4.4 */
    private const STATUS = [
        'VALIDATION_FAILED' => 422,
        'UNAUTHENTICATED' => 401,
        'FORBIDDEN' => 403,
        'PASSWORD_CHANGE_REQUIRED' => 403,
        'RETAILER_PENDING' => 403,
        'RETAILER_REJECTED' => 403,
        'RETAILER_SUSPENDED' => 403,
        'ACCOUNT_DISABLED' => 403,
        'ACCOUNT_LOCKED' => 403,
        'NOT_FOUND' => 404,
        'CONFLICT' => 409,
        'VERSION_CONFLICT' => 409,
        'INVALID_STATUS_TRANSITION' => 409,
        'OUT_OF_STOCK' => 409,
        'PRICE_CHANGED' => 409,
        'PUBLISH_CHECK_FAILED' => 422,
        'REQUEST_IN_PROGRESS' => 409,
        'IDEMPOTENCY_KEY_REUSED' => 422,
        'OTP_INVALID' => 422,
        'OTP_EXPIRED' => 422,
        'PAYLOAD_TOO_LARGE' => 413,
        'UNSUPPORTED_FILE_TYPE' => 415,
        'RATE_LIMITED' => 429,
        'PAYMENT_PROVIDER_ERROR' => 502,
        'INTERNAL' => 500,
    ];

    public readonly int $status;

    /** @param array<string, mixed> $extra added to the answer: fields, retryAfterSeconds, items… */
    public function __construct(public readonly string $errorCode, string $message, public readonly array $extra = [])
    {
        parent::__construct($message);
        $this->status = self::STATUS[$errorCode] ?? throw new \LogicException("Unknown error code $errorCode");
    }

    /** @param array<string, string> $fields field path => message */
    public static function fields(array $fields): self
    {
        return new self('VALIDATION_FAILED', 'Please fix the highlighted fields.', ['fields' => $fields]);
    }

    public static function notFound(): self
    {
        return new self('NOT_FOUND', 'We could not find that.');
    }

    public static function internal(): self
    {
        return new self('INTERNAL', 'Something went wrong. Please try again.');
    }

    public function toResponse(string $requestId): Response
    {
        $error = ['code' => $this->errorCode, 'message' => $this->getMessage(), ...$this->extra, 'requestId' => $requestId];
        $response = Response::json(['error' => $error], $this->status);
        if (isset($this->extra['retryAfterSeconds'])) {
            $response->headers['Retry-After'] = (string) $this->extra['retryAfterSeconds'];
        }

        return $response;
    }
}
