<?php

declare(strict_types=1);

namespace App\Services;

use App\Auth\StaffActor;
use App\Http\AppError;
use App\Http\Context;
use App\Support\Clock;
use App\Support\Db;
use App\Support\Uuid;

/**
 * Changes categories (backend.md §8.8): two levels, no more.
 *
 * Every write locks all categories first. So two moves are always one after the other and can't make a third level or
 * a circle together, and a product that is being put into a category is saved or refused before that one is deleted.
 */
final class CategoryService
{
    private const SLUG_MAX = 100;

    private readonly CatalogueRecords $records;

    public function __construct(private readonly Db $db, private readonly AuditService $audit)
    {
        $this->records = new CatalogueRecords($db);
    }

    /**
     * @param array<string, mixed> $fields from CategoryCreateValidator
     * @return array{id: string, updatedAt: string}
     */
    public function create(StaffActor $actor, Context $ctx, array $fields): array
    {
        $actor->assertCan('catalog.edit');
        $fields['slug'] ??= CatalogueRecords::slugFrom($fields['name'], self::SLUG_MAX);

        return $this->db->transaction(function () use ($actor, $ctx, $fields): array {
            $this->checkFields($actor, $fields, null, $this->lockAll());
            $id = Uuid::v7();
            $now = Clock::now();
            $this->records->writeSlug('CATEGORY', $id, null, $fields['slug'], fn () => $this->db->insert(
                'categories',
                ['id' => $id, 'createdAt' => $now, 'updatedAt' => $now] + $fields,
            ));
            $this->audit->write($actor, $ctx, 'category.created', 'category', $id, null, $fields);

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
            $all = $this->lockAll();
            $category = $all[$id] ?? throw AppError::notFound();
            CatalogueRecords::assertVersion('category', $category, $fields['updatedAt']);
            unset($fields['updatedAt']);
            $this->checkFields($actor, $fields, $category, $all);

            $after = $fields + $category;
            $updatedAt = CatalogueRecords::nextUpdatedAt($category['updatedAt']);
            $this->records->writeSlug(
                'CATEGORY',
                $id,
                $category['slug'],
                $after['slug'],
                fn () => $this->records->change('categories', $id, $fields + ['updatedAt' => $updatedAt]),
            );
            if ($after['imageUploadId'] !== $category['imageUploadId']) {
                $this->records->release([$category['imageUploadId']]);
            }
            if ($after['name'] !== $category['name'] || $after['parentId'] !== $category['parentId']) {
                $this->records->rebuildSearchTexts('categoryId', [$id, ...self::childIds($id, $all)]);
            }
            $this->audit->write($actor, $ctx, 'category.updated', 'category', $id, $category, $fields);

            return ['id' => $id, 'updatedAt' => Clock::toApi(Clock::forDb($updatedAt))];
        });
    }

    /** @return array{id: string} */
    public function delete(StaffActor $actor, Context $ctx, string $id): array
    {
        $actor->assertCan('catalog.edit');

        return $this->db->transaction(function () use ($actor, $ctx, $id): array {
            $all = $this->lockAll();
            $category = $all[$id] ?? throw AppError::notFound();
            $products = $this->db->one('SELECT COUNT(*) AS total, COUNT(archivedAt) AS archived FROM products WHERE categoryId = ?', [$id]);
            $blocking = [
                'products' => $products['total'] - $products['archived'],
                'archivedProducts' => $products['archived'],
                'children' => count(self::childIds($id, $all)),
            ];
            if (array_sum($blocking) > 0) {
                throw new AppError('CONFLICT', self::whyNot($blocking), ['blocking' => $blocking]);
            }

            $this->db->run('DELETE FROM categories WHERE id = ?', [$id]);
            $this->db->run("DELETE FROM slug_redirects WHERE entity = 'CATEGORY' AND entityId = ?", [$id]);
            $this->records->release([$category['imageUploadId']]);
            $this->audit->write($actor, $ctx, 'category.deleted', 'category', $id, array_intersect_key($category, array_flip(['name', 'slug', 'parentId', 'description', 'sortOrder'])));

            return ['id' => $id];
        });
    }

    /** @return array<string, array<string, mixed>> every category by its ID, held until the transaction ends */
    private function lockAll(): array
    {
        $this->db->all('SELECT id FROM categories ORDER BY id FOR UPDATE');

        // read again: while we waited, another write may have added one
        return array_column($this->db->all('SELECT * FROM categories'), null, 'id');
    }

    /**
     * @param array<string, array<string, mixed>> $all
     * @return list<string>
     */
    private static function childIds(string $id, array $all): array
    {
        return array_column(array_filter($all, fn (array $row) => $row['parentId'] === $id), 'id');
    }

    /**
     * Checks what a validator can't know, and links a new picture. The parent it already has may stay.
     *
     * @param array<string, mixed> $fields
     * @param array<string, mixed>|null $category null = a new one
     * @param array<string, array<string, mixed>> $all
     */
    private function checkFields(StaffActor $actor, array $fields, ?array $category, array $all): void
    {
        $isNew = fn (string $key): bool => isset($fields[$key]) && $fields[$key] !== ($category[$key] ?? null);
        $errors = [];
        if ($isNew('parentId')) {
            $parent = $all[$fields['parentId']] ?? null;
            $errors['parentId'] = match (true) {
                $parent === null => 'This category no longer exists. Choose another one.',
                $parent['id'] === ($category['id'] ?? null) => "A category can't be inside itself.",
                $parent['parentId'] !== null => 'Choose a top-level category.',
                $category !== null && self::childIds($category['id'], $all) !== [] => 'This category has subcategories, so it has to stay at the top level.',
                !$parent['isActive'] => 'This category is inactive. Choose an active one.',
                default => null,
            };
        }
        if ($isNew('imageUploadId') && !$this->records->attach($actor, $fields['imageUploadId'], 'CATEGORY_IMAGE')) {
            $errors['imageUploadId'] = 'This picture is no longer available. Upload it again.';
        }
        $errors = array_filter($errors);
        if ($errors !== []) {
            throw AppError::fields($errors);
        }
    }

    /** @param array{products: int, archivedProducts: int, children: int} $blocking */
    private static function whyNot(array $blocking): string
    {
        $words = ['products' => ['product', 'products'], 'archivedProducts' => ['archived product', 'archived products'], 'children' => ['subcategory', 'subcategories']];
        $parts = [];
        foreach (array_filter($blocking) as $key => $count) {
            $parts[] = "$count " . $words[$key][$count === 1 ? 0 : 1];
        }
        $last = array_pop($parts);

        return "This category can't be deleted. It still has " . ($parts === [] ? '' : implode(', ', $parts) . ' and ') . "$last.";
    }
}
