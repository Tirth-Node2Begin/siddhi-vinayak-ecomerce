<?php

declare(strict_types=1);

namespace App\Services;

use App\Auth\StaffActor;
use App\Http\AppError;
use App\Http\Context;
use App\Support\Clock;
use App\Support\Db;
use App\Support\Uuid;

/** Changes brands (backend.md §8.8). A brand is never deleted: switched off, its products and old orders keep it. */
final class BrandService
{
    private const SLUG_MAX = 100;

    private readonly CatalogueRecords $records;

    public function __construct(private readonly Db $db, private readonly AuditService $audit)
    {
        $this->records = new CatalogueRecords($db);
    }

    /**
     * @param array<string, mixed> $fields from BrandCreateValidator
     * @return array{id: string, updatedAt: string}
     */
    public function create(StaffActor $actor, Context $ctx, array $fields): array
    {
        $actor->assertCan('catalog.edit');
        $fields['slug'] ??= CatalogueRecords::slugFrom($fields['name'], self::SLUG_MAX);

        return $this->db->transaction(function () use ($actor, $ctx, $fields): array {
            $this->attachLogo($actor, $fields, null);
            $id = Uuid::v7();
            $now = Clock::now();
            $this->records->writeSlug('BRAND', $id, null, $fields['slug'], fn () => $this->db->insert(
                'brands',
                ['id' => $id, 'createdAt' => $now, 'updatedAt' => $now] + $fields,
            ), $fields['name']);
            $this->audit->write($actor, $ctx, 'brand.created', 'brand', $id, null, $fields);

            return ['id' => $id, 'updatedAt' => Clock::toApi(Clock::forDb($now))];
        });
    }

    /**
     * @param array<string, mixed> $fields updatedAt and the fields that were sent
     * @return array{id: string, updatedAt: string}
     */
    public function update(StaffActor $actor, Context $ctx, string $id, array $fields): array
    {
        $actor->assertCan('catalog.edit');

        return $this->db->transaction(function () use ($actor, $ctx, $id, $fields): array {
            $brand = $this->db->one('SELECT * FROM brands WHERE id = ? FOR UPDATE', [$id]) ?? throw AppError::notFound();
            $brand['isActive'] = (bool) $brand['isActive'];
            CatalogueRecords::assertVersion('brand', $brand, $fields['updatedAt']);
            unset($fields['updatedAt']);
            $this->attachLogo($actor, $fields, $brand);

            $after = $fields + $brand;
            $updatedAt = CatalogueRecords::nextUpdatedAt($brand['updatedAt']);
            $this->records->writeSlug(
                'BRAND',
                $id,
                $brand['slug'],
                $after['slug'],
                fn () => $this->records->change('brands', $id, $fields + ['updatedAt' => $updatedAt]),
                $after['name'],
            );
            if ($after['logoUploadId'] !== $brand['logoUploadId']) {
                $this->records->release([$brand['logoUploadId']]);
            }
            if ($after['name'] !== $brand['name']) {
                $this->records->rebuildSearchTexts('brandId', [$id]);
            }
            $action = match (true) {
                $after['isActive'] === $brand['isActive'] => 'brand.updated',
                $after['isActive'] => 'brand.reactivated',
                default => 'brand.deactivated',
            };
            $this->audit->write($actor, $ctx, $action, 'brand', $id, $brand, $fields);

            return ['id' => $id, 'updatedAt' => Clock::toApi(Clock::forDb($updatedAt))];
        });
    }

    /**
     * @param array<string, mixed> $fields
     * @param array<string, mixed>|null $brand null = a new one
     */
    private function attachLogo(StaffActor $actor, array $fields, ?array $brand): void
    {
        $uploadId = $fields['logoUploadId'] ?? null;
        if ($uploadId !== null && $uploadId !== ($brand['logoUploadId'] ?? null) && !$this->records->attach($actor, $uploadId, 'BRAND_LOGO')) {
            throw AppError::fields(['logoUploadId' => 'This picture is no longer available. Upload it again.']);
        }
    }
}
