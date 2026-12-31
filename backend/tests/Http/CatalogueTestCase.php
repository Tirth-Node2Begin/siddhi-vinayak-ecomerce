<?php

declare(strict_types=1);

namespace Tests\Http;

use App\Http\Response;
use App\Services\PublicPageService;
use App\Support\Clock;
use App\Support\Uuid;

/** What CategoryTest and BrandTest share. Each test uses names of its own. */
abstract class CatalogueTestCase extends ApiTestCase
{
    /** Makes every name and slug of a test its own; letters first, so it reads as one word */
    protected string $tag;
    /** @var array{id: string, roleId: string, cookies: array<string, string>} */
    protected array $manager;

    protected function setUp(): void
    {
        parent::setUp();
        $this->tag = 't' . bin2hex(random_bytes(5));
        $this->manager = $this->staff(['catalog.view', 'catalog.edit']);
    }

    protected function call(string $method, string $path, array $body = [], ?array $staff = null, array $headers = []): Response
    {
        return $this->send("$method $path", headers: $headers + ['idempotency-key' => Uuid::v7()], cookies: ($staff ?? $this->manager)['cookies'], body: $body);
    }

    /** @return array<string, mixed> */
    protected function ok(string $method, string $path, array $body = [], ?array $staff = null, array $headers = []): array
    {
        $answer = $this->call($method, $path, $body, $staff, $headers);
        self::assertSame(200, $answer->status, "$method $path: $answer->body");

        return json_decode($answer->body, true);
    }

    /** @return array<string, mixed> the error */
    protected function refused(string $code, string $method, string $path, array $body = [], ?array $staff = null, array $headers = []): array
    {
        $answer = $this->call($method, $path, $body, $staff, $headers);
        self::assertSame($code, self::code($answer), "$method $path: $answer->body");

        return json_decode($answer->body, true)['error'];
    }

    protected function product(string $categoryId, ?string $brandId = null, array $fields = []): string
    {
        return $this->ok('POST', '/crm/products', $this->productBody($categoryId, $brandId, $fields))['id'];
    }

    /** @return array<string, mixed> */
    protected function productBody(string $categoryId, ?string $brandId = null, array $fields = []): array
    {
        return $fields + [
            'name' => "Lamp $this->tag",
            'slug' => 'lamp-' . Uuid::v7(),
            'brandId' => $brandId ?? $this->db->value("SELECT id FROM brands WHERE slug = 'philips'"),
            'categoryId' => $categoryId,
            'modelNumber' => "M-$this->tag",
            'hsnCode' => '940542',
            'gstRateBp' => 1800,
            'unit' => 'PIECE',
        ];
    }

    /** @return array<string, mixed> the columns a rename or move must leave alone, and the search text */
    protected function productRow(string $id): array
    {
        return $this->db->one('SELECT searchText, version, updatedAt, updatedById FROM products WHERE id = ?', [$id]);
    }

    /** An upload as POST /crm/uploads leaves it, without the file itself. */
    protected function file(string $purpose, ?array $staff = null, array $changes = []): string
    {
        $id = Uuid::v7();
        $this->db->insert('uploads', $changes + [
            'id' => $id, 'purpose' => $purpose, 'isPrivate' => false, 'storageKey' => "test/$id.webp", 'originalName' => 'test.file',
            'mimeType' => 'image/webp', 'sizeBytes' => 1, 'sha256' => str_repeat('0', 64),
            'uploadedByStaffId' => ($staff ?? $this->manager)['id'], 'expiresAt' => Clock::now()->modify('+1 hour'),
        ]);

        return $id;
    }

    protected function uploadStatus(string $id): string
    {
        return $this->db->value('SELECT status FROM uploads WHERE id = ?', [$id]);
    }

    /** @return array<string, string> what each unusable picture is => its ID */
    protected function unusableFiles(string $purpose, string $otherPurpose): array
    {
        return [
            'of another staff member' => $this->file($purpose, $this->staff(['catalog.edit'])),
            'too old' => $this->file($purpose, changes: ['expiresAt' => Clock::now()->modify('-1 second')]),
            'for something else' => $this->file($otherPurpose),
            'in use' => $this->file($purpose, changes: ['status' => 'ATTACHED', 'expiresAt' => null]),
            'unknown' => Uuid::v7(),
        ];
    }

    /** @return array{status: int, location?: string, html?: string} what a visitor gets for an address of the store */
    protected function visit(string $path): array
    {
        foreach (['category', 'brand'] as $kind) {
            @mkdir("$this->folder/$kind");
            file_put_contents("$this->folder/$kind/index.html", '<title>x</title>');
        }
        file_put_contents("$this->folder/404.html", 'not here');

        return (new PublicPageService($this->db, 'https://shop.example', $this->folder))->answer($path);
    }

    /** @return list<array<string, mixed>> */
    protected function audit(string $entityId): array
    {
        return array_map(
            fn (array $row) => ['before' => json_decode($row['before'] ?? 'null', true), 'after' => json_decode($row['after'] ?? 'null', true)] + $row,
            $this->db->all('SELECT action, entityType, staffId, `before`, `after` FROM audit_logs WHERE entityId = ? ORDER BY createdAt, id', [$entityId]),
        );
    }

    /**
     * Needs Apache: node scripts/local.mjs start
     *
     * @param list<array{string, string, array<string, mixed>}> $calls method, path, body
     * @return list<array{int, array<string, mixed>}> status and answer
     */
    protected function atOnce(array $calls): array
    {
        $multi = curl_multi_init();
        $handles = [];
        foreach ($calls as [$method, $path, $body]) {
            $handles[] = $curl = curl_init("http://127.0.0.1:8082/api/v1$path");
            curl_setopt_array($curl, [
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_TIMEOUT => 30,
                CURLOPT_CUSTOMREQUEST => $method,
                CURLOPT_POSTFIELDS => json_encode((object) $body),
                CURLOPT_COOKIE => "sv_staff={$this->manager['cookies']['sv_staff']}",
                CURLOPT_HTTPHEADER => ["Origin: {$this->config->get('APP_ORIGIN')}", 'Content-Type: application/json', 'Idempotency-Key: ' . Uuid::v7()],
            ]);
            curl_multi_add_handle($multi, $curl);
        }
        do {
            curl_multi_exec($multi, $running);
            curl_multi_select($multi);
        } while ($running > 0);

        return array_map(
            fn (\CurlHandle $curl) => [curl_getinfo($curl, CURLINFO_RESPONSE_CODE), json_decode((string) curl_multi_getcontent($curl), true) ?? []],
            $handles,
        );
    }
}
