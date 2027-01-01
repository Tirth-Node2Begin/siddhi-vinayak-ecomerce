<?php

declare(strict_types=1);

namespace Tests\Http;

use App\Services\PublicPageService;
use App\Support\Uuid;

final class PublicPageTest extends ApiTestCase
{
    public function testAProductAddress(): void
    {
        mkdir("$this->folder/product");
        file_put_contents("$this->folder/product/index.html", '<head><title>Product</title><meta name="description" content="old"/></head><p>shell</p>');
        file_put_contents("$this->folder/404.html", 'not here');
        $pages = new PublicPageService($this->db, 'https://shop.example', $this->folder);

        $id = Uuid::v7();
        $slug = "lamp-$id";
        $this->db->insert('products', [
            'id' => $id, 'name' => 'Lamp <b> $1 & "Co"', 'slug' => $slug, 'shortDescription' => 'Bright & cheap',
            'brandId' => $this->db->value('SELECT id FROM brands LIMIT 1'), 'categoryId' => $this->db->value('SELECT id FROM categories LIMIT 1'),
            'hsnCode' => '9405', 'gstRateBp' => 1800, 'unit' => 'PIECE', 'searchText' => 'lamp',
        ]);
        $this->db->insert('slug_redirects', ['id' => Uuid::v7(), 'entity' => 'PRODUCT', 'oldSlug' => "old-$slug", 'entityId' => $id]);

        // not on the website yet: neither the page nor its old name shows that it exists
        self::assertSame(['status' => 404, 'html' => 'not here'], $pages->answer("/product/$slug/"));
        self::assertSame(404, $pages->answer("/product/old-$slug/")['status']);

        $this->db->run('UPDATE products SET isPublished = 1 WHERE id = ?', [$id]);
        $page = $pages->answer("/product/$slug/");
        self::assertSame(200, $page['status']);
        self::assertSame(
            '<head><title>Lamp &lt;b&gt; $1 &amp; &quot;Co&quot; | Siddhi Vinayak Power Solutions</title><meta name="description" content="Bright &amp; cheap"/>'
            . "<link rel=\"canonical\" href=\"https://shop.example/product/$slug/\"/></head><p>shell</p>",
            $page['html'],
        );

        foreach (["/product/old-$slug/", "/product/$slug", '/product/' . strtoupper($slug) . '/'] as $other) {
            self::assertSame(['status' => 308, 'location' => "/product/$slug/"], $pages->answer($other), $other);
        }
        foreach (['/product/none/', '/product/', '/product/a/b/', "/category/$slug/", "/product/$slug/x"] as $missing) {
            self::assertSame(404, $pages->answer($missing)['status'], $missing);
        }

        $this->db->run('UPDATE products SET archivedAt = createdAt WHERE id = ?', [$id]);
        self::assertSame(404, $pages->answer("/product/$slug/")['status']);
    }

    /** Brands are no longer in the CRM, but their rows and addresses stay. */
    public function testABrandAddress(): void
    {
        mkdir("$this->folder/brand");
        file_put_contents("$this->folder/brand/index.html", '<title>x</title>');
        file_put_contents("$this->folder/404.html", 'not here');
        $pages = new PublicPageService($this->db, 'https://shop.example', $this->folder);

        $id = Uuid::v7();
        $this->db->insert('brands', ['id' => $id, 'name' => "Brand $id", 'slug' => "brand-$id"]);
        $this->db->insert('slug_redirects', ['id' => Uuid::v7(), 'entity' => 'BRAND', 'oldSlug' => "old-$id", 'entityId' => $id]);
        self::assertSame(200, $pages->answer("/brand/brand-$id/")['status']);
        self::assertSame(['status' => 308, 'location' => "/brand/brand-$id/"], $pages->answer("/brand/old-$id/"));
        $this->db->run('UPDATE brands SET isActive = 0 WHERE id = ?', [$id]);
        self::assertSame(404, $pages->answer("/brand/brand-$id/")['status']);
    }
}
