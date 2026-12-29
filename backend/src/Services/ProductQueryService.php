<?php

declare(strict_types=1);

namespace App\Services;

use App\Auth\StaffActor;
use App\Http\AppError;
use App\Support\Clock;
use App\Support\Db;

/** What the CRM reads of the catalogue (backend.md §8.8). ProductService makes the changes. */
final class ProductQueryService
{
    private const SORTS = [
        'updatedAt:desc' => 'p.updatedAt DESC, p.id DESC',
        'updatedAt:asc' => 'p.updatedAt, p.id',
        'name:asc' => 'p.name, p.id',
        'name:desc' => 'p.name DESC, p.id DESC',
    ];
    private const STATES = [
        'draft' => 'p.archivedAt IS NULL AND p.isPublished = 0',
        'published' => 'p.archivedAt IS NULL AND p.isPublished = 1',
        'archived' => 'p.archivedAt IS NOT NULL',
    ];

    public function __construct(private readonly Db $db)
    {
    }

    /**
     * @param array{q: ?string, category: ?string, brand: ?string, state: ?string, sort: string, page: int, pageSize: int} $query
     * @return array{items: list<array<string, mixed>>, page: int, pageSize: int, total: int}
     */
    public function list(StaffActor $actor, array $query): array
    {
        $actor->assertCan('catalog.view');
        $where = [self::STATES[$query['state'] ?? ''] ?? 'p.archivedAt IS NULL'];
        $params = [];
        foreach (preg_split('/\s+/u', $query['q'] ?? '', flags: PREG_SPLIT_NO_EMPTY) ?: [] as $word) {
            $where[] = 'p.searchText LIKE ?';
            $params[] = '%' . addcslashes(mb_strtolower($word), '%_\\') . '%';
        }
        if ($query['category'] !== null) {
            $where[] = '(c.id = ? OR c.parentId = ?)';
            array_push($params, $query['category'], $query['category']);
        }
        if ($query['brand'] !== null) {
            $where[] = 'p.brandId = ?';
            $params[] = $query['brand'];
        }
        $from = 'FROM products p JOIN categories c ON c.id = p.categoryId JOIN brands b ON b.id = p.brandId WHERE ' . implode(' AND ', $where);

        $rows = $this->db->all(
            "SELECT p.id, p.name, p.modelNumber, p.isPublished, p.archivedAt, p.updatedAt, b.name AS brandName, c.name AS categoryName,
                (SELECT u.storageKey FROM product_images i JOIN uploads u ON u.id = i.uploadId
                    WHERE i.productId = p.id ORDER BY i.sortOrder, i.id LIMIT 1) AS photo,
                (SELECT COUNT(*) FROM product_variants v WHERE v.productId = p.id) AS variantCount
             $from ORDER BY " . self::SORTS[$query['sort']] . ' LIMIT ? OFFSET ?',
            [...$params, $query['pageSize'], ($query['page'] - 1) * $query['pageSize']],
        );

        return [
            'items' => array_map(fn (array $row) => [
                'id' => $row['id'],
                'name' => $row['name'],
                'modelNumber' => $row['modelNumber'],
                'brandName' => $row['brandName'],
                'categoryName' => $row['categoryName'],
                'photoUrl' => $row['photo'] === null ? null : "/media/{$row['photo']}",
                'variantCount' => $row['variantCount'],
                'state' => self::state($row),
                'updatedAt' => Clock::toApi($row['updatedAt']),
            ], $rows),
            'page' => $query['page'],
            'pageSize' => $query['pageSize'],
            'total' => $this->db->value("SELECT COUNT(*) $from", $params),
        ];
    }

    /** @return array<string, mixed> */
    public function detail(StaffActor $actor, string $id): array
    {
        $actor->assertCan('catalog.view');
        $row = $this->db->one(
            'SELECT p.*, b.name AS brandName, c.name AS categoryName, s.name AS updatedBy, u.storageKey, u.originalName
             FROM products p JOIN brands b ON b.id = p.brandId JOIN categories c ON c.id = p.categoryId
             LEFT JOIN staff s ON s.id = p.updatedById LEFT JOIN uploads u ON u.id = p.datasheetUploadId
             WHERE p.id = ?',
            [$id],
        ) ?? throw AppError::notFound();
        $images = $this->db->all(
            'SELECT i.uploadId, u.storageKey, i.alt, i.variantId FROM product_images i JOIN uploads u ON u.id = i.uploadId
             WHERE i.productId = ? ORDER BY i.sortOrder, i.id',
            [$id],
        );
        $variants = $this->db->all('SELECT * FROM product_variants WHERE productId = ? ORDER BY sortOrder, sku', [$id]);
        $showCost = $actor->can('cost_price.view');
        $pick = fn (array $values, string ...$keys): array => array_replace(array_flip($keys), array_intersect_key($values, array_flip($keys)));

        return [
            ...$pick($row, 'id', 'version', 'name', 'slug', 'brandId', 'brandName', 'categoryId', 'categoryName', 'modelNumber',
                'shortDescription', 'description', 'hsnCode', 'gstRateBp', 'unit'),
            'state' => self::state($row),
            'publishedAt' => Clock::toApi($row['publishedAt']),
            'createdAt' => Clock::toApi($row['createdAt']),
            'updatedAt' => Clock::toApi($row['updatedAt']),
            'updatedBy' => $row['updatedBy'],
            'datasheet' => $row['datasheetUploadId'] === null ? null : [
                'uploadId' => $row['datasheetUploadId'], 'url' => "/media/{$row['storageKey']}", 'name' => $row['originalName'],
            ],
            'images' => array_map(fn (array $image) => [
                'uploadId' => $image['uploadId'], 'url' => "/media/{$image['storageKey']}", 'alt' => $image['alt'], 'variantId' => $image['variantId'],
            ], $images),
            'specs' => $this->db->all('SELECT name, value FROM product_specs WHERE productId = ? ORDER BY sortOrder, id', [$id]),
            'variants' => array_map(fn (array $variant) => [
                ...$pick($variant, 'id', 'version', 'sku', 'label'),
                'options' => self::options($variant['options']),
                ...$pick($variant, 'mrpPaise', 'customerPricePaise', 'retailerPricePaise'),
                ...($showCost ? $pick($variant, 'costPricePaise') : []),
                ...$pick($variant, 'stockOnHand', 'lowStockLevel'),
                'isActive' => (bool) $variant['isActive'],
                'sortOrder' => $variant['sortOrder'],
            ], $variants),
        ];
    }

    /** @return array{items: list<array<string, mixed>>} two levels; a parent counts the products of its subcategories too */
    public function categories(StaffActor $actor): array
    {
        $actor->assertCan('catalog.view');
        $roots = [];
        $children = [];
        foreach ($this->withCounts('categories', 'categoryId', 'imageUploadId') as $row) {
            $category = [
                'id' => $row['id'],
                'parentId' => $row['parentId'],
                'name' => $row['name'],
                'slug' => $row['slug'],
                'description' => $row['description'],
                'sortOrder' => $row['sortOrder'],
                'isActive' => (bool) $row['isActive'],
                'image' => self::picture($row['imageUploadId'], $row['storageKey']),
                'productCount' => $row['productCount'],
                'archivedCount' => $row['archivedCount'],
                'updatedAt' => Clock::toApi($row['updatedAt']),
            ];
            if ($row['parentId'] === null) {
                $roots[] = $category;
            } else {
                $children[$row['parentId']][] = $category;
            }
        }
        foreach ($roots as &$root) {
            $root['children'] = $children[$root['id']] ?? [];
            foreach (['productCount', 'archivedCount'] as $count) {
                $root[$count] += array_sum(array_column($root['children'], $count));
            }
        }

        return ['items' => $roots];
    }

    /** @return array{items: list<array<string, mixed>>} */
    public function brands(StaffActor $actor): array
    {
        $actor->assertCan('catalog.view');

        return ['items' => array_map(fn (array $row) => [
            'id' => $row['id'],
            'name' => $row['name'],
            'slug' => $row['slug'],
            'isActive' => (bool) $row['isActive'],
            'logo' => self::picture($row['logoUploadId'], $row['storageKey']),
            'productCount' => $row['productCount'],
            'archivedCount' => $row['archivedCount'],
            'updatedAt' => Clock::toApi($row['updatedAt']),
        ], $this->withCounts('brands', 'brandId', 'logoUploadId'))];
    }

    /**
     * productCount leaves archived products out, like the product list without a state.
     *
     * @return list<array<string, mixed>>
     */
    private function withCounts(string $table, string $productColumn, string $uploadColumn): array
    {
        return $this->db->all(
            "SELECT t.*, u.storageKey, COALESCE(n.total - n.archived, 0) AS productCount, COALESCE(n.archived, 0) AS archivedCount
             FROM $table t LEFT JOIN uploads u ON u.id = t.$uploadColumn
             LEFT JOIN (SELECT $productColumn AS id, COUNT(*) AS total, COUNT(archivedAt) AS archived FROM products GROUP BY $productColumn) n ON n.id = t.id
             ORDER BY t.sortOrder, t.name, t.id",
        );
    }

    /** @return array{uploadId: string, url: string}|null */
    private static function picture(?string $uploadId, ?string $storageKey): ?array
    {
        return $uploadId === null ? null : ['uploadId' => $uploadId, 'url' => "/media/$storageKey"];
    }

    /** @return array{items: list<int>} */
    public function gstRates(StaffActor $actor): array
    {
        $actor->assertCan('catalog.view');

        return ['items' => self::allowedGstRates($this->db)];
    }

    /** @return list<int> basis points */
    public static function allowedGstRates(Db $db): array
    {
        $saved = json_decode((string) $db->value("SELECT value FROM settings WHERE `key` = 'pricing'"), true);

        // the default of seed.php, for a shop whose saved settings are older than this field (backend.md §7.14)
        return $saved['allowedGstRatesBp'] ?? [0, 500, 1800, 4000];
    }

    /** @param array<string, mixed> $product with isPublished and archivedAt */
    public static function state(array $product): string
    {
        return $product['archivedAt'] !== null ? 'archived' : ($product['isPublished'] ? 'published' : 'draft');
    }

    /** @return list<array{name: string, value: string}> from the JSON object in the table */
    public static function options(string $json): array
    {
        $pairs = [];
        foreach (json_decode($json, true) as $name => $value) {
            // PHP makes a number of a name like "100"
            $pairs[] = ['name' => (string) $name, 'value' => $value];
        }

        return $pairs;
    }
}
