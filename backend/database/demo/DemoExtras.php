<?php

declare(strict_types=1);

use App\Auth\Token;
use App\Support\Clock;
use App\Support\Db;
use App\Support\Uuid;

/**
 * Sample rows for the tables that DemoData leaves empty: carts, old addresses, webhooks, logins, codes and request keys
 * (database.md §10). They are worked out from the demo shop in the database, so a shop that was filled earlier gets them
 * too. Logins, codes and keys are all over by now, and nobody has their secrets.
 */
final class DemoExtras
{
    private readonly DateTimeImmutable $now;

    public function __construct(private readonly Db $db)
    {
        $this->now = Clock::now();
    }

    /**
     * Fills only the tables without any rows. Call it after DemoData, inside the same transaction.
     *
     * @return array<string, int> new rows per table
     */
    public function fill(): array
    {
        $added = [];
        foreach ([
            'carts' => $this->carts(...), 'cart_items' => $this->cartItems(...), 'slug_redirects' => $this->redirects(...),
            'payment_webhook_events' => $this->webhooks(...), 'staff_sessions' => $this->staffSessions(...),
            'user_sessions' => $this->userSessions(...), 'otp_challenges' => $this->codes(...), 'idempotency_keys' => $this->requestKeys(...),
        ] as $table => $rows) {
            if ($this->db->value("SELECT 1 FROM $table LIMIT 1") !== null) {
                continue;
            }
            $new = $rows();
            foreach ($new as $row) {
                $this->db->insert($table, $row);
            }
            $added[$table] = count($new);
        }

        return $added;
    }

    private function carts(): array
    {
        $buyers = $this->db->all(
            "SELECT u.id FROM users u LEFT JOIN retailer_profiles p ON p.userId = u.id
              WHERE u.email LIKE '%@example.com' AND (u.type = 'CUSTOMER' OR p.status = 'APPROVED') ORDER BY u.id LIMIT 6",
        );

        return array_map(
            fn (array $buyer, int $i): array => ['id' => Uuid::v7(), 'userId' => $buyer['id'], 'updatedAt' => $this->ago(3 * $i + 1)],
            $buyers,
            array_keys($buyers),
        );
    }

    /** One to three things that can be bought, at the price that buyer sees. */
    private function cartItems(): array
    {
        $variants = $this->db->all(
            'SELECT v.id, v.customerPricePaise, v.retailerPricePaise FROM product_variants v JOIN products p ON p.id = v.productId
              WHERE p.isPublished AND p.archivedAt IS NULL AND v.customerPricePaise IS NOT NULL AND v.stockOnHand > v.lowStockLevel
              ORDER BY v.sku',
        );
        $rows = [];
        foreach ($this->db->all('SELECT c.id, c.updatedAt, u.type FROM carts c JOIN users u ON u.id = c.userId ORDER BY c.id') as $i => $cart) {
            $isRetailer = $cart['type'] === 'RETAILER';
            foreach (array_slice($variants, 5 * $i, 1 + $i % 3) as $j => $variant) {
                $rows[] = [
                    'id' => Uuid::v7(), 'cartId' => $cart['id'], 'variantId' => $variant['id'], 'quantity' => $isRetailer ? 10 + 5 * $j : 1 + $j,
                    'seenUnitPricePaise' => $variant[$isRetailer ? 'retailerPricePaise' : 'customerPricePaise'], 'addedAt' => $cart['updatedAt'],
                ];
            }
        }

        return $rows;
    }

    /** As if a few products, a category and a brand had been renamed. */
    private function redirects(): array
    {
        $rows = [];
        foreach (['PRODUCT' => ['products', 4], 'CATEGORY' => ['categories', 1], 'BRAND' => ['brands', 1]] as $entity => [$table, $count]) {
            foreach ($this->db->all("SELECT id, slug FROM $table ORDER BY slug LIMIT $count") as $i => $row) {
                $rows[] = [
                    'id' => Uuid::v7(), 'entity' => $entity, 'oldSlug' => "{$row['slug']}-old", 'entityId' => $row['id'],
                    'createdAt' => $this->ago(24 * (30 + $i)),
                ];
            }
        }

        return $rows;
    }

    /** What Razorpay would have sent for the online payments. All handled, so nothing tries them again. */
    private function webhooks(): array
    {
        $payments = $this->db->all(
            "SELECT providerOrderId, providerPaymentId, amountPaise, status, COALESCE(capturedAt, createdAt) AS at FROM payments
              WHERE provider = 'RAZORPAY' AND providerPaymentId IS NOT NULL AND status IN ('CAPTURED', 'FAILED') ORDER BY createdAt, id",
        );

        return array_map(function (array $payment): array {
            $status = strtolower($payment['status']);
            $entity = [
                'id' => $payment['providerPaymentId'], 'order_id' => $payment['providerOrderId'],
                'amount' => (int) $payment['amountPaise'], 'currency' => 'INR', 'status' => $status,
            ];

            return [
                'id' => Uuid::v7(), 'provider' => 'RAZORPAY', 'eventId' => "evt_{$payment['providerPaymentId']}", 'eventType' => "payment.$status",
                'payload' => json_encode(['event' => "payment.$status", 'payload' => ['payment' => ['entity' => $entity]]], JSON_THROW_ON_ERROR),
                'receivedAt' => $payment['at'], 'processedAt' => $payment['at'],
            ];
        }, $payments);
    }

    private function staffSessions(): array
    {
        $staff = $this->db->all("SELECT id FROM staff WHERE email LIKE 'demo.%@example.com' ORDER BY id");

        return array_map(
            fn (array $person, int $i): array => ['staffId' => $person['id']] + $this->login(24 * ($i + 1), 12 * 60, 8 * 60),
            $staff,
            array_keys($staff),
        );
    }

    private function userSessions(): array
    {
        $users = $this->db->all(
            "SELECT u.id, COALESCE(p.status IN ('PENDING', 'REJECTED'), 0) AS isApplicant FROM users u LEFT JOIN retailer_profiles p ON p.userId = u.id
              WHERE u.email LIKE '%@example.com' AND COALESCE(p.status, '') <> 'SUSPENDED' ORDER BY u.id",
        );

        // an application login ends by itself after 30 minutes, a full one when the buyer logs out
        return array_map(
            fn (array $user, int $i): array => ['userId' => $user['id'], 'scope' => $user['isApplicant'] ? 'RETAILER_APPLICATION' : 'FULL']
                + ($user['isApplicant'] ? $this->login(24 * ($i + 1), 30, null) : $this->login(24 * ($i + 32), 30 * 24 * 60, 120)),
            $users,
            array_keys($users),
        );
    }

    /** A login that is over. The token is thrown away, so nobody can use it. */
    private function login(int $hoursAgo, int $minutesToExpiry, ?int $minutesToLogout): array
    {
        $at = $this->ago($hoursAgo);
        $end = $at->modify('+' . ($minutesToLogout ?? 10) . ' minutes');

        return [
            'id' => Uuid::v7(), 'tokenHash' => Token::hash(Token::make()), 'createdAt' => $at, 'lastSeenAt' => $end,
            'expiresAt' => $at->modify("+$minutesToExpiry minutes"), 'revokedAt' => $minutesToLogout === null ? null : $end,
            'ip' => '192.0.2.10', 'userAgent' => 'Demo browser', // an address kept for examples
        ];
    }

    /** Used codes, and every third one never entered. */
    private function codes(): array
    {
        $users = $this->db->all("SELECT mobile FROM users WHERE email LIKE '%@example.com' AND mobile IS NOT NULL ORDER BY id LIMIT 6");

        return array_map(function (array $user, int $i): array {
            $at = $this->ago(20 * $i + 2);
            $isUsed = $i % 3 !== 2;

            return [
                'id' => Uuid::v7(), 'mobile' => $user['mobile'], 'purpose' => $i % 2 === 0 ? 'SIGNUP' : 'PASSWORD_RESET',
                'codeHash' => Token::hash(Token::make()), 'attempts' => $isUsed ? 1 : 0, 'expiresAt' => $at->modify('+5 minutes'),
                'verifiedAt' => $isUsed ? $at->modify('+1 minute') : null,
                'verificationTokenHash' => $isUsed ? Token::hash(Token::make()) : null,
                'tokenExpiresAt' => $isUsed ? $at->modify('+31 minutes') : null, 'tokenUsedAt' => $isUsed ? $at->modify('+3 minutes') : null,
                'ip' => '192.0.2.10', 'createdAt' => $at,
            ];
        }, $users, array_keys($users));
    }

    /** The keys that came with a few orders. A key counts for 24 hours, so these are older. */
    private function requestKeys(): array
    {
        $orders = $this->db->all(
            'SELECT id, userId, orderNumber, createdAt FROM orders WHERE createdAt < ? ORDER BY createdAt DESC, id LIMIT 5',
            [$this->ago(25)],
        );

        return array_map(fn (array $order): array => [
            'scope' => "user:{$order['userId']}:POST /store/orders", 'key' => Uuid::v7(), 'requestHash' => hash('sha256', $order['id']),
            'responseStatus' => 200, 'responseBody' => json_encode(['id' => $order['id'], 'orderNumber' => $order['orderNumber']], JSON_THROW_ON_ERROR),
            'createdAt' => $order['createdAt'], 'expiresAt' => (new DateTimeImmutable("{$order['createdAt']} UTC"))->modify('+24 hours'),
        ], $orders);
    }

    private function ago(int $hours): DateTimeImmutable
    {
        return $this->now->modify("-$hours hours");
    }
}
