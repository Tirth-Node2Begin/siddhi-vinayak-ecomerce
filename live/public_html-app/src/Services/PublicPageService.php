<?php

declare(strict_types=1);

namespace App\Services;

use App\Support\Db;

/**
 * The addresses /product/<slug>/, /category/<slug>/ and /brand/<slug>/ (backend.md §7.16).
 * They all use one built page per kind; here it gets its real title and description, for search engines and shared links.
 * It always answers as for a visitor, so a trade price can't end up in a page.
 */
final class PublicPageService
{
    private const FIND = [
        'product' => 'SELECT id, slug, name, shortDescription AS description FROM products WHERE isPublished = 1 AND archivedAt IS NULL',
        'category' => 'SELECT id, slug, name, description FROM categories WHERE isActive = 1',
        'brand' => 'SELECT id, slug, name, NULL AS description FROM brands WHERE isActive = 1',
    ];

    /**
     * @param string $origin https://siddhivinayak.cloud
     * @param string $siteFolder where the built pages are: public_html
     */
    public function __construct(private readonly Db $db, private readonly string $origin, private readonly string $siteFolder)
    {
    }

    /** @return array{status: int, location?: string, html?: string} */
    public function answer(string $path): array
    {
        if (!preg_match('#^/(product|category|brand)/([^/]+)(/?)$#D', $path, $match)) {
            return $this->notFound();
        }
        [, $kind, $slug, $slash] = $match;
        $row = $this->db->one(self::FIND[$kind] . ' AND slug = ?', [$slug]);
        if ($row === null) {
            $id = $this->db->value('SELECT entityId FROM slug_redirects WHERE entity = ? AND oldSlug = ?', [strtoupper($kind), $slug]);
            $row = $id === null ? null : $this->db->one(self::FIND[$kind] . ' AND id = ?', [$id]);
        }
        if ($row === null) {
            return $this->notFound();
        }
        $address = "/$kind/{$row['slug']}/";
        // an old name, other capitals, or no slash at the end: one page has one address
        if ($row['slug'] !== $slug || $slash === '') {
            return ['status' => 308, 'location' => $address];
        }

        $escape = fn (string $text) => htmlspecialchars($text, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        $head = "<title>{$escape($row['name'])} | Siddhi Vinayak Power Solutions</title>"
            . ($row['description'] === null ? '' : "<meta name=\"description\" content=\"{$escape($row['description'])}\"/>")
            . "<link rel=\"canonical\" href=\"{$escape($this->origin . $address)}\"/>";
        $page = $this->builtPage("$kind/index.html");
        $page = preg_replace('#<meta name="description"[^>]*>|<link rel="canonical"[^>]*>#', '', $page) ?? $page;

        // a function, because names may contain "$1"
        return ['status' => 200, 'html' => preg_replace_callback('#<title>.*?</title>#s', fn () => $head, $page, 1) ?? $page];
    }

    /** @return array{status: int, html: string} */
    private function notFound(): array
    {
        return ['status' => 404, 'html' => $this->builtPage('404.html')];
    }

    private function builtPage(string $file): string
    {
        return (string) file_get_contents("$this->siteFolder/$file");
    }
}
