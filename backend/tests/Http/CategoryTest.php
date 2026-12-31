<?php

declare(strict_types=1);

namespace Tests\Http;

use App\Rbac\Permissions;
use App\Support\Clock;
use App\Support\Uuid;
use PHPUnit\Framework\Attributes\DataProvider;

/** Categories in the CRM (backend.md §8.8). */
final class CategoryTest extends CatalogueTestCase
{
    public function testATreeWithEverythingTheScreenShows(): void
    {
        $picture = $this->file('CATEGORY_IMAGE');
        $root = $this->category('Lighting', ['description' => "Line 1\r\nLine 2", 'imageUploadId' => $picture, 'sortOrder' => 7]);
        $this->category('B child', ['parentId' => $root, 'sortOrder' => 1]);
        $this->category('Z child', ['parentId' => $root]);
        $this->category('A child', ['parentId' => $root, 'sortOrder' => 1]);

        $row = $this->row($root);
        self::assertSame(
            ['id', 'parentId', 'name', 'slug', 'description', 'sortOrder', 'isActive', 'image', 'productCount', 'archivedCount', 'updatedAt', 'children'],
            array_keys($row),
        );
        self::assertSame(
            [null, "Lighting $this->tag", "lighting-$this->tag", "Line 1\nLine 2", 7, true, ['uploadId' => $picture, 'url' => "/media/test/$picture.webp"], 0, 0],
            [$row['parentId'], $row['name'], $row['slug'], $row['description'], $row['sortOrder'], $row['isActive'], $row['image'], $row['productCount'], $row['archivedCount']],
        );
        self::assertSame(["Z child $this->tag", "A child $this->tag", "B child $this->tag"], array_column($row['children'], 'name'));
        self::assertSame([$root, null, 0], [$row['children'][0]['parentId'], $row['children'][0]['image'], $row['children'][0]['sortOrder']]);
        self::assertArrayNotHasKey('children', $row['children'][0]);
        self::assertSame('ATTACHED', $this->uploadStatus($picture));

        $log = $this->audit($root);
        self::assertSame(['category.created', 'category', $this->manager['id']], [$log[0]['action'], $log[0]['entityType'], $log[0]['staffId']]);
    }

    public function testCountsAreThoseOfTheProductList(): void
    {
        $root = $this->category('Root');
        $child = $this->category('Child', ['parentId' => $root]);
        $this->product($root);
        $published = $this->product($child);
        $this->product($child);
        $archived = $this->product($child);
        $this->db->run('UPDATE products SET isPublished = 1 WHERE id = ?', [$published]);
        $this->ok('POST', "/crm/products/$archived/archive", ['version' => 1]);

        $total = fn (string $query) => $this->ok('GET', "/crm/products?$query")['total'];
        $row = $this->row($root);
        self::assertSame([3, 1], [$row['productCount'], $row['archivedCount']]);
        self::assertSame([2, 1], [$row['children'][0]['productCount'], $row['children'][0]['archivedCount']]);
        foreach ([$row, $row['children'][0]] as $one) {
            self::assertSame(
                [$total("category={$one['id']}"), $total("category={$one['id']}&state=archived")],
                [$one['productCount'], $one['archivedCount']],
            );
        }
    }

    public function testAnEditChangesOnlyWhatWasSent(): void
    {
        $id = $this->category('One', ['description' => 'Text', 'sortOrder' => 3]);
        $before = $this->row($id);
        $answer = $this->ok('PATCH', "/crm/categories/$id", ['updatedAt' => $before['updatedAt'], 'sortOrder' => 4]);
        $after = $this->row($id);
        self::assertSame(['id' => $id, 'updatedAt' => $after['updatedAt']], $answer);
        self::assertGreaterThan($before['updatedAt'], $after['updatedAt']);
        self::assertSame(['sortOrder' => 4, 'updatedAt' => $after['updatedAt']] + $before, ['sortOrder' => 4, 'updatedAt' => $after['updatedAt']] + $after);
        self::assertSame([['sortOrder' => 3], ['sortOrder' => 4]], [$this->audit($id)[1]['before'], $this->audit($id)[1]['after']]);

        $this->edit($id, ['description' => null]);
        self::assertNull($this->row($id)['description']);
    }

    public function testTheVersionChangesWithinOneMillisecond(): void
    {
        Clock::fix(Clock::forDb(Clock::now()));
        $id = $this->category('Still');
        $first = $this->row($id)['updatedAt'];
        $second = $this->edit($id, ['sortOrder' => 1]);
        self::assertNotSame($first, $second);
        $this->refused('VERSION_CONFLICT', 'PATCH', "/crm/categories/$id", ['updatedAt' => $first, 'sortOrder' => 2]);
        self::assertNotSame($second, $this->edit($id, ['imageUploadId' => $this->file('CATEGORY_IMAGE')])); // only the picture
    }

    #[DataProvider('wrongFields')]
    public function testRefusesWrongFields(array $body, array $fields): void
    {
        self::assertEqualsCanonicalizing($fields, array_keys($this->refused('VALIDATION_FAILED', 'POST', '/crm/categories', $body + ['name' => "X $this->tag"])['fields']));
        $id = $this->category('Fine');
        self::assertSame($fields, array_keys($this->refused('VALIDATION_FAILED', 'PATCH', "/crm/categories/$id", $body + ['updatedAt' => $this->row($id)['updatedAt']])['fields']));
    }

    public static function wrongFields(): array
    {
        return [
            'long values, all named' => [
                ['name' => str_repeat('n', 81), 'description' => str_repeat('d', 501), 'slug' => str_repeat('s', 101), 'sortOrder' => 10000],
                ['name', 'slug', 'description', 'sortOrder'],
            ],
            'no name' => [['name' => ' '], ['name']],
            'negative order' => [['sortOrder' => -1], ['sortOrder']],
            'part of a number' => [['sortOrder' => 1.5], ['sortOrder']],
            'slug' => [['slug' => 'Two Words'], ['slug']],
            'not an ID' => [['parentId' => 'x', 'imageUploadId' => 'x'], ['parentId', 'imageUploadId']],
            'status' => [['isActive' => false], ['isActive']],
            'two that only the database knows' => [
                ['parentId' => '01990000-0000-7000-8000-000000000000', 'imageUploadId' => '01990000-0000-7000-8000-000000000000'],
                ['parentId', 'imageUploadId'],
            ],
        ];
    }

    public function testNeverMoreThanTwoLevels(): void
    {
        [$a, $b] = [$this->category('A'), $this->category('B')];
        $child = $this->category('Child', ['parentId' => $a]);
        $why = fn (string $id, string $parentId) => $this->refused(
            'VALIDATION_FAILED',
            'PATCH',
            "/crm/categories/$id",
            ['updatedAt' => $this->version($id), 'parentId' => $parentId],
        )['fields']['parentId'];

        self::assertSame("A category can't be inside itself.", $why($a, $a));
        self::assertSame('Choose a top-level category.', $why($a, $child)); // a circle
        self::assertSame('Choose a top-level category.', $why($b, $child));
        self::assertSame('This category has subcategories, so it has to stay at the top level.', $why($a, $b));
        self::assertSame('This category no longer exists. Choose another one.', $why($b, Uuid::v7()));
        self::assertSame(
            'Choose a top-level category.',
            $this->refused('VALIDATION_FAILED', 'POST', '/crm/categories', ['name' => "Deep $this->tag", 'parentId' => $child])['fields']['parentId'],
        );
        $this->db->run('UPDATE categories SET isActive = 0 WHERE id IN (?, ?)', [$a, $b]);
        self::assertSame('This category is inactive. Choose an active one.', $why($child, $b));
        $this->edit($child, ['parentId' => $a, 'sortOrder' => 2]); // where it already is, it may stay
        $this->db->run('UPDATE categories SET isActive = 1 WHERE id = ?', [$b]);

        $this->edit($child, ['parentId' => $b]);
        self::assertSame([$child], array_column($this->row($b)['children'], 'id'));
        $this->edit($child, ['parentId' => null]);
        self::assertSame([], $this->row($child)['children']);
        $this->edit($a, ['parentId' => $b]); // without children it may move now
    }

    public function testAddressesOldAndNew(): void
    {
        $id = $this->category('One');
        $other = $this->category('Other');
        $taken = 'Another category already uses this address.';
        foreach (['two', 'three'] as $slug) {
            $this->edit($id, ['slug' => "$slug-$this->tag"]);
        }
        foreach (['one', 'two'] as $old) {
            self::assertSame(['status' => 308, 'location' => "/category/three-$this->tag/"], $this->visit("/category/$old-$this->tag/"));
        }
        self::assertSame(200, $this->visit("/category/three-$this->tag/")['status']);

        foreach (['one', 'two', 'three'] as $slug) { // old or live
            self::assertSame(['slug' => $taken], $this->refused('CONFLICT', 'POST', '/crm/categories', ['name' => 'X', 'slug' => "$slug-$this->tag"])['fields']);
            self::assertSame(['slug' => $taken], $this->refused('CONFLICT', 'PATCH', "/crm/categories/$other", ['updatedAt' => $this->version($other), 'slug' => "$slug-$this->tag"])['fields']);
        }
        self::assertSame("other-$this->tag", $this->row($other)['slug']);
        // a brand has addresses of its own
        $this->ok('POST', '/crm/brands', ['name' => "One $this->tag", 'slug' => "one-$this->tag"]);

        $this->edit($id, ['slug' => "one-$this->tag"]);
        self::assertSame(200, $this->visit("/category/one-$this->tag/")['status']);
        self::assertSame("/category/one-$this->tag/", $this->visit("/category/three-$this->tag/")['location']);

        $this->ok('DELETE', "/crm/categories/$id");
        self::assertSame(0, $this->db->value('SELECT COUNT(*) FROM slug_redirects WHERE entityId = ?', [$id]));
        self::assertSame(404, $this->visit("/category/two-$this->tag/")['status']);
        $this->edit($other, ['slug' => "two-$this->tag"]); // free again
    }

    public function testTheAddressComesFromTheName(): void
    {
        $id = $this->ok('POST', '/crm/categories', ['name' => "Wires & Cables! $this->tag"])['id'];
        self::assertSame("wires-cables-$this->tag", $this->row($id)['slug']);
        self::assertSame(['slug'], array_keys($this->refused('VALIDATION_FAILED', 'POST', '/crm/categories', ['name' => 'बल्ब'])['fields']));
        $this->edit($id, ['name' => "Other $this->tag"]);
        self::assertSame("wires-cables-$this->tag", $this->row($id)['slug']); // stays until it is changed itself
    }

    public function testTheSearchTextFollowsARenameAndAMove(): void
    {
        $root = $this->category('Oldroot');
        $child = $this->category('Oldchild', ['parentId' => $root]);
        $other = $this->category('Otherroot');
        [$above, $below] = [$this->product($root), $this->product($child)];
        $this->ok('POST', "/crm/products/$below/variants", [
            'sku' => "SKU-$this->tag", 'label' => 'Warm White', 'options' => [], 'lowStockLevel' => 1,
        ]);
        $before = [$this->productRow($above), $this->productRow($below)];
        $text = fn (string ...$words) => implode(' ', array_map(fn (string $word) => "$word $this->tag", $words));

        $this->edit($root, ['name' => "Newroot $this->tag"]);
        self::assertSame(['searchText' => "lamp $this->tag m-$this->tag philips " . $text('newroot')] + $before[0], $this->productRow($above));
        self::assertSame(
            ['searchText' => "lamp $this->tag m-$this->tag philips " . $text('oldchild', 'newroot') . " sku-$this->tag warm white"] + $before[1],
            $this->productRow($below),
        );
        $this->edit($child, ['name' => "Newchild $this->tag", 'parentId' => $other]);
        self::assertSame(
            ['searchText' => "lamp $this->tag m-$this->tag philips " . $text('newchild', 'otherroot') . " sku-$this->tag warm white"] + $before[1],
            $this->productRow($below),
        );
        self::assertSame([$below], array_column($this->ok('GET', "/crm/products?q=otherr+$this->tag&category=$other")['items'], 'id'));
        self::assertSame(0, $this->ok('GET', "/crm/products?q=oldchild+$this->tag")['total']);
        $this->edit($child, ['parentId' => null]);
        self::assertStringNotContainsString('otherroot', $this->productRow($below)['searchText']);
        self::assertSame([$child], $this->db->run('SELECT categoryId FROM products WHERE id = ?', [$below])->fetchAll(\PDO::FETCH_COLUMN));
    }

    public function testDeletingOnlyWhatNobodyUses(): void
    {
        $root = $this->category('Root', ['imageUploadId' => $picture = $this->file('CATEGORY_IMAGE')]);
        $child = $this->category('Child', ['parentId' => $root]);
        $blocking = fn (string $id) => $this->refused('CONFLICT', 'DELETE', "/crm/categories/$id");
        $this->db->run('UPDATE categories SET isActive = 0 WHERE id = ?', [$child]);
        $error = $blocking($root);
        self::assertSame(['products' => 0, 'archivedProducts' => 0, 'children' => 1], $error['blocking']);
        self::assertSame("This category can't be deleted. It still has 1 subcategory.", $error['message']);
        $this->db->run('UPDATE categories SET isActive = 1 WHERE id = ?', [$child]);

        $draft = $this->product($child);
        self::assertSame(['products' => 1, 'archivedProducts' => 0, 'children' => 0], $blocking($child)['blocking']);
        $this->ok('POST', "/crm/products/$draft/archive", ['version' => 1]);
        self::assertSame(['products' => 0, 'archivedProducts' => 1, 'children' => 0], $blocking($child)['blocking']);
        $this->product($root);
        $this->product($root);
        self::assertSame("This category can't be deleted. It still has 2 products and 1 subcategory.", $blocking($root)['message']);
        self::assertSame([$child, 'ATTACHED'], [$this->row($root)['children'][0]['id'], $this->uploadStatus($picture)]);

        $empty = $this->category('Empty', ['imageUploadId' => $own = $this->file('CATEGORY_IMAGE')]);
        self::assertSame(['id' => $empty], $this->ok('DELETE', "/crm/categories/$empty"));
        self::assertSame('TEMP', $this->uploadStatus($own));
        $log = $this->audit($empty);
        self::assertSame(['category.deleted', "Empty $this->tag", null], [$log[1]['action'], $log[1]['before']['name'], $log[1]['after']]);
        $this->refused('NOT_FOUND', 'DELETE', "/crm/categories/$empty");
        $this->refused('NOT_FOUND', 'PATCH', "/crm/categories/$empty", ['updatedAt' => 'x']);
    }

    public function testPictures(): void
    {
        $first = $this->file('CATEGORY_IMAGE');
        $id = $this->category('Photo', ['imageUploadId' => $first]);
        foreach ($this->unusableFiles('CATEGORY_IMAGE', 'BRAND_LOGO') as $which => $upload) {
            $error = $this->refused('VALIDATION_FAILED', 'PATCH', "/crm/categories/$id", ['updatedAt' => $this->version($id), 'imageUploadId' => $upload]);
            self::assertSame(['imageUploadId' => 'This picture is no longer available. Upload it again.'], $error['fields'], $which);
        }
        // the new picture is fine, the address isn't: nothing is saved
        $this->category('Taken');
        $second = $this->file('CATEGORY_IMAGE');
        $this->refused('CONFLICT', 'PATCH', "/crm/categories/$id", ['updatedAt' => $this->version($id), 'imageUploadId' => $second, 'slug' => "taken-$this->tag"]);
        self::assertSame([$first, 'ATTACHED', 'TEMP'], [$this->row($id)['image']['uploadId'], $this->uploadStatus($first), $this->uploadStatus($second)]);

        $this->edit($id, ['imageUploadId' => $first], $this->staff(['catalog.view', 'catalog.edit'])); // the one it has, sent by someone else
        self::assertSame('ATTACHED', $this->uploadStatus($first));
        $this->edit($id, ['imageUploadId' => $second]);
        self::assertSame([$second, 'TEMP', 'ATTACHED'], [$this->row($id)['image']['uploadId'], $this->uploadStatus($first), $this->uploadStatus($second)]);
        $this->edit($id, ['imageUploadId' => null]);
        self::assertSame([null, 'TEMP'], [$this->row($id)['image'], $this->uploadStatus($second)]);
    }

    public function testWhoMayDoWhat(): void
    {
        $id = $this->category('Root');
        $calls = [
            ['POST', '/crm/categories', ['name' => 'X']],
            ['PATCH', "/crm/categories/$id", ['updatedAt' => $this->version($id), 'name' => 'X']],
            ['DELETE', "/crm/categories/$id", []],
        ];
        foreach (Permissions::defaultRoles() as $role => $permissions) {
            $staff = $this->staff($permissions);
            self::assertSame(in_array('catalog.view', $permissions, true) ? 200 : 403, $this->call('GET', '/crm/categories', staff: $staff)->status, $role);
            if (!in_array('catalog.edit', $permissions, true)) {
                foreach ($calls as [$method, $path, $body]) {
                    $this->refused('FORBIDDEN', $method, $path, $body, $staff);
                }
            }
        }
        foreach ([['GET', '/crm/categories', []], ...$calls] as [$method, $path, $body]) {
            self::assertSame(401, $this->send("$method $path", body: $body)->status);
        }
        self::assertSame("Root $this->tag", $this->row($id)['name']);
    }

    public function testARepeatedRequestAddsNothing(): void
    {
        $key = ['idempotency-key' => Uuid::v7()];
        $body = ['name' => "Once $this->tag"];
        $first = $this->ok('POST', '/crm/categories', $body, headers: $key);
        self::assertSame($first, $this->ok('POST', '/crm/categories', $body, headers: $key));
        self::assertSame($first['updatedAt'], $this->version($first['id']));
    }

    public function testOfTwoEditsOfTheSameVersionOneWins(): void
    {
        $id = $this->category('Race');
        for ($round = 0; $round < 6; $round++) {
            $version = $this->version($id);
            $answers = $this->atOnce([
                ['PATCH', "/crm/categories/$id", ['updatedAt' => $version, 'name' => "First $round"]],
                ['PATCH', "/crm/categories/$id", ['updatedAt' => $version, 'name' => "Second $round"]],
            ]);
            usort($answers, fn (array $a, array $b) => $a[0] <=> $b[0]);
            self::assertSame([200, 409], array_column($answers, 0), (string) json_encode($answers));
            $error = $answers[1][1]['error'];
            self::assertSame(['VERSION_CONFLICT', $this->version($id)], [$error['code'], $error['updatedAt']]);
            self::assertSame('This category has changed since you opened it. Load the latest version and try again.', $error['message']);
        }
    }

    public function testTwoCategoriesCanNotMoveIntoEachOther(): void
    {
        for ($round = 0; $round < 8; $round++) {
            [$a, $b] = [$this->category("A$round"), $this->category("B$round")];
            $answers = $this->atOnce([
                ['PATCH', "/crm/categories/$a", ['updatedAt' => $this->version($a), 'parentId' => $b]],
                ['PATCH', "/crm/categories/$b", ['updatedAt' => $this->version($b), 'parentId' => $a]],
            ]);
            $codes = array_column($answers, 0);
            sort($codes);
            self::assertSame([200, 422], $codes, (string) json_encode($answers));
            self::assertSame(1, $this->db->value('SELECT COUNT(*) FROM categories WHERE id IN (?, ?) AND parentId IS NULL', [$a, $b]));
        }
    }

    public function testAProductAndTheDeletionOfItsCategoryAtOnce(): void
    {
        $moving = $this->product($this->category('Home'));
        for ($round = 0; $round < 8; $round++) {
            $id = $this->category("Gone$round");
            $assign = $round % 2 === 0
                ? ['POST', '/crm/products', $this->productBody($id)]
                : ['PATCH', "/crm/products/$moving", ['version' => $this->productRow($moving)['version'], 'categoryId' => $id]];
            [$saved, $deleted] = $this->atOnce([$assign, ['DELETE', "/crm/categories/$id", []]]);
            $exists = $this->db->value('SELECT COUNT(*) FROM categories WHERE id = ?', [$id]);
            $products = $this->db->value('SELECT COUNT(*) FROM products WHERE categoryId = ?', [$id]);
            if ($saved[0] === 200) {
                self::assertSame([409, 1, 1, 1], [$deleted[0], $deleted[1]['error']['blocking']['products'] ?? null, $exists, $products], (string) json_encode([$saved, $deleted]));
            } else {
                self::assertSame([422, ['categoryId' => 'Choose one from the list.'], 200, 0, 0], [$saved[0], $saved[1]['error']['fields'] ?? null, $deleted[0], $exists, $products], (string) json_encode([$saved, $deleted]));
            }
        }
    }

    public function testAProductSavedDuringARenameGetsTheNewName(): void
    {
        $root = $this->category('Start');
        $child = $this->category('Child', ['parentId' => $root]);
        $product = $this->product($child);
        for ($round = 0; $round < 8; $round++) {
            $answers = $this->atOnce([
                ['PATCH', "/crm/categories/$root", ['updatedAt' => $this->version($root), 'name' => "Round{$round}x $this->tag"]],
                ['PATCH', "/crm/products/$product", ['version' => $this->productRow($product)['version'], 'modelNumber' => "R$round"]],
                ['POST', '/crm/products', $this->productBody($child)],
            ]);
            self::assertSame([200, 200, 200], array_column($answers, 0), (string) json_encode($answers));
            foreach ([$product, $answers[2][1]['id']] as $id) {
                self::assertStringContainsString(" child $this->tag round{$round}x $this->tag", $this->productRow($id)['searchText']);
            }
        }
    }

    private function category(string $name, array $fields = []): string
    {
        return $this->ok('POST', '/crm/categories', $fields + ['name' => "$name $this->tag"])['id'];
    }

    /** @return string the new version */
    private function edit(string $id, array $fields, ?array $staff = null): string
    {
        return $this->ok('PATCH', "/crm/categories/$id", ['updatedAt' => $this->version($id)] + $fields, $staff)['updatedAt'];
    }

    private function version(string $id): string
    {
        return Clock::toApi($this->db->value('SELECT updatedAt FROM categories WHERE id = ?', [$id]));
    }

    /** @return array<string, mixed> a top-level category as the list shows it */
    private function row(string $id): array
    {
        return array_column($this->ok('GET', '/crm/categories')['items'], null, 'id')[$id];
    }
}
