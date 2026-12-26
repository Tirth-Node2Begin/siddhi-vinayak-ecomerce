<?php

declare(strict_types=1);

namespace Tests\Http;

use App\Support\Uuid;

/** The same API through a real Apache (port 8082, on the test database). Needs: node scripts/local.mjs start */
final class ServerTest extends ApiTestCase
{
    private const SERVER = 'http://127.0.0.1:8082';

    public function testAnswersAndHeaders(): void
    {
        [$status, $headers, $body] = $this->curl('/api/v1/health');
        self::assertSame(200, $status);
        self::assertSame('ok', json_decode($body, true)['db']);
        self::assertSame(['private, no-store'], $headers['cache-control']);
        self::assertSame(['nosniff'], $headers['x-content-type-options']);
        self::assertCount(1, $headers['content-security-policy']);
        self::assertArrayNotHasKey('x-powered-by', $headers);

        // every method reaches PHP, and an unknown address gets our answer and not Apache's
        foreach (['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as $method) {
            [$status, , $body] = $this->curl('/api/v1/nothing/here/', [CURLOPT_CUSTOMREQUEST => $method]);
            self::assertSame([404, 'NOT_FOUND'], [$status, json_decode($body, true)['error']['code'] ?? $body], $method);
        }
        self::assertSame(404, $this->curl('/api/.htaccess')[0]);
    }

    public function testRulesOfTheWebsiteFolder(): void
    {
        $name = 'zz-' . bin2hex(random_bytes(6));
        $public = dirname(__DIR__, 2) . '/public';
        file_put_contents("$public/$name.html", '<!doctype html><title>x</title>');
        file_put_contents("$public/.$name", 'secret');
        try {
            [$status, $headers] = $this->curl("/$name.html");
            self::assertSame([200, ['no-cache']], [$status, $headers['cache-control']]);
            self::assertStringContainsString("default-src 'self'", $headers['content-security-policy'][0]);
            self::assertStringContainsString("frame-ancestors 'none'", $headers['content-security-policy'][0]);
            self::assertSame(['strict-origin-when-cross-origin'], $headers['referrer-policy']);
            self::assertArrayNotHasKey('strict-transport-security', $headers); // only over https

            self::assertSame(404, $this->curl("/.$name")[0]);
            self::assertSame(403, $this->curl('/media/')[0]); // no list of the files

            foreach (['www.siddhivinayak.cloud', 'siddhivinayak.cloud'] as $host) {
                [$status, $headers] = $this->curl('/x?a=1', [CURLOPT_HTTPHEADER => ["Host: $host"]]);
                self::assertSame([301, ['https://siddhivinayak.cloud/x?a=1']], [$status, $headers['location'] ?? null], $host);
            }
        } finally {
            unlink("$public/$name.html");
            unlink("$public/.$name");
        }
    }

    public function testACallerCanNotChooseTheirAddress(): void
    {
        $this->curl('/api/v1/crm/files/' . Uuid::v7(), [CURLOPT_HTTPHEADER => ["X-Forwarded-For: $this->ip", "Client-IP: $this->ip"]]);
        self::assertNull($this->db->value('SELECT points FROM rate_limits WHERE `key` = ?', ["ip:$this->ip"]));
        self::assertNotNull($this->db->value("SELECT points FROM rate_limits WHERE `key` = 'ip:127.0.0.1'"));
    }

    public function testAFullSizePhonePhotoFitsIntoTheMemory(): void
    {
        $photo = "$this->folder/24-megapixels.jpg";
        $image = imagecreatetruecolor(6000, 4000);
        for ($i = 0; $i < 400; $i++) {
            imagefilledellipse($image, random_int(0, 6000), random_int(0, 4000), 700, 500, random_int(0, 0xffffff));
        }
        imagejpeg($image, $photo, 90);
        unset($image);
        // turned a quarter, which needs the most memory
        file_put_contents($photo, self::turned((string) file_get_contents($photo), 6));

        [$status, , $body] = $this->upload('PRODUCT_IMAGE', $photo, $this->staff(['catalog.edit']));
        self::assertSame(200, $status, $body);
        ['uploadId' => $id, 'url' => $url] = json_decode($body, true);
        try {
            $row = $this->db->one('SELECT width, height FROM uploads WHERE id = ?', [$id]);
            self::assertSame(['width' => 1600, 'height' => 2400], $row);
            [$status, $headers] = $this->curl(str_replace('.webp', '-640.webp', $url));
            self::assertSame([200, ['image/webp']], [$status, $headers['content-type']]);
        } finally {
            array_map(unlink(...), glob(dirname(__DIR__, 2) . '/public' . str_replace('.webp', '-*.webp', $url)));
        }
    }

    public function testTooMuchDataGetsAClearAnswer(): void
    {
        $file = "$this->folder/large.pdf";
        foreach ([11, 12.5, 14] as $megabytes) { // above our limit, PHP's limit per file, and its limit per request
            file_put_contents($file, '%PDF-' . str_repeat('x', (int) ($megabytes * 1024 * 1024)));
            [$status, , $body] = $this->upload('PRODUCT_DATASHEET', $file, $this->staff(['catalog.edit']));
            self::assertSame([413, 'PAYLOAD_TOO_LARGE'], [$status, json_decode($body, true)['error']['code'] ?? $body], "$megabytes MB");
        }
    }

    public function testNothingInMediaRuns(): void
    {
        $file = dirname(__DIR__, 2) . '/public/media/test-' . bin2hex(random_bytes(6)) . '.php';
        file_put_contents($file, '<?php echo "it ran";');
        try {
            [$status, , $body] = $this->curl('/media/' . basename($file));
            self::assertSame(403, $status);
            self::assertStringNotContainsString('it ran', $body);
            self::assertStringNotContainsString('<?php', $body);
        } finally {
            unlink($file);
        }
    }

    public function testAProductAddressInAnotherSpellingKeepsItsQuestionMark(): void
    {
        $slug = 'fan-' . Uuid::v7();
        $this->db->insert('products', [
            'id' => Uuid::v7(), 'name' => 'Fan', 'slug' => $slug, 'isPublished' => 1, 'searchText' => 'fan',
            'brandId' => $this->db->value('SELECT id FROM brands LIMIT 1'), 'categoryId' => $this->db->value('SELECT id FROM categories LIMIT 1'),
            'hsnCode' => '8414', 'gstRateBp' => 1800, 'unit' => 'PIECE',
        ]);
        foreach (['' => '', '?v=FAN-450&utm_source=insta' => '?v=FAN-450&utm_source=insta'] as $asked => $kept) {
            [$status, $headers] = $this->curl('/product/' . strtoupper($slug) . "/$asked");
            self::assertSame([308, ["/product/$slug/$kept"]], [$status, $headers['location'] ?? null]);
        }
    }

    /** @return array{int, array<string, list<string>>, string} status, headers, body */
    private function upload(string $purpose, string $file, array $staff): array
    {
        return $this->curl('/api/v1/crm/uploads', [
            CURLOPT_POSTFIELDS => ['purpose' => $purpose, 'file' => new \CURLFile($file)],
            CURLOPT_COOKIE => "sv_staff={$staff['cookies']['sv_staff']}",
            CURLOPT_HTTPHEADER => ["Origin: {$this->config->get('APP_ORIGIN')}", 'Expect:'],
        ]);
    }

    /** @return array{int, array<string, list<string>>, string} status, headers, body */
    private function curl(string $path, array $options = []): array
    {
        $headers = [];
        $curl = curl_init(self::SERVER . $path);
        curl_setopt_array($curl, $options + [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 60,
            CURLOPT_HTTPHEADER => ["Origin: {$this->config->get('APP_ORIGIN')}"],
            CURLOPT_HEADERFUNCTION => function ($curl, string $line) use (&$headers): int {
                if (str_contains($line, ':')) {
                    [$name, $value] = explode(':', $line, 2);
                    $headers[strtolower($name)][] = trim($value);
                }

                return strlen($line);
            },
        ]);
        $body = curl_exec($curl);
        self::assertNotFalse($body, curl_error($curl) . ' (is Apache running? node scripts/local.mjs start)');

        return [curl_getinfo($curl, CURLINFO_RESPONSE_CODE), $headers, $body];
    }
}
