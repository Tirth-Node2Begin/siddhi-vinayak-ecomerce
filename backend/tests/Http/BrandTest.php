<?php

declare(strict_types=1);

namespace Tests\Http;

use App\Rbac\Permissions;
use App\Support\Clock;
use App\Support\Uuid;
use PHPUnit\Framework\Attributes\DataProvider;

/** Brands in the CRM (backend.md §8.8). */
final class BrandTest extends CatalogueTestCase
{
    private string $category;

    protected function setUp(): void
    {
        parent::setUp();
        $this->category = $this->db->value("SELECT id FROM categories WHERE slug = 'street-lights'");
    }

    public function testABrandWithItsLogoAndCounts(): void
    {
        ['uploadId' => $logo, 'url' => $url] = $this->uploaded('BRAND_LOGO', self::png());
        $id = $this->ok('POST', '/crm/brands', ['name' => "  Volt $this->tag ", 'logoUploadId' => $logo])['id'];
        $this->product($this->category, $id);
        $archived = $this->product($this->category, $id);
        $this->ok('POST', "/crm/products/$archived/archive", ['version' => 1]);

        $row = $this->row($id);
        self::assertSame([
            'id' => $id, 'name' => "Volt $this->tag", 'slug' => "volt-$this->tag", 'isActive' => true,
            'logo' => ['uploadId' => $logo, 'url' => $url], 'productCount' => 1, 'archivedCount' => 1, 'updatedAt' => $this->version($id),
        ], $row);
        foreach (['' => 'productCount', '&state=archived' => 'archivedCount'] as $state => $count) {
            self::assertSame($this->ok('GET', "/crm/products?brand=$id$state")['total'], $row[$count]);
        }
        $log = $this->audit($id);
        self::assertSame(['brand.created', 'brand'], [$log[0]['action'], $log[0]['entityType']]);
    }

    public function testNameAndAddressAreUnique(): void
    {
        $this->brand('Électro');
        $id = $this->brand('Other');
        $name = ['name' => 'Another brand already has this name.'];
        $slug = ['slug' => 'Another brand already uses this address.'];
        foreach (["électro $this->tag", "ELECTRO $this->tag", " electro $this->tag "] as $same) {
            self::assertSame($name, $this->refused('CONFLICT', 'POST', '/crm/brands', ['name' => $same, 'slug' => "free-$this->tag"])['fields'], $same);
            self::assertSame($name, $this->refused('CONFLICT', 'PATCH', "/crm/brands/$id", ['updatedAt' => $this->version($id), 'name' => $same])['fields'], $same);
        }
        self::assertSame($slug, $this->refused('CONFLICT', 'POST', '/crm/brands', ['name' => "Free $this->tag", 'slug' => "other-$this->tag"])['fields']);
        self::assertSame($name + $slug, $this->refused('CONFLICT', 'POST', '/crm/brands', ['name' => "Electro $this->tag", 'slug' => "other-$this->tag"])['fields']);

        $this->edit($id, ['name' => "OTHER $this->tag"]); // its own name in capitals
        self::assertSame(["OTHER $this->tag", "other-$this->tag"], [$this->row($id)['name'], $this->row($id)['slug']]);

        // an old address counts too, together with the name
        $this->edit($id, ['slug' => "new-$this->tag"]);
        self::assertSame($name + $slug, $this->refused('CONFLICT', 'POST', '/crm/brands', ['name' => "Electro $this->tag", 'slug' => "other-$this->tag"])['fields']);
        self::assertSame($slug, $this->refused('CONFLICT', 'POST', '/crm/brands', ['name' => "Free $this->tag", 'slug' => "other-$this->tag"])['fields']);
        self::assertSame(['status' => 308, 'location' => "/brand/new-$this->tag/"], $this->visit("/brand/other-$this->tag/"));
        $this->edit($id, ['slug' => "other-$this->tag"]);
        self::assertSame("/brand/other-$this->tag/", $this->visit("/brand/new-$this->tag/")['location']);
        self::assertSame(200, $this->visit("/brand/other-$this->tag/")['status']);
    }

    public function testARenameReachesTheSearchAndNothingElse(): void
    {
        $id = $this->brand('Before');
        $product = $this->product($this->category, $id);
        $old = $this->productRow($product);
        $this->edit($id, ['name' => "After $this->tag"]);
        self::assertSame(['searchText' => str_replace('before', 'after', $old['searchText'])] + $old, $this->productRow($product));
        self::assertSame([$product], array_column($this->ok('GET', "/crm/products?q=afte+$this->tag")['items'], 'id'));
        self::assertSame(0, $this->ok('GET', "/crm/products?q=before+$this->tag")['total']);
        self::assertSame([['name' => "Before $this->tag"], ['name' => "After $this->tag"]], [$this->audit($id)[1]['before'], $this->audit($id)[1]['after']]);
    }

    public function testSwitchingOffAndOnAgain(): void
    {
        $id = $this->brand('Switch');
        $product = $this->product($this->category, $id);
        $this->edit($id, ['isActive' => false]);
        self::assertSame([false, 1], [$this->row($id)['isActive'], $this->row($id)['productCount']]);
        $this->ok('PATCH', "/crm/products/$product", ['version' => 1, 'brandId' => $id, 'modelNumber' => 'M2']); // keeps it
        self::assertSame(['brandId'], array_keys($this->refused('VALIDATION_FAILED', 'POST', '/crm/products', $this->productBody($this->category, $id))['fields']));
        $other = $this->product($this->category);
        self::assertSame(['brandId'], array_keys($this->refused('VALIDATION_FAILED', 'PATCH', "/crm/products/$other", ['version' => 1, 'brandId' => $id])['fields']));

        $this->edit($id, ['isActive' => true]);
        $this->ok('PATCH', "/crm/products/$other", ['version' => 1, 'brandId' => $id]);
        $log = $this->audit($id);
        self::assertSame(['brand.created', 'brand.deactivated', 'brand.reactivated'], array_column($log, 'action'));
        self::assertSame([['isActive' => true], ['isActive' => false]], [$log[1]['before'], $log[1]['after']]);
    }

    public function testLogos(): void
    {
        $first = $this->file('BRAND_LOGO');
        $id = $this->brand('Logo', ['logoUploadId' => $first]);
        foreach ($this->unusableFiles('BRAND_LOGO', 'CATEGORY_IMAGE') as $which => $upload) {
            $wrong = ['logoUploadId' => 'This picture is no longer available. Upload it again.'];
            self::assertSame($wrong, $this->refused('VALIDATION_FAILED', 'PATCH', "/crm/brands/$id", ['updatedAt' => $this->version($id), 'logoUploadId' => $upload])['fields'], $which);
            self::assertSame($wrong, $this->refused('VALIDATION_FAILED', 'POST', '/crm/brands', ['name' => "X $this->tag", 'logoUploadId' => $upload])['fields'], $which);
        }
        $second = $this->file('BRAND_LOGO');
        $this->brand('Taken');
        $this->refused('CONFLICT', 'PATCH', "/crm/brands/$id", ['updatedAt' => $this->version($id), 'logoUploadId' => $second, 'name' => "Taken $this->tag"]);
        self::assertSame([$first, 'ATTACHED', 'TEMP'], [$this->row($id)['logo']['uploadId'], $this->uploadStatus($first), $this->uploadStatus($second)]);

        $this->edit($id, ['logoUploadId' => $first]);
        $before = $this->version($id);
        self::assertNotSame($before, $this->edit($id, ['logoUploadId' => $second]));
        self::assertSame([$second, 'TEMP', 'ATTACHED'], [$this->row($id)['logo']['uploadId'], $this->uploadStatus($first), $this->uploadStatus($second)]);
        $this->edit($id, ['logoUploadId' => null]);
        self::assertSame([null, 'TEMP'], [$this->row($id)['logo'], $this->uploadStatus($second)]);
    }

    public function testFilesThatAreNoLogo(): void
    {
        self::assertSame('UNSUPPORTED_FILE_TYPE', $this->uploaded('BRAND_LOGO', '<svg xmlns="http://www.w3.org/2000/svg"/>')['error']['code']);
        self::assertSame('PAYLOAD_TOO_LARGE', $this->uploaded('BRAND_LOGO', self::png() . str_repeat('x', 5 * 1024 * 1024))['error']['code']);
        self::assertSame('PAYLOAD_TOO_LARGE', $this->uploaded('CATEGORY_IMAGE', self::png() . str_repeat('x', 5 * 1024 * 1024))['error']['code']);
    }

    #[DataProvider('wrongFields')]
    public function testRefusesWrongFields(array $body, array $fields): void
    {
        $id = $this->brand('Fine');
        self::assertSame($fields, array_keys($this->refused('VALIDATION_FAILED', 'PATCH', "/crm/brands/$id", $body + ['updatedAt' => $this->version($id)])['fields']));
        self::assertSame($fields, array_keys($this->refused('VALIDATION_FAILED', 'POST', '/crm/brands', $body + ['name' => "X $this->tag"])['fields']));
    }

    public static function wrongFields(): array
    {
        return [
            'long values, both named' => [['name' => str_repeat('n', 81), 'slug' => str_repeat('s', 101)], ['name', 'slug']],
            'no name' => [['name' => ' '], ['name']],
            'not an ID' => [['logoUploadId' => 'x'], ['logoUploadId']],
            'status' => [['isActive' => 'no'], ['isActive']],
        ];
    }

    public function testWhoMayDoWhat(): void
    {
        $id = $this->brand('Mine');
        $calls = [['POST', '/crm/brands', ['name' => 'X']], ['PATCH', "/crm/brands/$id", ['updatedAt' => $this->version($id), 'isActive' => false]]];
        foreach (Permissions::defaultRoles() as $role => $permissions) {
            $staff = $this->staff($permissions);
            self::assertSame(in_array('catalog.view', $permissions, true) ? 200 : 403, $this->call('GET', '/crm/brands', staff: $staff)->status, $role);
            if (!in_array('catalog.edit', $permissions, true)) {
                foreach ($calls as [$method, $path, $body]) {
                    $this->refused('FORBIDDEN', $method, $path, $body, $staff);
                }
            }
        }
        foreach ([['GET', '/crm/brands', []], ...$calls] as [$method, $path, $body]) {
            self::assertSame(401, $this->send("$method $path", body: $body)->status);
        }
        self::assertTrue($this->row($id)['isActive']);
        $this->refused('NOT_FOUND', 'PATCH', '/crm/brands/' . Uuid::v7(), ['updatedAt' => 'x']);
    }

    public function testARepeatedRequestAddsNothing(): void
    {
        $key = ['idempotency-key' => Uuid::v7()];
        $first = $this->ok('POST', '/crm/brands', ['name' => "Once $this->tag"], headers: $key);
        self::assertSame($first, $this->ok('POST', '/crm/brands', ['name' => "Once $this->tag"], headers: $key));
    }

    public function testTwoPeopleAtOnce(): void
    {
        $id = $this->brand('Race');
        $product = $this->product($this->category, $id);
        for ($round = 0; $round < 8; $round++) {
            $version = $this->version($id);
            $answers = $this->atOnce([
                ['PATCH', "/crm/brands/$id", ['updatedAt' => $version, 'name' => "First{$round}x $this->tag"]],
                ['PATCH', "/crm/brands/$id", ['updatedAt' => $version, 'name' => "Second{$round}x $this->tag"]],
                ['PATCH', "/crm/products/$product", ['version' => $this->productRow($product)['version'], 'modelNumber' => "R$round"]],
                ['POST', '/crm/products', $this->productBody($this->category, $id)],
            ]);
            $codes = array_column(array_slice($answers, 0, 2), 0);
            sort($codes);
            self::assertSame([200, 409, 200, 200], [...$codes, $answers[2][0], $answers[3][0]], (string) json_encode($answers));
            $conflict = $answers[$answers[0][0] === 409 ? 0 : 1][1]['error'];
            self::assertSame(['VERSION_CONFLICT', $this->version($id)], [$conflict['code'], $conflict['updatedAt']]);
            foreach ([$product, $answers[3][1]['id']] as $one) {
                self::assertStringContainsString(' ' . strtolower($this->row($id)['name']) . ' ', $this->productRow($one)['searchText']);
            }

            $both = $this->atOnce(array_fill(0, 2, ['POST', '/crm/brands', ['name' => "Twin $round $this->tag"]]));
            $codes = array_column($both, 0);
            sort($codes);
            self::assertSame([200, 409], $codes, (string) json_encode($both));
            self::assertSame(['name', 'slug'], array_keys($both[$both[0][0] === 409 ? 0 : 1][1]['error']['fields']));
        }
    }

    private function brand(string $name, array $fields = []): string
    {
        return $this->ok('POST', '/crm/brands', $fields + ['name' => "$name $this->tag"])['id'];
    }

    /** @return string the new version */
    private function edit(string $id, array $fields): string
    {
        return $this->ok('PATCH', "/crm/brands/$id", ['updatedAt' => $this->version($id)] + $fields)['updatedAt'];
    }

    private function version(string $id): string
    {
        return Clock::toApi($this->db->value('SELECT updatedAt FROM brands WHERE id = ?', [$id]));
    }

    /** @return array<string, mixed> */
    private function row(string $id): array
    {
        return array_column($this->ok('GET', '/crm/brands')['items'], null, 'id')[$id];
    }

    /** @return array<string, mixed> the answer of POST /crm/uploads */
    private function uploaded(string $purpose, string $content): array
    {
        $path = "$this->folder/upload.tmp";
        file_put_contents($path, $content);

        return json_decode($this->send(
            'POST /crm/uploads',
            cookies: $this->manager['cookies'],
            form: ['purpose' => $purpose],
            file: ['tmp_name' => $path, 'name' => 'logo.png', 'error' => UPLOAD_ERR_OK, 'size' => strlen($content)],
        )->body, true);
    }

    private static function png(): string
    {
        ob_start();
        imagepng(imagecreatetruecolor(8, 8));

        return (string) ob_get_clean();
    }
}
