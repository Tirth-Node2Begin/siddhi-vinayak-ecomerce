<?php

declare(strict_types=1);

namespace App\Services;

use App\Support\Db;

/** The local shop has guest buyers only. Never reuse a staff product response here. */
final class StoreCatalogue
{
    public function __construct(private readonly Db $db)
    {
    }

    /** @return array<string, mixed> */
    public function read(): array
    {
        $categories = $this->db->all(
            "SELECT c.slug, c.name, COALESCE(c.description, '') AS blurb, parent.slug AS parentSlug, u.storageKey
             FROM categories c LEFT JOIN categories parent ON parent.id = c.parentId
             LEFT JOIN uploads u ON u.id = c.imageUploadId
             WHERE c.isActive = 1 ORDER BY c.sortOrder, c.name, c.id"
        );
        $brands = $this->db->all('SELECT slug, name FROM brands WHERE isActive = 1 ORDER BY sortOrder, name, id');

        // Restrict each collection to the same public products. A sold-out item still has a page.
        $from = 'FROM products p LEFT JOIN brands b ON b.id = p.brandId JOIN categories c ON c.id = p.categoryId';
        $visible = 'p.isPublished = 1 AND p.archivedAt IS NULL';
        $buyable = 'v.isActive = 1 AND v.customerPricePaise IS NOT NULL';
        $products = $this->db->all(
            "SELECT p.id, p.name, p.slug, p.modelNumber, p.shortDescription, p.description, p.unit, p.gstRateBp,
                    p.publishedAt, p.isFeatured, COALESCE(b.slug, '') AS brandSlug, c.slug AS categorySlug
             $from WHERE $visible AND EXISTS (SELECT 1 FROM product_variants v WHERE v.productId = p.id AND $buyable)
             ORDER BY p.publishedAt DESC, p.id DESC"
        );
        $variants = $this->db->all(
            "SELECT v.productId, v.id, v.sku, v.label, v.options, v.mrpPaise, v.customerPricePaise,
                    v.stockOnHand, v.lowStockLevel
             $from JOIN product_variants v ON v.productId = p.id
             WHERE $visible AND $buyable ORDER BY v.productId, v.sortOrder, v.sku"
        );
        $images = $this->db->all(
            "SELECT i.productId, u.storageKey, i.alt
             $from JOIN product_images i ON i.productId = p.id JOIN uploads u ON u.id = i.uploadId
             LEFT JOIN product_variants v ON v.id = i.variantId
             WHERE $visible AND (i.variantId IS NULL OR ($buyable AND v.productId = p.id))
             ORDER BY i.productId, i.sortOrder, i.id"
        );
        $specs = $this->db->all(
            "SELECT s.productId, s.name, s.value $from JOIN product_specs s ON s.productId = p.id
             WHERE $visible ORDER BY s.productId, s.sortOrder, s.id"
        );

        $byId = [];
        foreach ($products as $product) {
            $byId[$product['id']] = $product + ['variants' => [], 'gallery' => [], 'specs' => []];
        }
        foreach ($variants as $variant) {
            $id = $variant['productId'];
            if (isset($byId[$id])) {
                unset($variant['productId']);
                $variant['options'] = json_decode($variant['options'], false, flags: JSON_THROW_ON_ERROR);
                $byId[$id]['variants'][] = $variant;
            }
        }
        foreach ($images as $image) {
            $id = $image['productId'];
            if (isset($byId[$id])) {
                $byId[$id]['gallery'][] = [
                    'src' => '/media/' . str_replace('.webp', '-960.webp', $image['storageKey']),
                    'alt' => $image['alt'] ?: $byId[$id]['name'],
                ];
            }
        }
        foreach ($specs as $spec) {
            $id = $spec['productId'];
            if (isset($byId[$id])) {
                $byId[$id]['specs'][] = ['name' => $spec['name'], 'value' => $spec['value']];
            }
        }
        return [
            'categories' => $categories,
            'brands' => $brands,
            'products' => array_values(array_filter($byId, fn (array $p) => $p['variants'] && $p['gallery'])),
            'customerDisplay' => SettingsService::read($this->db, 'pricing')['customerDisplay'],
        ];
    }
}
