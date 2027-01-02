<?php

declare(strict_types=1);

namespace App\Services;

/**
 * All products share one built page. Here it gets the product's own title, description and facts, for search engines and
 * shared links (backend.md §16). It only knows what the public catalogue holds, so nothing private can end up in a page.
 */
final class StorePageService
{
    /** @param string $origin the website's address, without a slash at the end */
    public function __construct(private readonly string $origin)
    {
    }

    /**
     * @param array<string, mixed> $catalogue the answer of StoreCatalogue::read()
     * @return string|null null when the shop doesn't have this product
     */
    public function product(string $page, string $slug, array $catalogue): ?string
    {
        $found = array_values(array_filter($catalogue['products'], fn (array $p) => $p['slug'] === $slug))[0] ?? null;
        if ($found === null) {
            return null;
        }
        $brands = array_column($catalogue['brands'], 'name', 'slug');
        $categories = array_column($catalogue['categories'], 'name', 'slug');
        $brand = $brands[$found['brandSlug'] ?? ''] ?? null;
        $title = ($brand === null || str_starts_with(mb_strtolower($found['name']), mb_strtolower($brand)) ? '' : "$brand ")
            . $found['name'] . ' | Siddhi Vinayak Power Solutions';
        $description = (string) $found['shortDescription'];
        // No offers in here until the client's real prices are in the CRM: search engines would show the sample ones.
        $facts = array_filter([
            '@context' => 'https://schema.org',
            '@type' => 'Product',
            'name' => $found['name'],
            'description' => $description,
            'category' => $categories[$found['categorySlug']] ?? '',
            'brand' => $brand === null ? null : ['@type' => 'Brand', 'name' => $brand],
            'model' => $found['modelNumber'],
        ]);

        $escape = fn (string $text) => htmlspecialchars($text, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        $head = "<title>{$escape($title)}</title>"
            . ($description === '' ? '' : "<meta name=\"description\" content=\"{$escape($description)}\"/>")
            . '<link rel="canonical" href="' . $escape($this->origin . '/product/' . rawurlencode($slug)) . '"/>'
            // JSON_HEX_TAG: a name with </script> in it can't end the block
            . '<script type="application/ld+json">' . json_encode($facts, JSON_HEX_TAG | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR) . '</script>';
        $page = preg_replace('#<meta name="description"[^>]*>#', '', $page) ?? $page;

        // a function, because names may contain "$1"
        return preg_replace_callback('#<title>.*?</title>#s', fn () => $head, $page, 1) ?? $page;
    }
}
