<?php

declare(strict_types=1);

namespace App\Auth;

/** Who is looking at a price (backend.md §5.5). Only an approved retailer with a full login is a RETAILER. */
final class Viewer
{
    /**
     * @param 'VISITOR'|'USER' $kind
     * @param 'CUSTOMER'|'RETAILER' $buyerType
     */
    public function __construct(
        public readonly string $kind = 'VISITOR',
        public readonly string $buyerType = 'CUSTOMER',
        public readonly ?string $userId = null,
        public readonly ?string $name = null,
    ) {
    }

    public static function of(?StoreSession $session): self
    {
        return $session === null || !$session->isFull
            ? new self()
            : new self('USER', $session->isApprovedRetailer ? 'RETAILER' : 'CUSTOMER', $session->userId, $session->name);
    }
}
