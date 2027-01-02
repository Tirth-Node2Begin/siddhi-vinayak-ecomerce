<?php

declare(strict_types=1);

namespace App\Services;

use App\Support\Clock;
use App\Support\Db;
use App\Support\Gstin;
use App\Support\Log;

/** What everyone may see of the catalogue (backend.md §8.4). Every column is named here. Never reuse a staff response. */
final class StoreCatalogue
{
    /** What the product at the top of the home page can be: settings.website.heroProduct. */
    public const HERO_PRODUCTS = ['NEWEST', ...self::BEST_SELLERS];
    /** From the shortest time to all time: without sales in one, the next one counts. */
    private const BEST_SELLERS = ['BEST_SELLER_DAY', 'BEST_SELLER_WEEK', 'BEST_SELLER_MONTH', 'BEST_SELLER'];

    public function __construct(private readonly Db $db, private readonly Log $log)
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
        // a product for a quote needs no price, and one that the CRM has must not get out
        $buyable = "v.isActive = 1 AND (p.sellingMode = 'REQUEST_QUOTE' OR v.customerPricePaise IS NOT NULL)";
        $price = fn (string $column): string => "IF(p.sellingMode = 'BUY_ONLINE', v.$column, NULL) AS $column";
        $products = $this->db->all(
            "SELECT p.id, p.name, p.slug, p.modelNumber, p.shortDescription, p.description, p.unit, p.gstRateBp,
                    p.sellingMode, p.leadTime, p.publishedAt, p.isFeatured, COALESCE(b.slug, '') AS brandSlug,
                    c.slug AS categorySlug, u.storageKey AS datasheet
             $from LEFT JOIN uploads u ON u.id = p.datasheetUploadId WHERE $visible AND EXISTS (SELECT 1 FROM product_variants v WHERE v.productId = p.id AND $buyable)
             ORDER BY p.publishedAt DESC, p.id DESC"
        );
        $variants = $this->db->all(
            "SELECT v.productId, v.id, v.sku, v.label, v.options, {$price('mrpPaise')}, {$price('customerPricePaise')},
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
            $product['datasheet'] = $product['datasheet'] === null ? null : "/media/{$product['datasheet']}";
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
        $shown = array_filter($byId, fn (array $p) => $p['variants'] && $p['gallery']);
        $company = SettingsService::read($this->db, 'company');
        $address = $company['address'];

        return [
            'categories' => $categories,
            'brands' => $brands,
            'products' => array_values($shown),
            'hero' => $this->hero($shown),
            'customerDisplay' => SettingsService::read($this->db, 'pricing')['customerDisplay'],
            // named one by one: the bank details are in there too
            'company' => [
                'name' => $company['legalName'],
                'phone' => $company['phone'],
                'email' => $company['email'],
                'address' => implode(', ', array_filter([$address['line1'], $address['line2'], $address['city']]))
                    . ', ' . (Gstin::STATES[$company['stateCode']] ?? '') . " {$address['pincode']}",
            ],
        ];
    }

    /**
     * The product at the top of the home page, as staff chose under Settings, Website. One that is sold out is passed over.
     *
     * @param array<string, array<string, mixed>> $shown the public products by ID, newest first
     * @return array{slug: string, reason: value-of<self::HERO_PRODUCTS>}|null the reason is the one that really applied
     */
    private function hero(array $shown): ?array
    {
        $ready = array_filter($shown, fn (array $p) => $p['sellingMode'] === 'REQUEST_QUOTE' || max(array_column($p['variants'], 'stockOnHand')) > 0);
        $start = array_search(SettingsService::read($this->db, 'website')['heroProduct'], self::BEST_SELLERS, true);
        if ($start !== false && $ready !== []) {
            try {
                foreach (array_slice(self::BEST_SELLERS, $start) as $reason) {
                    foreach ($this->bestSellers($reason) as $id) {
                        if (isset($ready[$id])) {
                            return ['slug' => $ready[$id]['slug'], 'reason' => $reason];
                        }
                    }
                }
            } catch (\PDOException $error) {
                // a server where sv_store may not read the orders yet (database.md §7.1) must not lose the whole shop
                $this->log->error($error, 'hero');
            }
        }
        $newest = reset($ready) ?: reset($shown);

        return $newest ? ['slug' => $newest['slug'], 'reason' => 'NEWEST'] : null;
    }

    /**
     * By the number of orders a product is in: 90 m of cable is not more of a sale than one panel.
     * shortcut: counts on every page view, move it to a table that a cron job fills when there are tens of thousands of orders.
     *
     * @return list<string> product IDs, the most sold first
     */
    private function bestSellers(string $reason): array
    {
        $since = match ($reason) {
            'BEST_SELLER_DAY' => '-1 day',
            'BEST_SELLER_WEEK' => '-7 days',
            'BEST_SELLER_MONTH' => '-30 days',
            'BEST_SELLER' => null,
        };

        return array_column($this->db->all(
            "SELECT v.productId FROM orders o JOIN order_items i ON i.orderId = o.id
             JOIN product_variants v ON v.id = i.variantId JOIN products p ON p.id = v.productId
             WHERE o.status NOT IN ('AWAITING_PAYMENT', 'CANCELLED') AND i.returnedQuantity < i.quantity" . ($since === null ? '' : ' AND o.placedAt >= ?') . '
             GROUP BY v.productId, p.publishedAt ORDER BY COUNT(DISTINCT o.id) DESC, p.publishedAt DESC, v.productId',
            $since === null ? [] : [Clock::now()->modify($since)],
        ), 'productId');
    }
}
