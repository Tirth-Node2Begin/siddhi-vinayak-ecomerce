<?php

declare(strict_types=1);

namespace App\Services;

use App\Support\Clock;
use App\Support\Db;
use App\Support\Uuid;

/** Puts messages into the outbox (backend.md §7.12). Sending them is a later step. */
final class NotificationService
{
    public function __construct(private readonly Db $db)
    {
    }

    /**
     * An email, and an SMS when that is switched on and the buyer has a mobile number.
     * Call it inside the transaction of the change, so there is no message about something that wasn't saved.
     *
     * @param array{id: string, email: string, mobile: ?string} $user
     * @param array<string, mixed> $payload
     */
    public function queueForBuyer(string $template, array $user, array $payload): void
    {
        if (!$this->db->inTransaction()) {
            throw new \LogicException("$template must be queued in the transaction that makes the change.");
        }
        $settings = json_decode((string) $this->db->value("SELECT value FROM settings WHERE `key` = 'notifications'"), true);
        $to = ['EMAIL' => $user['email']];
        if (($settings['smsEnabled'] ?? false) && $user['mobile'] !== null) {
            $to['SMS'] = $user['mobile'];
        }
        foreach ($to as $channel => $address) {
            $this->db->insert('notifications', [
                'id' => Uuid::v7(),
                'channel' => $channel,
                'template' => $template,
                'to' => $address,
                'userId' => $user['id'],
                'payload' => json_encode($payload, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
                'status' => 'QUEUED',
                'sendAfter' => Clock::now(),
                'createdAt' => Clock::now(),
            ]);
        }
    }
}
