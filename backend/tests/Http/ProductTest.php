<?php

declare(strict_types=1);

namespace Tests\Http;

use App\Http\Response;
use App\Support\Clock;
use App\Support\Uuid;
use PHPUnit\Framework\Attributes\DataProvider;

/** Products and variants in the CRM (backend.md §8.8). Each test uses names and SKUs of its own. */
final class ProductTest extends ApiTestCase
{
    private const SERVER = 'http://127.0.0.1:8082';
    private const MANAGER = ['catalog.view', 'catalog.edit', 'prices.edit'];
    private const PRICES = ['mrpPaise' => 130000, 'customerPricePaise' => 100000, 'retailerPricePaise' => 90000];

    /** Makes every name, slug and SKU of a test its own */
    private string $tag;
    /** @var array{id: string, roleId: string, cookies: array<string, string>} */
    private array $manager;

    protected function setUp(): void
    {
        parent::setUp();
        $this->tag = bin2hex(random_bytes(5));
        $this->manager = $this->staff(self::MANAGER);
    }

    public function testTheStreetLightFromDraftToWebsite(): void
    {
        $clerk = $this->staff(['catalog.view', 'catalog.edit'], ['name' => 'Test Clerk']);
        $id = $this->product($clerk);
        $first = $this->ok('POST', "/crm/products/$id/variants", $this->variantBody('70-57'), $clerk);
        $second = $this->ok('POST', "/crm/products/$id/variants", $this->variantBody('100-40', [
            'label' => '100 W · 4000 K',
            'options' => [['name' => 'Wattage', 'value' => '100 W'], ['name' => 'Colour temperature', 'value' => '4000 K']],
        ]), $clerk);
        self::assertSame(1, $second['version']);
        $photo = $this->file($clerk);
        $this->ok('PUT', "/crm/products/$id/images", ['version' => 1, 'images' => [['uploadId' => $photo, 'alt' => 'Front', 'variantId' => $second['id']]]], $clerk);
        $this->ok('PUT', "/crm/products/$id/specs", ['version' => 2, 'specs' => [['name' => 'IP rating', 'value' => 'IP65'], ['name' => 'Beam angle', 'value' => '120°']]], $clerk);

        // the manager finds it by the second SKU, in small letters, and sees what is missing
        $found = $this->ok('GET', '/crm/products?q=' . strtolower($this->sku('100-40')));
        self::assertSame([1, $id, 2, 'draft', 'Street lights', 'TSL-2'], [
            $found['total'], ...array_map(fn ($key) => $found['items'][0][$key], ['id', 'variantCount', 'state', 'categoryName', 'modelNumber']),
        ]);
        self::assertStringStartsWith('/media/', $found['items'][0]['photoUrl']);
        $error = $this->refused('PUBLISH_CHECK_FAILED', 'POST', "/crm/products/$id/publish", ['version' => 3]);
        self::assertSame(["prices:{$this->sku('70-57')}", "prices:{$this->sku('100-40')}"], $error['missing']);

        self::assertSame(2, $this->ok('PATCH', "/crm/variants/{$first['id']}/prices", ['version' => 1] + self::PRICES)['version']);
        $this->ok('PATCH', "/crm/variants/{$second['id']}/prices", ['version' => 1, 'mrpPaise' => null, 'customerPricePaise' => 150000, 'retailerPricePaise' => 135000]);
        self::assertSame(['id' => $id, 'version' => 4], $this->ok('POST', "/crm/products/$id/publish", ['version' => 3]));

        $product = $this->detail($id);
        self::assertSame(['published', 4, 'Test Staff'], [$product['state'], $product['version'], $product['updatedBy']]);
        self::assertNotNull($product['publishedAt']);
        self::assertSame([['uploadId' => $photo, 'url' => $product['images'][0]['url'], 'alt' => 'Front', 'variantId' => $second['id']]], $product['images']);
        self::assertSame(['IP rating', 'Beam angle'], array_column($product['specs'], 'name'));
        self::assertSame([$this->sku('70-57'), $this->sku('100-40')], array_column($product['variants'], 'sku'));
        self::assertSame([0, 0], array_column($product['variants'], 'stockOnHand')); // no stock is no obstacle
        self::assertSame([['name' => 'Wattage', 'value' => '100 W'], ['name' => 'Colour temperature', 'value' => '4000 K']], $product['variants'][1]['options']);
        self::assertSame([null, 150000, 135000], [$product['variants'][1]['mrpPaise'], $product['variants'][1]['customerPricePaise'], $product['variants'][1]['retailerPricePaise']]);

        self::assertSame(
            ['product.created', 'product.updated', 'product.updated', 'product.published'],
            array_column($this->audit($id), 'action'),
        );
        $rows = $this->audit($first['id']);
        self::assertSame(['variant.created', 'variant.prices_changed'], array_column($rows, 'action'));
        self::assertEquals(self::PRICES, json_decode($rows[1]['after'], true));
    }

    public function testEveryMissingThingIsNamed(): void
    {
        $id = $this->product();
        self::assertSame(['photo', 'variants'], $this->refused('PUBLISH_CHECK_FAILED', 'POST', "/crm/products/$id/publish", ['version' => 1])['missing']);
        $this->ok('POST', "/crm/products/$id/variants", $this->variantBody('off', ['isActive' => false]));
        self::assertSame(['photo', 'variants'], $this->refused('PUBLISH_CHECK_FAILED', 'POST', "/crm/products/$id/publish", ['version' => 1])['missing']);
        $this->ok('POST', "/crm/products/$id/variants", $this->variantBody('on'));
        self::assertSame(['photo', "prices:{$this->sku('on')}"], $this->refused('PUBLISH_CHECK_FAILED', 'POST', "/crm/products/$id/publish", ['version' => 1])['missing']);
        self::assertSame('draft', $this->detail($id)['state']);
    }

    public function testAPublishedProductStaysComplete(): void
    {
        [$id, $variant] = $this->published();
        $before = $this->detail($id);
        $rows = count($this->audit($id)) + count($this->audit($variant));
        $blocked = [
            ['PUT', "/crm/products/$id/images", ['version' => 3, 'images' => []], ['photo']],
            ['PATCH', "/crm/variants/$variant", ['version' => 1, 'isActive' => false], ['variants']],
            ['PATCH', "/crm/variants/$variant/prices", ['version' => 1, 'mrpPaise' => null, 'customerPricePaise' => null, 'retailerPricePaise' => null], ["prices:{$this->sku('A')}"]],
            ['POST', "/crm/products/$id/variants", $this->variantBody('B'), ["prices:{$this->sku('B')}"]],
        ];
        foreach ($blocked as [$method, $path, $body, $missing]) {
            $error = $this->refused('PUBLISH_CHECK_FAILED', $method, $path, $body);
            self::assertSame($missing, $error['missing']);
            self::assertStringContainsString('Unpublish it first', $error['message']);
        }
        // nothing of it was saved, not even in the log
        self::assertSame($before, $this->detail($id));
        self::assertSame($rows, count($this->audit($id)) + count($this->audit($variant)));
        self::assertSame('ATTACHED', $this->db->value('SELECT status FROM uploads WHERE id = ?', [$before['images'][0]['uploadId']]));

        $this->ok('POST', "/crm/products/$id/variants", $this->variantBody('B') + self::PRICES);
        $this->ok('POST', "/crm/products/$id/unpublish", ['version' => 3]);
        $this->ok('PUT', "/crm/products/$id/images", ['version' => 4, 'images' => []]);
        $after = $this->detail($id);
        self::assertSame(['draft', $before['publishedAt']], [$after['state'], $after['publishedAt']]);
    }

    public function testArchiveAndRestore(): void
    {
        [$id, $variant] = $this->published();
        $this->refused('INVALID_STATUS_TRANSITION', 'POST', "/crm/products/$id/publish", ['version' => 3]);
        $this->refused('INVALID_STATUS_TRANSITION', 'POST', "/crm/products/$id/restore", ['version' => 3]);
        $this->ok('POST', "/crm/products/$id/archive", ['version' => 3]);
        self::assertSame(0, $this->db->value('SELECT isPublished FROM products WHERE id = ?', [$id]));
        self::assertSame(0, $this->ok('GET', "/crm/products?q=$this->tag")['total']);
        self::assertSame(1, $this->ok('GET', "/crm/products?q=$this->tag&state=archived")['total']);

        foreach ([
            ['PATCH', "/crm/products/$id", ['version' => 4, 'name' => 'X']],
            ['PUT', "/crm/products/$id/images", ['version' => 4, 'images' => []]],
            ['PUT', "/crm/products/$id/specs", ['version' => 4, 'specs' => []]],
            ['POST', "/crm/products/$id/publish", ['version' => 4]],
            ['POST', "/crm/products/$id/unpublish", ['version' => 4]],
            ['POST', "/crm/products/$id/archive", ['version' => 4]],
            ['POST', "/crm/products/$id/variants", $this->variantBody('B')],
            ['PATCH', "/crm/variants/$variant", ['version' => 1, 'label' => 'X']],
            ['PATCH', "/crm/variants/$variant/prices", ['version' => 1] + self::PRICES],
        ] as [$method, $path, $body]) {
            $this->refused('INVALID_STATUS_TRANSITION', $method, $path, $body);
        }
        $this->ok('POST', "/crm/products/$id/restore", ['version' => 4]);
        self::assertSame('draft', $this->detail($id)['state']);
        $this->refused('INVALID_STATUS_TRANSITION', 'POST', "/crm/products/$id/unpublish", ['version' => 5]);
        self::assertSame(['product.archived', 'product.restored'], array_slice(array_column($this->audit($id), 'action'), -2));
        $this->ok('POST', "/crm/products/$id/publish", ['version' => 5]);
    }

    public function testSkuAndSlugAreUnique(): void
    {
        [$a, $b] = [$this->product(), $this->product(fields: ['name' => "Other $this->tag"])];
        self::assertSame("test-led-street-light-$this->tag", $this->detail($a)['slug']);
        $this->ok('POST', "/crm/products/$a/variants", $this->variantBody('A'));
        $variant = $this->ok('POST', "/crm/products/$b/variants", $this->variantBody('B'))['id'];

        self::assertArrayHasKey('sku', $this->refused('CONFLICT', 'POST', "/crm/products/$b/variants", $this->variantBody('a'))['fields']);
        self::assertArrayHasKey('sku', $this->refused('CONFLICT', 'PATCH', "/crm/variants/$variant", ['version' => 1, 'sku' => $this->sku('A')])['fields']);
        self::assertArrayHasKey('slug', $this->refused('CONFLICT', 'POST', '/crm/products', $this->productBody())['fields']);
        self::assertArrayHasKey('slug', $this->refused('CONFLICT', 'PATCH', "/crm/products/$b", ['version' => 1, 'slug' => "test-led-street-light-$this->tag"])['fields']);
        self::assertArrayHasKey('slug', $this->refused('VALIDATION_FAILED', 'POST', '/crm/products', $this->productBody(['name' => 'पंखा']))['fields']);
    }

    public function testAnOldAddressLeadsToTheNewOne(): void
    {
        $id = $this->product(fields: ['slug' => "one-$this->tag"]);
        $other = $this->product(fields: ['slug' => "other-$this->tag"]);
        $redirects = fn () => array_column($this->db->all("SELECT oldSlug FROM slug_redirects WHERE entity = 'PRODUCT' AND entityId = ? ORDER BY oldSlug", [$id]), 'oldSlug');

        $this->ok('PATCH', "/crm/products/$id", ['version' => 1, 'name' => "New name $this->tag"]); // the address stays
        self::assertSame([], $redirects());
        $this->ok('PATCH', "/crm/products/$id", ['version' => 2, 'slug' => "two-$this->tag"]);
        self::assertSame(["one-$this->tag"], $redirects());
        // the old address still belongs to this product
        self::assertArrayHasKey('slug', $this->refused('CONFLICT', 'PATCH', "/crm/products/$other", ['version' => 1, 'slug' => "one-$this->tag"])['fields']);
        self::assertArrayHasKey('slug', $this->refused('CONFLICT', 'POST', '/crm/products', $this->productBody(['slug' => "one-$this->tag"]))['fields']);
        self::assertSame("other-$this->tag", $this->detail($other)['slug']);

        $this->ok('PATCH', "/crm/products/$id", ['version' => 3, 'slug' => "one-$this->tag"]);
        self::assertSame(["two-$this->tag"], $redirects());
        $rows = $this->audit($id);
        self::assertSame(['slug' => "one-$this->tag"], json_decode(end($rows)['after'], true));
        self::assertSame(['slug' => "two-$this->tag"], json_decode(end($rows)['before'], true));
    }

    #[DataProvider('wrongFields')]
    public function testRefusesWrongProductFields(string $field, mixed $value): void
    {
        self::assertSame([$field], array_keys($this->refused('VALIDATION_FAILED', 'POST', '/crm/products', $this->productBody([$field => $value]))['fields']));
        $id = $this->product();
        self::assertSame([$field], array_keys($this->refused('VALIDATION_FAILED', 'PATCH', "/crm/products/$id", ['version' => 1, $field => $value])['fields']));
    }

    public static function wrongFields(): array
    {
        return [
            'HSN of 5 digits' => ['hsnCode', '94054'],
            'HSN with a letter' => ['hsnCode', '9405AB'],
            'a GST rate that is not configured' => ['gstRateBp', 1200],
            'a brand that does not exist' => ['brandId', '01990000-0000-7000-8000-000000000000'],
            'a category that does not exist' => ['categoryId', '01990000-0000-7000-8000-000000000000'],
            'a datasheet that does not exist' => ['datasheetUploadId', '01990000-0000-7000-8000-000000000000'],
            'unit' => ['unit', 'BOX'],
            'no name' => ['name', ' '],
            'a price' => ['customerPricePaise', 1],
            'an empty price' => ['mrpPaise', null],
            'cost' => ['costPricePaise', 1],
            'stock' => ['stockOnHand', 1],
            'published' => ['isPublished', true],
            'archived' => ['archivedAt', null],
        ];
    }

    public function testWhatAProductAlreadyHasMayStayWhenItCanNoLongerBeChosen(): void
    {
        $brand = Uuid::v7();
        $category = Uuid::v7();
        $this->db->insert('brands', ['id' => $brand, 'name' => "Brand $this->tag", 'slug' => "brand-$this->tag"]);
        $this->db->insert('categories', ['id' => $category, 'name' => "Category $this->tag", 'slug' => "category-$this->tag"]);
        $id = $this->product(fields: ['brandId' => $brand, 'categoryId' => $category]);
        $this->db->run('UPDATE brands SET isActive = 0 WHERE id = ?', [$brand]);
        $this->db->run('UPDATE categories SET isActive = 0 WHERE id = ?', [$category]);
        $this->db->run('UPDATE products SET gstRateBp = 1200 WHERE id = ?', [$id]);

        $same = ['brandId' => $brand, 'categoryId' => $category, 'gstRateBp' => 1200];
        $this->ok('PATCH', "/crm/products/$id", ['version' => 1] + $same);
        $fields = $this->refused('VALIDATION_FAILED', 'POST', '/crm/products', $this->productBody($same))['fields'];
        self::assertSame(['brandId', 'categoryId', 'gstRateBp'], array_keys($fields));
    }

    public function testAProductNeedsNoBrand(): void
    {
        $body = $this->productBody();
        unset($body['brandId']);
        $id = $this->ok('POST', '/crm/products', $body)['id'];
        $this->ok('POST', "/crm/products/$id/variants", $this->variantBody('A'));

        self::assertNull($this->db->value('SELECT brandId FROM products WHERE id = ?', [$id]));
        foreach (['products', 'inventory'] as $list) {
            self::assertSame(1, $this->ok('GET', "/crm/$list?q=$this->tag")['total'], $list);
        }
    }

    /** The CRM has no brands any more, so its product form never sends one. */
    public function testAProductKeepsItsBrandWhenTheCrmSavesIt(): void
    {
        $id = $this->product();
        $body = $this->productBody(['name' => "Renamed $this->tag", 'sellingMode' => 'BUY_ONLINE', 'leadTime' => null]);
        unset($body['brandId']);
        $this->ok('PATCH', "/crm/products/$id", ['version' => 1] + $body);

        self::assertSame(
            ['Philips', "Renamed $this->tag"],
            array_values($this->db->one('SELECT b.name AS brand, p.name FROM products p JOIN brands b ON b.id = p.brandId WHERE p.id = ?', [$id])),
        );
        self::assertSame([$id], array_column($this->ok('GET', "/crm/products?q=philips+$this->tag")['items'], 'id'));
    }

    public function testTheCrmHasNoBrands(): void
    {
        $this->refused('NOT_FOUND', 'GET', '/crm/brands');
        $this->refused('NOT_FOUND', 'POST', '/crm/brands', ['name' => "Brand $this->tag"]);
        $this->refused('NOT_FOUND', 'PATCH', '/crm/brands/' . $this->db->value('SELECT id FROM brands LIMIT 1'), ['name' => "Brand $this->tag"]);
    }

    public function testACategoryInsideAnInactiveOneCanNotBeChosen(): void
    {
        [$parent, $category] = [Uuid::v7(), Uuid::v7()];
        $this->db->insert('categories', ['id' => $parent, 'name' => "Parent $this->tag", 'slug' => "parent-$this->tag"]);
        $this->db->insert('categories', ['id' => $category, 'parentId' => $parent, 'name' => "Child $this->tag", 'slug' => "child-$this->tag"]);
        $id = $this->product(fields: ['categoryId' => $category]);
        $other = $this->product(fields: ['slug' => "other-$this->tag"]);
        $this->db->run('UPDATE categories SET isActive = 0 WHERE id = ?', [$parent]);

        $this->ok('PATCH', "/crm/products/$id", ['version' => 1, 'categoryId' => $category, 'modelNumber' => 'M']); // it may stay
        foreach ([
            ['PATCH', "/crm/products/$other", ['version' => 1, 'categoryId' => $category]],
            ['POST', '/crm/products', $this->productBody(['categoryId' => $category])],
        ] as [$method, $path, $body]) {
            self::assertSame(['categoryId' => 'Choose one from the list.'], $this->refused('VALIDATION_FAILED', $method, $path, $body)['fields']);
        }
        $this->db->run('UPDATE categories SET isActive = 1 WHERE id = ?', [$parent]);
        $this->ok('PATCH', "/crm/products/$other", ['version' => 1, 'categoryId' => $category]);
    }

    #[DataProvider('wrongVariants')]
    public function testRefusesWrongVariantFields(array $change, array $fields): void
    {
        $id = $this->product();
        self::assertSame($fields, array_keys($this->refused('VALIDATION_FAILED', 'POST', "/crm/products/$id/variants", $change + $this->variantBody('A'))['fields']));
    }

    public static function wrongVariants(): array
    {
        $row = fn (string $name, string $value = 'x') => ['name' => $name, 'value' => $value];

        return [
            'retailer above customer' => [['customerPricePaise' => 100000, 'retailerPricePaise' => 100001], ['retailerPricePaise']],
            'customer above MRP' => [['mrpPaise' => 99999, 'customerPricePaise' => 100000, 'retailerPricePaise' => 100000], ['mrpPaise']],
            'only one selling price' => [['customerPricePaise' => 100000], ['retailerPricePaise']],
            'a price of nothing' => [['customerPricePaise' => 0, 'retailerPricePaise' => 0], ['customerPricePaise', 'retailerPricePaise']],
            'part of a paisa' => [['customerPricePaise' => 100.5, 'retailerPricePaise' => 90], ['customerPricePaise']],
            'cost and stock' => [['costPricePaise' => 1, 'stockOnHand' => 5], ['costPricePaise', 'stockOnHand']],
            'SKU with a space' => [['sku' => 'A B'], ['sku']],
            'the same option twice' => [['options' => [$row('Size'), $row('size')]], ['options.1.name']],
            'an option without a value' => [['options' => [$row('Size', '')]], ['options.0.value']],
            'low stock level' => [['lowStockLevel' => -1], ['lowStockLevel']],
        ];
    }

    public function testPricesHaveAnEndpointOfTheirOwn(): void
    {
        $id = $this->product();
        $variant = $this->ok('POST', "/crm/products/$id/variants", $this->variantBody('A') + ['customerPricePaise' => 100000, 'retailerPricePaise' => 100000])['id'];
        $this->ok('PATCH', "/crm/variants/$variant", ['version' => 1, 'options' => []]);
        self::assertSame('{}', $this->db->value('SELECT options FROM product_variants WHERE id = ?', [$variant]));

        self::assertSame(['mrpPaise'], array_keys($this->refused('VALIDATION_FAILED', 'PATCH', "/crm/variants/$variant", ['version' => 2, 'mrpPaise' => null])['fields']));
        self::assertSame(['stockOnHand'], array_keys($this->refused('VALIDATION_FAILED', 'PATCH', "/crm/variants/$variant", ['version' => 2, 'stockOnHand' => 3])['fields']));
        self::assertSame(['mrpPaise'], array_keys($this->refused('VALIDATION_FAILED', 'PATCH', "/crm/variants/$variant/prices", ['version' => 2, 'customerPricePaise' => 100000, 'retailerPricePaise' => 90000])['fields']));
        self::assertSame(['label'], array_keys($this->refused('VALIDATION_FAILED', 'PATCH', "/crm/variants/$variant/prices", ['version' => 2, 'label' => 'X'] + self::PRICES)['fields']));
        self::assertSame(
            ['retailerPricePaise'],
            array_keys($this->refused('VALIDATION_FAILED', 'PATCH', "/crm/variants/$variant/prices", ['version' => 2, 'retailerPricePaise' => 100001] + self::PRICES)['fields']),
        );
        $this->ok('PATCH', "/crm/variants/$variant/prices", ['version' => 2] + self::PRICES);
        self::assertSame(100000, $this->detail($id)['variants'][0]['customerPricePaise']);
    }

    public function testWhoMayDoWhat(): void
    {
        [$id, $variant] = $this->published();
        $sales = $this->staff(['catalog.view']);
        $clerk = $this->staff(['catalog.edit']);
        $pricer = $this->staff(['prices.edit']);
        $this->detail($id, $sales);
        $this->refused('FORBIDDEN', 'PATCH', "/crm/variants/$variant/prices", ['version' => 1] + self::PRICES, $sales);
        $this->refused('FORBIDDEN', 'PATCH', "/crm/products/$id", ['version' => 3, 'name' => 'X'], $sales);
        $this->refused('FORBIDDEN', 'PATCH', "/crm/variants/$variant/prices", ['version' => 1] + self::PRICES, $clerk);
        $this->refused('FORBIDDEN', 'PATCH', "/crm/variants/$variant", ['version' => 1, 'label' => 'X'], $pricer);
        $this->ok('PATCH', "/crm/variants/$variant/prices", ['version' => 1] + self::PRICES, $pricer);
        foreach (['/crm/products', "/crm/products/$id", '/crm/categories', '/crm/gst-rates'] as $path) {
            $this->refused('FORBIDDEN', 'GET', $path, staff: $pricer);
            self::assertSame('UNAUTHENTICATED', self::code($this->send("GET $path")));
        }

        $draft = $this->product($clerk, ['slug' => "draft-$this->tag"]);
        $this->refused('FORBIDDEN', 'POST', "/crm/products/$draft/variants", $this->variantBody('P') + self::PRICES, $clerk);
        self::assertSame(0, $this->db->value('SELECT COUNT(*) FROM product_variants WHERE productId = ?', [$draft]));
        $this->ok('POST', "/crm/products/$draft/variants", $this->variantBody('P') + ['mrpPaise' => null, 'customerPricePaise' => null], $clerk);
    }

    public function testCostIsOnlyForThoseWhoMaySeeIt(): void
    {
        [$id, $variant] = $this->published();
        $this->db->run('UPDATE product_variants SET costPricePaise = 71234, stockOnHand = 7 WHERE id = ?', [$variant]);
        $body = $this->call('GET', "/crm/products/$id")->body;
        self::assertStringNotContainsString('costPrice', $body);
        self::assertStringNotContainsString(':71234', $body);
        self::assertSame(71234, $this->detail($id, $this->staff(['catalog.view', 'cost_price.view']))['variants'][0]['costPricePaise']);

        // and saving leaves cost and stock alone
        $this->ok('PATCH', "/crm/variants/$variant", ['version' => 1, 'label' => 'New']);
        $this->ok('PATCH', "/crm/variants/$variant/prices", ['version' => 2] + self::PRICES);
        self::assertSame(['costPricePaise' => 71234, 'stockOnHand' => 7], $this->db->one('SELECT costPricePaise, stockOnHand FROM product_variants WHERE id = ?', [$variant]));
        foreach ($this->audit($variant) as $row) {
            self::assertStringNotContainsString('costPrice', $row['before'] . $row['after']);
        }
    }

    public function testAStaleVersionSaysWhoChangedItAndWhen(): void
    {
        [$id, $variant] = $this->published();
        $other = $this->staff(self::MANAGER, ['name' => 'Second Manager']);
        $this->ok('PATCH', "/crm/variants/$variant", ['version' => 1, 'label' => 'By the other'], $other);
        $detail = $this->detail($id);
        self::assertSame(3, $detail['version']); // a variant has a version of its own
        foreach ([
            ['PATCH', "/crm/variants/$variant", ['version' => 1, 'label' => 'Mine']],
            ['PATCH', "/crm/variants/$variant/prices", ['version' => 1] + self::PRICES],
            ['PATCH', "/crm/products/$id", ['version' => 2, 'name' => 'Mine']],
            ['PUT', "/crm/products/$id/images", ['version' => 2, 'images' => []]],
            ['PUT', "/crm/products/$id/specs", ['version' => 2, 'specs' => []]],
            ['POST', "/crm/products/$id/archive", ['version' => 2]],
        ] as [$method, $path, $body]) {
            $error = $this->refused('VERSION_CONFLICT', $method, $path, $body);
            self::assertSame(['Second Manager', $detail['updatedAt']], [$error['updatedBy'], $error['updatedAt']]);
        }
        self::assertSame($detail, $this->detail($id));
        self::assertSame(['version'], array_keys($this->refused('VALIDATION_FAILED', 'PATCH', "/crm/products/$id", ['name' => 'X'])['fields']));
        $this->refused('NOT_FOUND', 'PATCH', '/crm/variants/' . Uuid::v7(), ['version' => 1]);
        $this->refused('NOT_FOUND', 'GET', '/crm/products/' . Uuid::v7());
    }

    public function testOnlyOnesOwnFreshUploadsCanBeLinked(): void
    {
        [$id, , $own] = $this->published();
        $otherId = $this->product(fields: ['slug' => "other-$this->tag"]);
        $otherVariant = $this->ok('POST', "/crm/products/$otherId/variants", $this->variantBody('O'))['id'];
        $wrong = [
            $this->file($this->staff(self::MANAGER)),
            $this->file(changes: ['expiresAt' => Clock::now()->modify('-1 second')]),
            $this->file(purpose: 'PRODUCT_DATASHEET'),
            $own, // of another product
        ];
        $fresh = $this->file();
        $error = $this->refused('VALIDATION_FAILED', 'PUT', "/crm/products/$otherId/images", [
            'version' => 1, 'images' => [['uploadId' => $fresh], ...array_map(fn ($upload) => ['uploadId' => $upload], $wrong)],
        ]);
        self::assertSame(['images.1.uploadId', 'images.2.uploadId', 'images.3.uploadId', 'images.4.uploadId'], array_keys($error['fields']));
        self::assertSame('TEMP', $this->db->value('SELECT status FROM uploads WHERE id = ?', [$fresh]));
        self::assertSame(['images.0.variantId'], array_keys($this->refused('VALIDATION_FAILED', 'PUT', "/crm/products/$id/images", [
            'version' => 3, 'images' => [['uploadId' => $own, 'variantId' => $otherVariant]],
        ])['fields']));
        self::assertSame(['images.1.uploadId'], array_keys($this->refused('VALIDATION_FAILED', 'PUT', "/crm/products/$id/images", [
            'version' => 3, 'images' => [['uploadId' => $own], ['uploadId' => $own]],
        ])['fields']));
        self::assertSame(['images'], array_keys($this->refused('VALIDATION_FAILED', 'PUT', "/crm/products/$id/images", ['version' => 3])['fields']));
        self::assertSame(['datasheetUploadId'], array_keys($this->refused('VALIDATION_FAILED', 'PATCH', "/crm/products/$id", ['version' => 3, 'datasheetUploadId' => $fresh])['fields']));
    }

    public function testReorderingKeepsThePhotosAndRemovingReleasesThem(): void
    {
        $id = $this->product();
        [$a, $b, $c] = [$this->file(), $this->file(), $this->file()];
        $images = fn (string ...$ids) => array_map(fn ($upload) => ['uploadId' => $upload], $ids);
        $this->ok('PUT', "/crm/products/$id/images", ['version' => 1, 'images' => $images($a, $b)]);
        // someone else may reorder: the photos are the product's now
        $this->ok('PUT', "/crm/products/$id/images", ['version' => 2, 'images' => $images($b, $a)], $this->staff(['catalog.edit']));
        self::assertSame([$b, $a], array_column($this->detail($id)['images'], 'uploadId'));
        $this->ok('PUT', "/crm/products/$id/images", ['version' => 3, 'images' => $images($c, $b)]);
        self::assertSame([$c, $b], array_column($this->detail($id)['images'], 'uploadId'));

        $row = fn (string $upload) => $this->db->one('SELECT status, expiresAt FROM uploads WHERE id = ?', [$upload]);
        self::assertSame(['status' => 'ATTACHED', 'expiresAt' => null], $row($b));
        self::assertSame(['status' => 'ATTACHED', 'expiresAt' => null], $row($c));
        self::assertSame('TEMP', $row($a)['status']);
        self::assertLessThanOrEqual(Clock::forDb(Clock::now()), $row($a)['expiresAt']);

        $sheet = $this->file(purpose: 'PRODUCT_DATASHEET');
        $this->ok('PATCH', "/crm/products/$id", ['version' => 4, 'datasheetUploadId' => $sheet]);
        self::assertSame([$sheet, 'test.file'], [$this->detail($id)['datasheet']['uploadId'], $this->detail($id)['datasheet']['name']]);
        $this->ok('PATCH', "/crm/products/$id", ['version' => 5, 'datasheetUploadId' => $sheet]);
        self::assertSame('ATTACHED', $row($sheet)['status']);
        $this->ok('PATCH', "/crm/products/$id", ['version' => 6, 'datasheetUploadId' => null]);
        self::assertSame([null, 'TEMP'], [$this->detail($id)['datasheet'], $row($sheet)['status']]);
    }

    public function testSearchFiltersSortingAndPages(): void
    {
        $names = ["Zeta $this->tag", "Alpha $this->tag", "100% copper_wire $this->tag"];
        $ids = [];
        foreach ($names as $i => $name) {
            $ids[] = $id = $this->product(fields: ['name' => $name, 'slug' => "p$i-$this->tag", 'modelNumber' => null]);
            $this->db->run('UPDATE products SET updatedAt = ? WHERE id = ?', ['2026-01-0' . ($i + 1) . ' 10:00:00', $id]);
        }
        $id = fn (string $table, string $slug) => $this->db->value("SELECT id FROM $table WHERE slug = ?", [$slug]);
        $this->db->run('UPDATE products SET categoryId = ?, updatedAt = updatedAt WHERE id = ?', [$id('categories', 'lighting'), $ids[0]]);
        $search = fn (string $query) => $this->ok('GET', "/crm/products?$query");
        $found = fn (string $query) => array_map(fn ($item) => array_search($item['id'], $ids, true), $search($query)['items']);

        self::assertSame([2, 1, 0], $found("q=$this->tag"));
        self::assertSame([0, 1, 2], $found("q=$this->tag&sort=updatedAt:asc"));
        self::assertSame([2, 1, 0], $found("q=$this->tag&sort=name:asc"));
        self::assertSame([0, 1, 2], $found("q=$this->tag&sort=name:desc"));
        self::assertSame([2], $found("q=$this->tag+100%25"));
        self::assertSame([2], $found("q=$this->tag+copper_"));
        self::assertSame([], $found("q=$this->tag+alph_")); // these are letters, not wildcards
        self::assertSame([], $found("q=$this->tag+al%25a"));
        self::assertSame([1], $found("q=ALPHA+PHILIPS+lighting+$this->tag")); // brand and the category above it

        self::assertSame([2, 1, 0], $found("q=$this->tag&category=" . $id('categories', 'lighting')));
        self::assertSame([2, 1], $found("q=$this->tag&category=" . $id('categories', 'street-lights')));
        self::assertSame([2, 1, 0], $found("q=$this->tag&state=draft"));
        self::assertSame([], $found("q=$this->tag&state=published"));

        $second = $search("q=$this->tag&page=2&pageSize=2");
        self::assertSame([$ids[0]], array_column($second['items'], 'id'));
        self::assertSame([2, 2, 3], [$second['page'], $second['pageSize'], $second['total']]);
        self::assertSame(['items' => [], 'page' => 9, 'pageSize' => 25, 'total' => 3], $search("q=$this->tag&page=9"));
        foreach (['sort=price:asc', 'state=live', 'page=0', 'pageSize=101', 'category=lighting'] as $wrong) {
            $this->refused('VALIDATION_FAILED', 'GET', "/crm/products?$wrong");
        }

        // the text follows every change
        $variant = $this->ok('POST', "/crm/products/{$ids[0]}/variants", $this->variantBody('OLD'))['id'];
        self::assertSame([0], $found('q=' . substr($this->sku('OLD'), 3)));
        $this->ok('PATCH', "/crm/variants/$variant", ['version' => 1, 'sku' => $this->sku('NEW'), 'label' => 'Warm white']);
        self::assertSame([[], [0], [0]], [$found('q=' . $this->sku('OLD')), $found('q=' . $this->sku('NEW')), $found("q=$this->tag+warm")]);
        $this->ok('PATCH', "/crm/products/{$ids[0]}", ['version' => 1, 'name' => "Omega $this->tag", 'modelNumber' => 'M-77']);
        self::assertSame([[], [0]], [$found("q=zeta+$this->tag"), $found("q=omega+m-77+$this->tag")]);
    }

    public function testListsForTheEditor(): void
    {
        $lighting = array_values(array_filter($this->ok('GET', '/crm/categories')['items'], fn ($row) => $row['slug'] === 'lighting'))[0];
        self::assertSame(['Street lights', 'Flood lights', 'Sensors'], array_column($lighting['children'], 'name'));
        self::assertSame(
            ['id', 'parentId', 'name', 'slug', 'description', 'sortOrder', 'isActive', 'image', 'productCount', 'archivedCount', 'updatedAt'],
            array_keys($lighting['children'][0]),
        );
        self::assertSame(['items' => [0, 500, 1800, 4000]], $this->ok('GET', '/crm/gst-rates'));
    }

    public function testARepeatedRequestAddsNothing(): void
    {
        $body = $this->productBody();
        $key = ['idempotency-key' => Uuid::v7()];
        $first = $this->ok('POST', '/crm/products', $body, headers: $key);
        self::assertSame($first, $this->ok('POST', '/crm/products', $body, headers: $key));
        self::assertSame(1, $this->ok('GET', "/crm/products?q=$this->tag")['total']);
        $this->refused('IDEMPOTENCY_KEY_REUSED', 'POST', '/crm/products', ['name' => 'X'] + $body, headers: $key);

        $variant = $this->ok('POST', "/crm/products/{$first['id']}/variants", $this->variantBody('A'), headers: $key);
        self::assertSame($variant, $this->ok('POST', "/crm/products/{$first['id']}/variants", $this->variantBody('A'), headers: $key));
        self::assertCount(1, $this->detail($first['id'])['variants']);
        self::assertCount(1, $this->audit($first['id']));
        self::assertSame('VALIDATION_FAILED', self::code($this->send('POST /crm/products', cookies: $this->manager['cookies'], body: $body)));
    }

    public function testTheLogHoldsOnlyWhatChanged(): void
    {
        $id = $this->product();
        $this->ok('PATCH', "/crm/products/$id", ['version' => 1, 'shortDescription' => 'Bright'] + $this->productBody());
        $this->ok('PATCH', "/crm/products/$id", ['version' => 2, 'description' => "Line 1\nLine 2"]);
        $rows = $this->audit($id);
        self::assertSame([['shortDescription' => null], ['shortDescription' => 'Bright']], [json_decode($rows[1]['before'], true), json_decode($rows[1]['after'], true)]);
        self::assertSame($this->manager['id'], $rows[1]['staffId']);

        $variant = $this->ok('POST', "/crm/products/$id/variants", $this->variantBody('A'))['id'];
        $same = $this->variantBody('A') + ['version' => 1];
        $same['options'] = array_reverse($same['options']);
        $this->ok('PATCH', "/crm/variants/$variant", ['isActive' => false] + $same);
        self::assertSame(['isActive' => false], json_decode($this->audit($variant)[1]['after'], true));
    }

    public function testAnOrderKeepsItsPrice(): void
    {
        [, $variant] = $this->published();
        $order = Uuid::v7();
        $this->db->insert('orders', [
            'id' => $order, 'orderNumber' => "T-$this->tag", 'userId' => $this->buyer()['id'], 'buyerType' => 'CUSTOMER', 'status' => 'PLACED', 'paymentMethod' => 'COD',
            'subtotalPaise' => 100000, 'cgstPaise' => 9000, 'sgstPaise' => 9000, 'totalPaise' => 118000, 'taxType' => 'INTRA_STATE',
            'placeOfSupplyStateCode' => '24', 'shipName' => 'Test', 'shipMobile' => '+919000000000', 'shipLine1' => '1 Test Road',
            'shipCity' => 'Surat', 'shipStateCode' => '24', 'shipPincode' => '394315',
        ]);
        $this->db->insert('order_items', [
            'id' => Uuid::v7(), 'orderId' => $order, 'variantId' => $variant, 'productName' => 'Test', 'variantLabel' => '70 W', 'sku' => $this->sku('A'),
            'hsnCode' => '940542', 'unit' => 'PIECE', 'quantity' => 1, 'unitPricePaise' => 100000, 'gstRateBp' => 1800, 'taxablePaise' => 100000,
            'cgstPaise' => 9000, 'sgstPaise' => 9000, 'totalPaise' => 118000,
        ]);
        $before = $this->db->all('SELECT * FROM order_items WHERE orderId = ?', [$order]);
        $this->ok('PATCH', "/crm/variants/$variant/prices", ['version' => 1, 'mrpPaise' => null, 'customerPricePaise' => 120000, 'retailerPricePaise' => 110000]);
        $this->ok('PATCH', "/crm/variants/$variant", ['version' => 2, 'sku' => $this->sku('B')]);
        self::assertSame($before, $this->db->all('SELECT * FROM order_items WHERE orderId = ?', [$order]));
    }

    /** Needs Apache: node scripts/local.mjs start */
    public function testTwoSavesAtOnceOfTheSameVersion(): void
    {
        [$id, $variant] = $this->published();
        $second = $this->staff(self::MANAGER);
        foreach (["/crm/products/$id" => 'name', "/crm/variants/$variant" => 'label'] as $path => $field) {
            for ($round = 0; $round < 5; $round++) {
                $detail = $this->detail($id);
                $version = $field === 'name' ? $detail['version'] : $detail['variants'][0]['version'];
                $answers = $this->atOnce([
                    ['PATCH', $path, ['version' => $version, $field => "First $round"], $this->manager],
                    ['PATCH', $path, ['version' => $version, $field => "Second $round"], $second],
                ]);
                $codes = array_column($answers, 0);
                sort($codes);
                self::assertSame([200, 409], $codes, (string) json_encode($answers));
                $loser = json_decode($answers[$answers[0][0] === 409 ? 0 : 1][1], true)['error'];
                self::assertSame('VERSION_CONFLICT', $loser['code']);
            }
        }
    }

    /** Needs Apache: node scripts/local.mjs start */
    public function testPublishingWhileTheOnlyVariantIsSwitchedOff(): void
    {
        [$id, $variant] = $this->published();
        $clerk = $this->staff(['catalog.edit']);
        for ($round = 0; $round < 8; $round++) {
            $detail = $this->detail($id);
            if ($detail['state'] === 'published') {
                $detail['version'] = $this->ok('POST', "/crm/products/$id/unpublish", ['version' => $detail['version']])['version'];
            }
            $version = $this->ok('PATCH', "/crm/variants/$variant", ['version' => $detail['variants'][0]['version'], 'isActive' => true])['version'];
            $answers = $this->atOnce([
                ['POST', "/crm/products/$id/publish", ['version' => $detail['version']], $this->manager],
                ['PATCH', "/crm/variants/$variant", ['version' => $version, 'isActive' => false], $clerk],
            ]);
            $codes = array_column($answers, 0);
            sort($codes);
            self::assertSame([200, 422], $codes, (string) json_encode($answers)); // whoever comes second is refused
            $after = $this->detail($id);
            self::assertSame($after['state'] === 'published', $after['variants'][0]['isActive']);
        }
    }

    /**
     * @param list<array{string, string, array<string, mixed>, array<string, mixed>}> $calls method, path, body, staff
     * @return list<array{int, string}> status and body
     */
    private function atOnce(array $calls): array
    {
        $multi = curl_multi_init();
        $handles = [];
        foreach ($calls as [$method, $path, $body, $staff]) {
            $handles[] = $curl = curl_init(self::SERVER . "/api/v1$path");
            curl_setopt_array($curl, [
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_TIMEOUT => 30,
                CURLOPT_CUSTOMREQUEST => $method,
                CURLOPT_POSTFIELDS => json_encode($body),
                CURLOPT_COOKIE => "sv_staff={$staff['cookies']['sv_staff']}",
                CURLOPT_HTTPHEADER => ["Origin: {$this->config->get('APP_ORIGIN')}", 'Content-Type: application/json'],
            ]);
            curl_multi_add_handle($multi, $curl);
        }
        do {
            curl_multi_exec($multi, $running);
            curl_multi_select($multi);
        } while ($running > 0);

        return array_map(fn (\CurlHandle $curl) => [curl_getinfo($curl, CURLINFO_RESPONSE_CODE), (string) curl_multi_getcontent($curl)], $handles);
    }

    private function call(string $method, string $path, array $body = [], ?array $staff = null, array $headers = []): Response
    {
        return $this->send("$method $path", headers: $headers + ['idempotency-key' => Uuid::v7()], cookies: ($staff ?? $this->manager)['cookies'], body: $body);
    }

    /** @return array<string, mixed> */
    private function ok(string $method, string $path, array $body = [], ?array $staff = null, array $headers = []): array
    {
        $answer = $this->call($method, $path, $body, $staff, $headers);
        self::assertSame(200, $answer->status, "$method $path: $answer->body");

        return json_decode($answer->body, true);
    }

    /** @return array<string, mixed> the error */
    private function refused(string $code, string $method, string $path, array $body = [], ?array $staff = null, array $headers = []): array
    {
        $answer = $this->call($method, $path, $body, $staff, $headers);
        self::assertSame($code, self::code($answer), "$method $path: $answer->body");

        return json_decode($answer->body, true)['error'];
    }

    /** @return array<string, mixed> */
    private function detail(string $id, ?array $staff = null): array
    {
        return $this->ok('GET', "/crm/products/$id", staff: $staff);
    }

    private function sku(string $end): string
    {
        return strtoupper("TSL-$this->tag-$end");
    }

    private function productBody(array $fields = []): array
    {
        return $fields + [
            'name' => "Test LED Street Light $this->tag",
            'brandId' => $this->db->value("SELECT id FROM brands WHERE slug = 'philips'"),
            'categoryId' => $this->db->value("SELECT id FROM categories WHERE slug = 'street-lights'"),
            'modelNumber' => 'TSL-2',
            'hsnCode' => '940542',
            'gstRateBp' => 1800,
            'unit' => 'PIECE',
        ];
    }

    private function variantBody(string $sku, array $fields = []): array
    {
        return $fields + [
            'sku' => $this->sku($sku),
            'label' => '70 W · 5700 K',
            'options' => [['name' => 'Wattage', 'value' => '70 W'], ['name' => 'Colour temperature', 'value' => '5700 K']],
            'lowStockLevel' => 5,
        ];
    }

    private function product(?array $staff = null, array $fields = []): string
    {
        return $this->ok('POST', '/crm/products', $this->productBody($fields), $staff)['id'];
    }

    /**
     * A product on the website, at version 3, with one variant at version 1.
     *
     * @return array{string, string, string} its ID, the variant's and the photo's
     */
    private function published(): array
    {
        $id = $this->product();
        $variant = $this->ok('POST', "/crm/products/$id/variants", $this->variantBody('A') + self::PRICES)['id'];
        $photo = $this->file();
        $this->ok('PUT', "/crm/products/$id/images", ['version' => 1, 'images' => [['uploadId' => $photo]]]);
        $this->ok('POST', "/crm/products/$id/publish", ['version' => 2]);

        return [$id, $variant, $photo];
    }

    /** An upload as POST /crm/uploads leaves it, without the file itself. */
    private function file(?array $staff = null, string $purpose = 'PRODUCT_IMAGE', array $changes = []): string
    {
        $id = Uuid::v7();
        $this->db->insert('uploads', $changes + [
            'id' => $id, 'purpose' => $purpose, 'isPrivate' => false, 'storageKey' => "test/$id.webp", 'originalName' => 'test.file',
            'mimeType' => 'image/webp', 'sizeBytes' => 1, 'sha256' => str_repeat('0', 64),
            'uploadedByStaffId' => ($staff ?? $this->manager)['id'], 'expiresAt' => Clock::now()->modify('+1 hour'),
        ]);

        return $id;
    }

    /** @return list<array<string, mixed>> */
    private function audit(string $entityId): array
    {
        return $this->db->all('SELECT * FROM audit_logs WHERE entityId = ? ORDER BY createdAt, id', [$entityId]);
    }
}
