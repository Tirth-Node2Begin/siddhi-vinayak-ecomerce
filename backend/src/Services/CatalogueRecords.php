<?php

declare(strict_types=1);

namespace App\Services;

use App\Auth\StaffActor;
use App\Http\AppError;
use App\Support\Clock;
use App\Support\Db;
use App\Support\Uuid;

/** What the services of products, categories and brands share. Call it inside their transactions. */
final class CatalogueRecords
{
    private const TABLES = ['PRODUCT' => 'products', 'CATEGORY' => 'categories', 'BRAND' => 'brands'];

    public function __construct(private readonly Db $db)
    {
    }

    /** The address of a new record when none was chosen: LED Street Light -> led-street-light */
    public static function slugFrom(string $name, int $max): string
    {
        $slug = trim((string) preg_replace('/[^a-z0-9]+/', '-', strtolower($name)), '-');
        if ($slug === '') {
            throw AppError::fields(['slug' => 'Fill in this field.']); // a name without any English letter
        }

        return rtrim(substr($slug, 0, $max), '-');
    }

    /**
     * Saves a record with its address, and keeps the old address leading to it.
     * The old addresses are read after the write: the unique index has then made us wait for anyone who is giving
     * this address up.
     *
     * @template T
     * @param 'PRODUCT'|'CATEGORY'|'BRAND' $entity
     * @param string|null $oldSlug null = a new record
     * @param callable(): T $write
     * @param string|null $uniqueName for a table where the name is unique too
     * @return T
     */
    public function writeSlug(string $entity, string $id, ?string $oldSlug, string $slug, callable $write, ?string $uniqueName = null): mixed
    {
        $kind = strtolower($entity);
        $table = self::TABLES[$entity];
        $isDuplicate = false;
        $result = null;
        try {
            $result = $write();
        } catch (\PDOException $error) {
            $isDuplicate = Db::isDuplicateKey($error) ? true : throw $error;
        }

        $fields = [];
        // the index names only the first value that is taken; the form shows all of them
        if ($isDuplicate && $uniqueName !== null && $this->db->value("SELECT 1 FROM $table WHERE name = ? AND id <> ?", [$uniqueName, $id]) !== null) {
            $fields['name'] = "Another $kind already has this name.";
        }
        $owner = $slug === $oldSlug ? null
            : $this->db->value('SELECT entityId FROM slug_redirects WHERE entity = ? AND oldSlug = ? FOR UPDATE', [$entity, $slug]);
        if (($owner !== null && $owner !== $id)
            || ($isDuplicate && ($fields === [] || $this->db->value("SELECT 1 FROM $table WHERE slug = ? AND id <> ?", [$slug, $id]) !== null))) {
            $fields['slug'] = "Another $kind already uses this address.";
        }
        if ($fields !== []) {
            throw new AppError('CONFLICT', implode(' ', $fields), ['fields' => $fields]);
        }

        if ($oldSlug !== null && $oldSlug !== $slug) {
            $this->db->run('DELETE FROM slug_redirects WHERE entity = ? AND oldSlug = ?', [$entity, $slug]);
            $this->db->insert('slug_redirects', ['id' => Uuid::v7(), 'entity' => $entity, 'oldSlug' => $oldSlug, 'entityId' => $id]);
        }

        return $result;
    }

    /** Links a file this staff member has just uploaded. false: it isn't theirs, is used elsewhere, or is too old. */
    public function attach(StaffActor $actor, string $uploadId, string $purpose): bool
    {
        return $this->db->run(
            "UPDATE uploads SET status = 'ATTACHED', expiresAt = NULL
             WHERE id = ? AND purpose = ? AND status = 'TEMP' AND uploadedByStaffId = ? AND expiresAt > ?",
            [$uploadId, $purpose, $actor->id, Clock::now()],
        )->rowCount() === 1;
    }

    /** @param array<string|null> $uploadIds files nothing links to any more; the clean-up job deletes them */
    public function release(array $uploadIds): void
    {
        foreach ($uploadIds as $uploadId) {
            $this->db->run("UPDATE uploads SET status = 'TEMP', expiresAt = ? WHERE id = ?", [Clock::now(), $uploadId]);
        }
    }

    /** @param array<string, mixed> $values column => value; the columns come from our validators */
    public function change(string $table, string $id, array $values): void
    {
        $set = implode(', ', array_map(fn (string $column) => "`$column` = ?", array_keys($values)));
        $this->db->run("UPDATE `$table` SET $set WHERE id = ?", [...array_values($values), $id]);
    }

    /**
     * For a category or brand, where updatedAt is the version: always later than the one before, also when two saves
     * fall in the same millisecond (the API sends no more than that).
     */
    public static function nextUpdatedAt(string $before): \DateTimeImmutable
    {
        return max(Clock::now(), (new \DateTimeImmutable($before, new \DateTimeZone('UTC')))->modify('+1 millisecond'));
    }

    /**
     * @param array<string, mixed> $row the locked category or brand
     * @param string $updatedAt the version the staff member saw
     */
    public static function assertVersion(string $kind, array $row, string $updatedAt): void
    {
        $now = Clock::toApi($row['updatedAt']);
        if ($updatedAt !== $now) {
            throw new AppError('VERSION_CONFLICT', "This $kind has changed since you opened it. Load the latest version and try again.", ['updatedAt' => $now]);
        }
    }

    /**
     * What the search of the products looks through.
     *
     * @param array<string, mixed> $product
     */
    public function searchText(array $product): string
    {
        return $this->searchTexts([$product])[$product['id']];
    }

    /**
     * After a new name of a brand or category, or a move. The products themselves did not change, so their version
     * and updatedAt stay.
     *
     * @param 'brandId'|'categoryId' $column
     * @param non-empty-list<string> $ids
     */
    public function rebuildSearchTexts(string $column, array $ids): void
    {
        // locked first, so a product that is being edited is read after that edit
        $products = $this->db->all(
            "SELECT id, name, modelNumber, brandId, categoryId FROM products WHERE $column IN (" . self::marks($ids) . ') ORDER BY id FOR UPDATE',
            $ids,
        );
        foreach (array_chunk($products, 500) as $some) {
            foreach ($this->searchTexts($some) as $id => $text) {
                $this->db->run('UPDATE products SET searchText = ?, updatedAt = updatedAt WHERE id = ?', [$text, $id]);
            }
        }
    }

    /**
     * @param non-empty-list<array<string, mixed>> $products
     * @return array<string, string> product ID => text
     */
    private function searchTexts(array $products): array
    {
        $brandIds = array_values(array_unique(array_column($products, 'brandId')));
        $brands = array_column($this->db->all('SELECT id, name FROM brands WHERE id IN (' . self::marks($brandIds) . ')', $brandIds), 'name', 'id');
        $categoryIds = array_values(array_unique(array_column($products, 'categoryId')));
        $categories = array_column($this->db->all(
            'SELECT c.id, c.name, parent.name AS parent FROM categories c LEFT JOIN categories parent ON parent.id = c.parentId
             WHERE c.id IN (' . self::marks($categoryIds) . ')',
            $categoryIds,
        ), null, 'id');
        $ids = array_column($products, 'id');
        $variants = [];
        foreach ($this->db->all('SELECT productId, sku, label FROM product_variants WHERE productId IN (' . self::marks($ids) . ') ORDER BY sortOrder, sku', $ids) as $variant) {
            $variants[$variant['productId']][] = $variant['sku'];
            $variants[$variant['productId']][] = $variant['label'];
        }

        $texts = [];
        foreach ($products as $product) {
            $category = $categories[$product['categoryId']] ?? null;
            $words = [
                $product['name'], $product['modelNumber'], $brands[$product['brandId'] ?? ''] ?? null,
                $category['name'] ?? null, $category['parent'] ?? null, ...($variants[$product['id']] ?? []),
            ];
            $texts[$product['id']] = mb_strtolower(implode(' ', array_filter($words, is_string(...))));
        }

        return $texts;
    }

    /** @param non-empty-list<string> $values */
    private static function marks(array $values): string
    {
        return implode(', ', array_fill(0, count($values), '?'));
    }
}
