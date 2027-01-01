<?php

declare(strict_types=1);

namespace App\Services;

use App\Auth\StaffActor;
use App\Auth\StoreSessions;
use App\Http\AppError;
use App\Http\Context;
use App\Support\Clock;
use App\Support\Db;
use App\Support\Uuid;

/** Decides who may buy at trade prices (backend.md §7.11). */
final class RetailerService
{
    private const DOCUMENTS = ['GST_CERTIFICATE' => 'GST certificate', 'PAN_CARD' => 'PAN card', 'SHOP_PHOTO' => 'shop photo'];
    private const STATUSES = [
        'PENDING' => 'waiting for approval', 'APPROVED' => 'approved', 'REJECTED' => 'rejected', 'SUSPENDED' => 'suspended',
    ];

    public function __construct(
        private readonly Db $db,
        private readonly StoreSessions $sessions,
        private readonly NotificationService $notifications,
        private readonly AuditService $audit,
    ) {
    }

    /**
     * @param array{from: string, updatedAt: string} $body
     * @return array{id: string, status: string, updatedAt: string}
     */
    public function approve(StaffActor $actor, Context $ctx, string $id, array $body): array
    {
        return $this->decide($actor, $ctx, $id, $body, 'PENDING', 'APPROVED', 'retailer.approved');
    }

    /**
     * The application session stays, so the retailer can correct it and apply again.
     *
     * @param array{from: string, updatedAt: string, reason: string} $body
     * @return array{id: string, status: string, updatedAt: string}
     */
    public function reject(StaffActor $actor, Context $ctx, string $id, array $body): array
    {
        return $this->decide($actor, $ctx, $id, $body, 'PENDING', 'REJECTED', 'retailer.rejected');
    }

    /**
     * @param array{from: string, updatedAt: string, reason: string} $body
     * @return array{id: string, status: string, updatedAt: string}
     */
    public function suspend(StaffActor $actor, Context $ctx, string $id, array $body): array
    {
        return $this->decide($actor, $ctx, $id, $body, 'APPROVED', 'SUSPENDED', 'retailer.suspended');
    }

    /**
     * @param array{from: string, updatedAt: string} $body
     * @return array{id: string, status: string, updatedAt: string}
     */
    public function reactivate(StaffActor $actor, Context $ctx, string $id, array $body): array
    {
        return $this->decide($actor, $ctx, $id, $body, 'SUSPENDED', 'APPROVED', 'retailer.reactivated');
    }

    /**
     * @param array{from: string, updatedAt: string, reason?: string} $body
     * @return array{id: string, status: string, updatedAt: string}
     */
    private function decide(StaffActor $actor, Context $ctx, string $id, array $body, string $from, string $to, string $action): array
    {
        $actor->assertCan('retailers.approve');

        return $this->db->transaction(function () use ($actor, $ctx, $id, $body, $from, $to, $action): array {
            $profile = $this->db->one('SELECT * FROM retailer_profiles WHERE id = ? FOR UPDATE', [$id]) ?? throw AppError::notFound();
            // updatedAt: after a new submission it is PENDING again, but not what this person has read
            if ($profile['status'] !== $from || $body['from'] !== $from || $body['updatedAt'] !== Clock::toApi($profile['updatedAt'])) {
                throw $this->statusConflict($profile);
            }
            if ($action === 'retailer.approved') {
                $this->checkDocuments($id);
            }

            $now = Clock::now();
            $reason = $body['reason'] ?? null;
            $this->db->run(
                'UPDATE retailer_profiles SET status = ?, rejectionReason = ?, reviewedAt = ?, reviewedById = ?, updatedAt = ? WHERE id = ?',
                [$to, $to === 'REJECTED' ? $reason : null, $now, $actor->id, $now, $id],
            );
            $this->db->insert('retailer_review_events', [
                'id' => Uuid::v7(), 'retailerProfileId' => $id, 'fromStatus' => $from, 'toStatus' => $to,
                'reason' => $reason, 'staffId' => $actor->id, 'createdAt' => $now,
            ]);
            $why = $reason === null ? [] : ['reason' => $reason];
            $this->audit->write($actor, $ctx, $action, 'retailer_profile', $id, ['status' => $from], ['status' => $to] + $why);
            if ($to !== 'SUSPENDED') { // there is no message for that
                $user = $this->db->one('SELECT id, email, mobile FROM users WHERE id = ?', [$profile['userId']]);
                $this->notifications->queueForBuyer($action, $user, ['businessName' => $profile['businessName']] + $why);
            }
            if ($action === 'retailer.approved' || $to === 'SUSPENDED') {
                $this->sessions->endAll($profile['userId']);
            }

            return ['id' => $id, 'status' => $to, 'updatedAt' => Clock::toApi(Clock::forDb($now))];
        });
    }

    private function checkDocuments(string $profileId): void
    {
        $missing = RetailerQueryService::missing(RetailerQueryService::documents($this->db, $profileId));
        if ($missing !== []) {
            $names = implode(', ', array_map(fn (string $kind) => self::DOCUMENTS[$kind], $missing));
            throw new AppError('VALIDATION_FAILED', "You can't approve this yet. Missing: $names.", ['missing' => $missing]);
        }
    }

    /** @param array<string, mixed> $profile */
    private function statusConflict(array $profile): AppError
    {
        return new AppError(
            'INVALID_STATUS_TRANSITION',
            'This application is ' . self::STATUSES[$profile['status']] . ' now. Reload to see the latest.',
            [
                'currentStatus' => $profile['status'],
                'updatedAt' => Clock::toApi($profile['updatedAt']),
                // not reviewedById: after a new submission the last one was the retailer
                'updatedBy' => $this->db->value(
                    'SELECT s.name FROM retailer_review_events e LEFT JOIN staff s ON s.id = e.staffId
                     WHERE e.retailerProfileId = ? ORDER BY e.createdAt DESC, e.id DESC LIMIT 1',
                    [$profile['id']],
                ),
            ],
        );
    }
}
