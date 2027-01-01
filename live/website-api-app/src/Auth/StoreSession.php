<?php

declare(strict_types=1);

namespace App\Auth;

/** The login of a buyer, or of a retailer who still waits for approval (isFull = false). */
final class StoreSession
{
    public function __construct(
        public readonly string $id,
        public readonly string $userId,
        public readonly string $name,
        public readonly bool $isFull,
        public readonly bool $isApprovedRetailer,
    ) {
    }
}
