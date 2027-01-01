<?php

declare(strict_types=1);

namespace App\Services;

use App\Auth\StaffActor;
use App\Http\AppError;
use App\Http\Context;
use App\Support\Clock;
use App\Support\Db;
use App\Support\Uuid;
use App\Validators\ProductFields;

/**
 * Changes products and their variants (backend.md §8.8).
 *
 * Every write locks the product row first, also a write to one variant. So publishing and switching off the last
 * variant wait for each other, and the publish check always sees what is really saved.
 * Every write answers with the ID and new version of the row it changed.
 */
final class ProductService
{
    private readonly CatalogueRecords $records;

    public function __construct(private readonly Db $db, private readonly AuditService $audit)
    {
        $this->records = new CatalogueRecords($db);
    }

    /**
     * @param array<string, mixed> $fields from ProductCreateValidator
     * @return array{id: string, version: int}
     */
    public function create(StaffActor $actor, Context $ctx, array $fields): array
    {
        $actor->assertCan('catalog.edit');
        $fields['slug'] ??= CatalogueRecords::slugFrom($fields['name'], 220);

        return $this->db->transaction(function () use ($actor, $ctx, $fields): array {
            $id = Uuid::v7();
            $this->checkFields($actor, $fields, null);
            $this->records->writeSlug('PRODUCT', $id, null, $fields['slug'], fn () => $this->db->insert('products', $fields + [
                'id' => $id,
                'searchText' => $this->records->searchText(['id' => $id] + $fields),
                'updatedById' => $actor->id,
                'createdAt' => Clock::now(),
                'updatedAt' => Clock::now(),
            ]));
            $this->audit->write($actor, $ctx, 'product.created', 'product', $id, null, $fields);

            return ['id' => $id, 'version' => 1];
        });
    }

    /**
     * @param array<string, mixed> $fields version and the fields that were sent
     * @return array{id: string, version: int}
     */
    public function update(StaffActor $actor, Context $ctx, string $id, array $fields): array
    {
        $actor->assertCan('catalog.edit');

        return $this->db->transaction(function () use ($actor, $ctx, $id, $fields): array {
            $product = $this->lockEditable($id, $fields['version']);
            unset($fields['version']);
            $this->checkFields($actor, $fields, $product);

            $version = $this->records->writeSlug(
                'PRODUCT',
                $id,
                $product['slug'],
                $fields['slug'] ?? $product['slug'],
                fn () => $this->saveProduct($actor, $product, $fields),
            );
            if (array_key_exists('datasheetUploadId', $fields) && $fields['datasheetUploadId'] !== $product['datasheetUploadId']) {
                $this->records->release([$product['datasheetUploadId']]);
            }
            $this->audit->write($actor, $ctx, 'product.updated', 'product', $id, $product, $fields);

            return ['id' => $id, 'version' => $version];
        });
    }

    /**
     * @param array{version: int, images: list<array{uploadId: string, alt: ?string, variantId: ?string}>} $body in display order
     * @return array{id: string, version: int}
     */
    public function saveImages(StaffActor $actor, Context $ctx, string $id, array $body): array
    {
        $actor->assertCan('catalog.edit');

        return $this->db->transaction(function () use ($actor, $ctx, $id, $body): array {
            $product = $this->lockEditable($id, $body['version']);
            $before = $this->db->all('SELECT uploadId, alt, variantId FROM product_images WHERE productId = ? ORDER BY sortOrder, id', [$id]);
            $attached = array_column($before, 'uploadId');
            $variantIds = array_column($this->db->all('SELECT id FROM product_variants WHERE productId = ?', [$id]), 'id');

            $errors = [];
            foreach ($body['images'] as $i => $image) {
                if (!in_array($image['uploadId'], $attached, true) && !$this->records->attach($actor, $image['uploadId'], 'PRODUCT_IMAGE')) {
                    $errors["images.$i.uploadId"] = 'This photo is no longer available. Upload it again.';
                }
                if ($image['variantId'] !== null && !in_array($image['variantId'], $variantIds, true)) {
                    $errors["images.$i.variantId"] = 'Choose a variant of this product.';
                }
            }
            if ($errors !== []) {
                throw AppError::fields($errors);
            }

            $this->db->run('DELETE FROM product_images WHERE productId = ?', [$id]);
            foreach ($body['images'] as $i => $image) {
                $this->db->insert('product_images', ['id' => Uuid::v7(), 'productId' => $id, 'sortOrder' => $i] + $image);
            }
            $this->records->release(array_diff($attached, array_column($body['images'], 'uploadId')));
            $version = $this->saveProduct($actor, $product);
            $this->audit->write($actor, $ctx, 'product.updated', 'product', $id, ['images' => $before], ['images' => $body['images']]);

            return ['id' => $id, 'version' => $version];
        });
    }

    /**
     * @param array{version: int, specs: list<array{name: string, value: string}>} $body in display order
     * @return array{id: string, version: int}
     */
    public function saveSpecs(StaffActor $actor, Context $ctx, string $id, array $body): array
    {
        $actor->assertCan('catalog.edit');

        return $this->db->transaction(function () use ($actor, $ctx, $id, $body): array {
            $product = $this->lockEditable($id, $body['version']);
            $before = $this->db->all('SELECT name, value FROM product_specs WHERE productId = ? ORDER BY sortOrder, id', [$id]);
            $this->db->run('DELETE FROM product_specs WHERE productId = ?', [$id]);
            foreach ($body['specs'] as $i => $spec) {
                $this->db->insert('product_specs', ['id' => Uuid::v7(), 'productId' => $id, 'sortOrder' => $i] + $spec);
            }
            $version = $this->saveProduct($actor, $product);
            $this->audit->write($actor, $ctx, 'product.updated', 'product', $id, ['specs' => $before], ['specs' => $body['specs']]);

            return ['id' => $id, 'version' => $version];
        });
    }

    /**
     * @param 'publish'|'unpublish'|'archive'|'restore' $step
     * @return array{id: string, version: int}
     */
    public function setState(StaffActor $actor, Context $ctx, string $id, string $step, int $version): array
    {
        $actor->assertCan('catalog.edit');

        return $this->db->transaction(function () use ($actor, $ctx, $id, $step, $version): array {
            $product = $this->lock($id, $version);
            $state = ProductQueryService::state($product);
            $refused = match (true) {
                $step === 'archive' && $state === 'archived' => 'This product is already archived.',
                $step === 'restore' && $state !== 'archived' => 'This product is not archived.',
                $step !== 'restore' && $state === 'archived' => 'Restore this product before you change it.',
                $step === 'publish' && $state === 'published' => 'This product is already on the website.',
                $step === 'unpublish' && $state === 'draft' => 'This product is not on the website.',
                default => null,
            };
            if ($refused !== null) {
                throw new AppError('INVALID_STATUS_TRANSITION', $refused);
            }
            $changes = match ($step) {
                'publish' => ['isPublished' => true, 'publishedAt' => $product['publishedAt'] ?? Clock::now()],
                'unpublish' => ['isPublished' => false],
                'archive' => ['isPublished' => false, 'archivedAt' => Clock::now()],
                'restore' => ['archivedAt' => null],
            };
            $version = $this->saveProduct($actor, $product, $changes);
            $action = ['publish' => 'published', 'unpublish' => 'unpublished', 'archive' => 'archived', 'restore' => 'restored'][$step];
            $this->audit->write($actor, $ctx, "product.$action", 'product', $id, ['state' => $state], ['state' => ProductQueryService::state($changes + $product)]);

            return ['id' => $id, 'version' => $version];
        });
    }

    /**
     * @param array<string, mixed> $fields from VariantCreateValidator
     * @return array{id: string, version: int}
     */
    public function createVariant(StaffActor $actor, Context $ctx, string $productId, array $fields): array
    {
        $actor->assertCan('catalog.edit');
        if (array_filter(array_intersect_key($fields, array_flip(ProductFields::PRICES)), is_int(...)) !== []) {
            $actor->assertCan('prices.edit');
        }

        return $this->db->transaction(function () use ($actor, $ctx, $productId, $fields): array {
            $product = $this->lockEditable($productId);
            $id = Uuid::v7();
            // without a place of its own it goes to the end
            $fields['sortOrder'] ??= min(10_000, (int) $this->db->value('SELECT COALESCE(MAX(sortOrder) + 1, 0) FROM product_variants WHERE productId = ?', [$productId]));
            $this->writeSku(fn () => $this->db->insert(
                'product_variants',
                ['id' => $id, 'productId' => $productId, 'options' => self::optionsJson($fields['options'])] + $fields,
            ));
            $this->saveProduct($actor, $product, raiseVersion: false);
            $this->audit->write($actor, $ctx, 'variant.created', 'product_variant', $id, null, $fields);

            return ['id' => $id, 'version' => 1];
        });
    }

    /**
     * @param array<string, mixed> $fields version and the fields that were sent
     * @return array{id: string, version: int}
     */
    public function updateVariant(StaffActor $actor, Context $ctx, string $id, array $fields): array
    {
        $actor->assertCan('catalog.edit');

        return $this->saveVariant($actor, $ctx, $id, $fields, 'variant.updated');
    }

    /**
     * @param array{version: int, mrpPaise: ?int, customerPricePaise: ?int, retailerPricePaise: ?int} $prices
     * @return array{id: string, version: int}
     */
    public function updatePrices(StaffActor $actor, Context $ctx, string $id, array $prices): array
    {
        $actor->assertCan('prices.edit');

        return $this->saveVariant($actor, $ctx, $id, $prices, 'variant.prices_changed');
    }

    /**
     * @param array<string, mixed> $fields
     * @return array{id: string, version: int}
     */
    private function saveVariant(StaffActor $actor, Context $ctx, string $id, array $fields, string $action): array
    {
        return $this->db->transaction(function () use ($actor, $ctx, $id, $fields, $action): array {
            $productId = $this->db->value('SELECT productId FROM product_variants WHERE id = ?', [$id]) ?? throw AppError::notFound();
            $product = $this->lock($productId);
            $variant = $this->db->one('SELECT * FROM product_variants WHERE id = ? FOR UPDATE', [$id]) ?? throw AppError::notFound();
            if ($variant['version'] !== $fields['version']) {
                throw $this->versionConflict($product);
            }
            self::assertNotArchived($product);
            unset($fields['version']);

            $version = $variant['version'] + 1;
            $row = ['version' => $version] + $fields;
            if (isset($fields['options'])) {
                $row['options'] = self::optionsJson($fields['options']);
            }
            $this->writeSku(fn () => $this->records->change('product_variants', $id, $row));
            $this->saveProduct($actor, $product, raiseVersion: false);
            $before = ['isActive' => (bool) $variant['isActive'], 'options' => ProductQueryService::options($variant['options'])] + $variant;
            if (isset($fields['options'])) {
                // MySQL keeps the names of a JSON object in an order of its own, which is no change
                sort($before['options']);
                sort($fields['options']);
            }
            $this->audit->write($actor, $ctx, $action, 'product_variant', $id, $before, $fields);

            return ['id' => $id, 'version' => $version];
        });
    }

    /** @return array<string, mixed> the product row, held until the transaction ends */
    private function lock(string $id, ?int $version = null): array
    {
        $product = $this->db->one('SELECT * FROM products WHERE id = ? FOR UPDATE', [$id]) ?? throw AppError::notFound();
        if ($version !== null && $product['version'] !== $version) {
            throw $this->versionConflict($product);
        }

        return $product;
    }

    /** @return array<string, mixed> */
    private function lockEditable(string $id, ?int $version = null): array
    {
        $product = $this->lock($id, $version);
        self::assertNotArchived($product);

        return $product;
    }

    /** @param array<string, mixed> $product */
    private static function assertNotArchived(array $product): void
    {
        if ($product['archivedAt'] !== null) {
            throw new AppError('INVALID_STATUS_TRANSITION', 'Restore this product before you change it.');
        }
    }

    /** @param array<string, mixed> $product */
    private function versionConflict(array $product): AppError
    {
        return new AppError('VERSION_CONFLICT', 'Someone else changed this product. Reload to see the latest.', [
            'updatedAt' => Clock::toApi($product['updatedAt']),
            'updatedBy' => $this->db->value('SELECT name FROM staff WHERE id = ?', [$product['updatedById']]),
        ]);
    }

    /**
     * Checks what a validator can't know, and links a new datasheet. What the product already has may stay, even when
     * it can't be chosen any more.
     *
     * @param array<string, mixed> $fields
     * @param array<string, mixed>|null $product null = a new one
     */
    private function checkFields(StaffActor $actor, array $fields, ?array $product): void
    {
        $isNew = fn (string $key): bool => isset($fields[$key]) && $fields[$key] !== ($product[$key] ?? null);
        $errors = [];
        if ($isNew('brandId') && $this->db->value('SELECT isActive FROM brands WHERE id = ? LOCK IN SHARE MODE', [$fields['brandId']]) !== 1) {
            $errors['brandId'] = 'Choose one from the list.';
        }
        // locked until the end: a category can't be deleted, moved or renamed between this check and the save
        if ($isNew('categoryId') && $this->db->value(
            'SELECT c.isActive AND COALESCE(parent.isActive, 1) FROM categories c LEFT JOIN categories parent ON parent.id = c.parentId
             WHERE c.id = ? LOCK IN SHARE MODE',
            [$fields['categoryId']],
        ) !== 1) {
            $errors['categoryId'] = 'Choose one from the list.';
        }
        if ($isNew('gstRateBp') && !in_array($fields['gstRateBp'], ProductQueryService::allowedGstRates($this->db), true)) {
            $errors['gstRateBp'] = 'Choose one from the list.';
        }
        if ($isNew('datasheetUploadId') && !$this->records->attach($actor, $fields['datasheetUploadId'], 'PRODUCT_DATASHEET')) {
            $errors['datasheetUploadId'] = 'This file is no longer available. Upload it again.';
        }
        if ($errors !== []) {
            throw AppError::fields($errors);
        }
    }

    /**
     * Saves the product after any change to it or its parts, and refuses to leave a published one incomplete.
     *
     * @param array<string, mixed> $product the locked row
     * @param array<string, mixed> $changes
     */
    private function saveProduct(StaffActor $actor, array $product, array $changes = [], bool $raiseVersion = true): int
    {
        $after = $changes + $product;
        $version = $product['version'] + ($raiseVersion ? 1 : 0);
        $this->records->change('products', $product['id'], $changes + [
            'searchText' => $this->records->searchText($after),
            'version' => $version,
            'updatedById' => $actor->id,
            'updatedAt' => Clock::now(),
        ]);
        $missing = $after['isPublished'] ? $this->missing($after) : [];
        if ($missing !== []) {
            throw new AppError(
                'PUBLISH_CHECK_FAILED',
                $product['isPublished']
                    ? "This product is on the website and can't be left incomplete. Unpublish it first."
                    : 'Add what is missing before you show this product on the website.',
                ['missing' => $missing],
            );
        }

        return $version;
    }

    /**
     * @param array<string, mixed> $product
     * @return list<string> what keeps the product off the website
     */
    private function missing(array $product): array
    {
        $id = $product['id'];
        $isQuote = $product['sellingMode'] === 'REQUEST_QUOTE';
        $missing = $this->db->value('SELECT 1 FROM product_images WHERE productId = ? LIMIT 1', [$id]) === null ? ['photo'] : [];
        $active = $this->db->all('SELECT sku, customerPricePaise FROM product_variants WHERE productId = ? AND isActive = 1 ORDER BY sortOrder, sku', [$id]);
        if ($active === []) {
            $missing[] = 'variants';
        }
        // without a price, the text is all a buyer has to go by
        if ($isQuote && $product['shortDescription'] === null && $product['description'] === null) {
            $missing[] = 'scope';
        }
        foreach ($active as $variant) {
            // the table has both selling prices or neither
            if (!$isQuote && $variant['customerPricePaise'] === null) {
                $missing[] = "prices:{$variant['sku']}";
            }
        }

        return $missing;
    }

    private function writeSku(callable $write): void
    {
        try {
            $write();
        } catch (\PDOException $error) {
            throw Db::isDuplicateKey($error)
                ? new AppError('CONFLICT', 'Another variant already uses this SKU.', ['fields' => ['sku' => 'Another variant already uses this SKU.']])
                : $error;
        }
    }

    /** @param list<array{name: string, value: string}> $options */
    private static function optionsJson(array $options): string
    {
        // an object also when it is empty or its names are numbers
        return json_encode((object) array_column($options, 'value', 'name'), JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
    }
}
