<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Services\StorePageService;
use PHPUnit\Framework\TestCase;

final class StorePageServiceTest extends TestCase
{
    private const PAGE = '<html><head><title>Product | Shop</title><meta name="description" content="Old"/></head><body></body></html>';

    /** @param array<string, mixed> $product */
    private function page(array $product, string $slug = 'led-light'): ?string
    {
        return (new StorePageService('https://shop.example'))->product(self::PAGE, $slug, [
            'products' => [$product + ['slug' => 'led-light', 'name' => 'LED Light', 'brandSlug' => 'acme', 'categorySlug' => 'lights', 'modelNumber' => null, 'shortDescription' => 'Bright & small']],
            'brands' => [['slug' => 'acme', 'name' => 'Acme']],
            'categories' => [['slug' => 'lights', 'name' => 'Lights']],
        ]);
    }

    public function testFillsInTheProduct(): void
    {
        $page = (string) $this->page([]);
        self::assertStringContainsString('<title>Acme LED Light | Siddhi Vinayak Power Solutions</title>', $page);
        self::assertStringContainsString('content="Bright &amp; small"', $page);
        self::assertStringContainsString('href="https://shop.example/product/led-light"', $page);
        self::assertStringNotContainsString('content="Old"', $page);
    }

    public function testDoesNotSayTheBrandTwice(): void
    {
        self::assertStringContainsString('<title>Acme Lamp | ', (string) $this->page(['name' => 'Acme Lamp']));
    }

    public function testANameCanNotBreakOutOfThePage(): void
    {
        $page = (string) $this->page(['name' => '</script><script>alert(1)</script> $1']);
        self::assertStringNotContainsString('<script>alert', $page);
        self::assertStringContainsString(' $1 | ', $page);
    }

    public function testAnUnknownProductHasNoPage(): void
    {
        self::assertNull($this->page([], 'other'));
    }
}
