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
        $this->queue($template, 'EMAIL', $user['email'], $payload, $user['id']);
        if (SettingsService::read($this->db, 'notifications')['smsEnabled'] && $user['mobile'] !== null) {
            $this->queue($template, 'SMS', $user['mobile'], $payload, $user['id']);
        }
    }

    /**
     * An email to the alert addresses in the settings. Without any, to every Owner who can log in.
     * Call it inside the transaction of the change, like queueForBuyer().
     *
     * @param array<string, mixed> $payload
     */
    public function queueForStaff(string $template, array $payload): void
    {
        $emails = SettingsService::read($this->db, 'notifications')['staffAlertEmails'] ?: array_column($this->db->all(
            "SELECT s.email FROM staff s JOIN roles r ON r.id = s.roleId WHERE r.isSystem = 1 AND s.status = 'ACTIVE'",
        ), 'email');
        foreach ($emails as $email) {
            $this->queue($template, 'EMAIL', $email, $payload);
        }
    }

    /** @param array<string, mixed> $payload */
    private function queue(string $template, string $channel, string $to, array $payload, ?string $userId = null): void
    {
        if (!$this->db->inTransaction()) {
            throw new \LogicException("$template must be queued in the transaction that makes the change.");
        }
        $this->db->insert('notifications', [
            'id' => Uuid::v7(),
            'channel' => $channel,
            'template' => $template,
            'to' => $to,
            'userId' => $userId,
            'payload' => json_encode($payload, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
            'status' => 'QUEUED',
            'sendAfter' => Clock::now(),
            'createdAt' => Clock::now(),
        ]);
    }
}
