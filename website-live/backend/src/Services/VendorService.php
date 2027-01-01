<?php

declare(strict_types=1);

namespace App\Services;

use App\Auth\StaffActor;
use App\Http\AppError;
use App\Http\Context;
use App\Support\Clock;
use App\Support\Db;
use App\Support\Uuid;

/** Changes vendors (backend.md §8.9). A vendor is never deleted: switched off, its purchases keep it. */
final class VendorService
{
    public function __construct(private readonly Db $db, private readonly AuditService $audit)
    {
    }

    /**
     * @param array<string, mixed> $fields from VendorCreateValidator
     * @return array{id: string, updatedAt: string}
     */
    public function create(StaffActor $actor, Context $ctx, array $fields): array
    {
        $actor->assertCan('purchases.manage');

        return $this->db->transaction(function () use ($actor, $ctx, $fields): array {
            $id = Uuid::v7();
            $now = Clock::now();
            $this->write($fields['gstin'], fn () => $this->db->insert('vendors', ['id' => $id, 'createdAt' => $now, 'updatedAt' => $now] + $fields));
            $this->audit->write($actor, $ctx, 'vendor.created', 'vendor', $id, null, $fields);

            return ['id' => $id, 'updatedAt' => Clock::toApi(Clock::forDb($now))];
        });
    }

    /**
     * @param array<string, mixed> $fields updatedAt and the fields that were sent
     * @return array{id: string, updatedAt: string}
     */
    public function update(StaffActor $actor, Context $ctx, string $id, array $fields): array
    {
        $actor->assertCan('purchases.manage');

        return $this->db->transaction(function () use ($actor, $ctx, $id, $fields): array {
            $vendor = $this->db->one('SELECT * FROM vendors WHERE id = ? FOR UPDATE', [$id]) ?? throw AppError::notFound();
            $vendor['isActive'] = (bool) $vendor['isActive'];
            CatalogueRecords::assertVersion('vendor', $vendor, $fields['updatedAt']);
            unset($fields['updatedAt']);

            $updatedAt = CatalogueRecords::nextUpdatedAt($vendor['updatedAt']);
            $this->write(
                $fields['gstin'] ?? null,
                fn () => (new CatalogueRecords($this->db))->change('vendors', $id, $fields + ['updatedAt' => $updatedAt]),
            );
            $isActive = $fields['isActive'] ?? $vendor['isActive'];
            $action = match (true) {
                $isActive === $vendor['isActive'] => 'vendor.updated',
                $isActive => 'vendor.reactivated',
                default => 'vendor.deactivated',
            };
            $this->audit->write($actor, $ctx, $action, 'vendor', $id, $vendor, $fields);

            return ['id' => $id, 'updatedAt' => Clock::toApi(Clock::forDb($updatedAt))];
        });
    }

    /** The unique index decides, so two people can't add the same GSTIN at once. */
    private function write(?string $gstin, callable $write): void
    {
        try {
            $write();
        } catch (\PDOException $error) {
            if (!Db::isDuplicateKey($error)) {
                throw $error;
            }
            $owner = $this->db->value('SELECT name FROM vendors WHERE gstin = ?', [$gstin]) ?? 'Another vendor';
            $message = "$owner already has this GSTIN.";
            throw new AppError('CONFLICT', $message, ['fields' => ['gstin' => $message]]);
        }
    }
}
