<?php

declare(strict_types=1);

namespace Tests\Http;

use App\App;
use App\Config;
use App\Http\Context;
use App\Http\Request;
use App\Http\Response;
use App\Http\Router;
use App\Support\Clock;
use App\Support\Db;
use App\Support\Uuid;
use PHPUnit\Framework\TestCase;
use Tests\TestDatabase;

/** Sends requests straight to the router. Files go to a folder of their own, removed after each test. */
abstract class ApiTestCase extends TestCase
{
    protected App $app;
    protected Db $db;
    protected Config $config;
    protected string $folder;
    /** An address no other test uses, because calls are counted per address */
    protected string $ip;

    protected function setUp(): void
    {
        $this->folder = strtr(sys_get_temp_dir(), '\\', '/') . '/sv-test-' . bin2hex(random_bytes(6));
        mkdir($this->folder);
        $this->ip = '10.' . implode('.', [random_int(0, 255), random_int(0, 255), random_int(1, 254)]);
        $this->db = TestDatabase::app();
        $this->config = new Config($this->settings());
        $this->app = new App($this->config, $this->db);
    }

    /** @return array<string, mixed> the values of config.php, for a test that needs them slightly different */
    protected function settings(): array
    {
        return [
            ...require dirname(__DIR__, 2) . '/config.php',
            'DB_NAME' => 'sv_test',
            'STORAGE_DIR' => "$this->folder/storage",
            'MEDIA_DIR' => "$this->folder/media",
        ];
    }

    protected function tearDown(): void
    {
        Clock::fix(null);
        $files = new \RecursiveIteratorIterator(
            new \RecursiveDirectoryIterator($this->folder, \FilesystemIterator::SKIP_DOTS),
            \RecursiveIteratorIterator::CHILD_FIRST,
        );
        // "@": on Windows the virus scanner may still hold a new file; then the folder just stays in .local/tmp
        foreach ($files as $file) {
            $file->isDir() ? @rmdir($file->getPathname()) : @unlink($file->getPathname());
        }
        @rmdir($this->folder);
    }

    /**
     * @param string $line 'POST /crm/uploads?x=1'
     * @param array<string, array<string, mixed>>|null $routes null = the real ones
     * @param array<string, string> $headers added to the ones a page of our own site sends
     * @param array<string, string> $cookies
     * @param array<string, mixed>|string $body
     * @param array<string, string> $form
     */
    protected function send(
        string $line,
        ?array $routes = null,
        array $headers = [],
        array $cookies = [],
        array|string $body = [],
        array $form = [],
        ?array $file = null,
    ): Response {
        [$method, $address] = explode(' ', $line, 2);
        [$path, $query] = explode('?', $address, 2) + [1 => ''];
        $isUpload = $form !== [] || $file !== null;
        $request = new Request(
            $method,
            $path,
            new Context('req_test', $this->ip),
            $headers + [
                'origin' => $this->config->get('APP_ORIGIN'),
                'content-type' => $isUpload ? 'multipart/form-data; boundary=x' : 'application/json',
            ],
            $cookies,
            $query,
            is_string($body) ? $body : (string) json_encode((object) $body),
            $form,
            $file,
        );

        return (new Router($this->app, $routes ?? (require dirname(__DIR__, 2) . '/src/routes.php')($this->app)))->handle($request);
    }

    /** The code of an error answer, or "200" and so on. */
    protected static function code(Response $response): string
    {
        return json_decode($response->body, true)['error']['code'] ?? (string) $response->status;
    }

    /**
     * Adds a staff member with a role of their own and logs them in.
     *
     * @param list<string> $permissions
     * @param array<string, mixed> $staff columns that differ from an ordinary active member
     * @return array{id: string, roleId: string, cookies: array<string, string>}
     */
    protected function staff(array $permissions = [], array $staff = []): array
    {
        $id = Uuid::v7();
        $roleId = Uuid::v7();
        $this->db->insert('roles', ['id' => $roleId, 'name' => "Test $roleId"]);
        foreach ($permissions as $permission) {
            $this->db->insert('role_permissions', ['roleId' => $roleId, 'permissionKey' => $permission]);
        }
        $this->db->insert('staff', $staff + [
            'id' => $id,
            'name' => 'Test Staff',
            'email' => "$id@example.com",
            'passwordHash' => 'x',
            'mustChangePassword' => false,
            'roleId' => $roleId,
        ]);

        return ['id' => $id, 'roleId' => $roleId, 'cookies' => ['sv_staff' => $this->app->staffSessions()->start($id, new Context('req_test', $this->ip))]];
    }

    /**
     * Adds a customer, or with $retailerStatus a retailer, and logs them in.
     *
     * @return array{id: string, cookies: array<string, string>}
     */
    protected function buyer(?string $retailerStatus = null, bool $full = true): array
    {
        $id = Uuid::v7();
        $this->db->insert('users', [
            'id' => $id,
            'type' => $retailerStatus === null ? 'CUSTOMER' : 'RETAILER',
            'name' => 'Test Buyer',
            'email' => "$id@example.com",
            'passwordHash' => 'x',
        ]);
        if ($retailerStatus !== null) {
            $pan = 'ABCDE' . random_int(1000, 9999) . chr(random_int(65, 90));
            $this->db->insert('retailer_profiles', [
                'id' => Uuid::v7(),
                'userId' => $id,
                'businessName' => 'Test Electricals',
                'businessType' => 'RETAIL_SHOP',
                'gstin' => "24{$pan}1Z" . random_int(0, 9),
                'pan' => $pan,
                'addressLine1' => '1 Test Road',
                'city' => 'Vadodara',
                'stateCode' => '24',
                'pincode' => '390001',
                'status' => $retailerStatus,
                'rejectionReason' => $retailerStatus === 'REJECTED' ? 'Test' : null,
            ]);
        }

        return ['id' => $id, 'cookies' => ['sv_session' => $this->app->storeSessions()->start($id, $full, new Context('req_test', $this->ip))]];
    }

    /** Adds the note a phone puts into a photo that was taken with the phone turned (EXIF orientation, 1 to 8). */
    protected static function turned(string $jpeg, int $orientation): string
    {
        $exif = "Exif\x00\x00MM\x00\x2a\x00\x00\x00\x08\x00\x01\x01\x12\x00\x03\x00\x00\x00\x01" . pack('n', $orientation) . "\x00\x00\x00\x00\x00\x00";

        return substr($jpeg, 0, 2) . "\xff\xe1" . pack('n', strlen($exif) + 2) . $exif . substr($jpeg, 2);
    }
}
