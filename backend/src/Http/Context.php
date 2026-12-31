<?php

declare(strict_types=1);

namespace App\Http;

/** Where a request came from. Services pass it on to the activity log. */
final class Context
{
    public function __construct(
        public readonly string $requestId,
        public readonly string $ip,
        public readonly ?string $userAgent = null,
    ) {
    }
}
