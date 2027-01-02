<?php

declare(strict_types=1);

namespace App;

use App\Auth\Cookies;
use App\Auth\StaffSessions;
use App\Auth\StoreSessions;
use App\Http\Idempotency;
use App\Http\RateLimit;
use App\Http\Response;
use App\Rbac\StaffPolicy;
use App\Services\ActivityQueryService;
use App\Services\AuditService;
use App\Services\BuyerAccountService;
use App\Services\CategoryService;
use App\Services\CustomerQueryService;
use App\Services\EnquiryService;
use App\Services\InventoryQueryService;
use App\Services\NotificationService;
use App\Services\OrderQueryService;
use App\Services\OrderService;
use App\Services\ProductQueryService;
use App\Services\ProductService;
use App\Services\PurchaseQueryService;
use App\Services\PurchaseService;
use App\Services\RetailerQueryService;
use App\Services\RetailerService;
use App\Services\RoleService;
use App\Services\SettingsService;
use App\Services\StaffAuthService;
use App\Services\StaffService;
use App\Services\StockService;
use App\Services\StoreCatalogue;
use App\Services\UploadService;
use App\Services\VendorQueryService;
use App\Services\VendorService;
use App\Support\Db;
use App\Support\Log;

/** Makes the shared objects. The database is connected on first use, so /health can say that it is down. */
final class App
{
    public readonly Log $log;
    public readonly Cookies $cookies;
    private ?Db $db;

    public function __construct(public readonly Config $config, ?Db $db = null)
    {
        $this->db = $db;
        $this->log = new Log($config);
        $this->cookies = new Cookies($config);
    }

    public function db(): Db
    {
        return $this->db ??= Db::connect($this->config);
    }

    /** The answer of GET /health. start.bat recognises each API of ours by $name. */
    public function health(string $name): Response
    {
        try {
            $this->db()->value('SELECT 1');
        } catch (\PDOException $error) {
            $this->log->error($error, 'health');

            return Response::json(['app' => $name, 'status' => 'error', 'db' => 'error'], 503);
        }
        // the release writes version.txt
        $version = dirname(__DIR__) . '/version.txt';

        return Response::json([
            'app' => $name, 'status' => 'ok', 'db' => 'ok',
            'version' => is_file($version) ? trim((string) file_get_contents($version)) : 'dev',
        ]);
    }

    public function staffSessions(): StaffSessions
    {
        return new StaffSessions($this->db());
    }

    public function storeSessions(): StoreSessions
    {
        return new StoreSessions($this->db());
    }

    public function rateLimit(): RateLimit
    {
        return new RateLimit($this->db());
    }

    public function idempotency(): Idempotency
    {
        return new Idempotency($this->db());
    }

    public function audit(): AuditService
    {
        return new AuditService($this->db());
    }

    public function staffAuth(): StaffAuthService
    {
        return new StaffAuthService($this->db(), $this->staffSessions(), $this->rateLimit(), $this->notifications(), $this->audit());
    }

    public function staffPolicy(): StaffPolicy
    {
        return new StaffPolicy($this->db(), $this->staffSessions());
    }

    public function staff(): StaffService
    {
        return new StaffService($this->db(), $this->staffPolicy(), $this->staffSessions(), $this->audit());
    }

    public function roles(): RoleService
    {
        return new RoleService($this->db(), $this->staffPolicy(), $this->audit());
    }

    public function settings(): SettingsService
    {
        return new SettingsService($this->db(), $this->staffSessions(), $this->audit());
    }

    public function activity(): ActivityQueryService
    {
        return new ActivityQueryService($this->db());
    }

    public function uploads(): UploadService
    {
        return new UploadService($this->db(), $this->config);
    }

    public function notifications(): NotificationService
    {
        return new NotificationService($this->db());
    }

    public function storeCatalogue(): StoreCatalogue
    {
        return new StoreCatalogue($this->db(), $this->log);
    }

    public function enquiries(): EnquiryService
    {
        return new EnquiryService($this->db(), $this->audit(), $this->rateLimit());
    }

    public function orderQueries(): OrderQueryService
    {
        return new OrderQueryService($this->db());
    }

    public function orders(): OrderService
    {
        return new OrderService($this->db(), $this->stock(), $this->notifications(), $this->audit(), $this->rateLimit());
    }

    public function buyers(): BuyerAccountService
    {
        return new BuyerAccountService($this->db(), $this->storeSessions(), $this->rateLimit());
    }

    public function customerQueries(): CustomerQueryService
    {
        return new CustomerQueryService($this->db());
    }

    public function retailerQueries(): RetailerQueryService
    {
        return new RetailerQueryService($this->db());
    }

    public function retailers(): RetailerService
    {
        return new RetailerService($this->db(), $this->storeSessions(), $this->notifications(), $this->audit());
    }

    public function categories(): CategoryService
    {
        return new CategoryService($this->db(), $this->audit());
    }

    public function inventoryQueries(): InventoryQueryService
    {
        return new InventoryQueryService($this->db());
    }

    public function stock(): StockService
    {
        return new StockService($this->db(), $this->audit());
    }

    public function vendorQueries(): VendorQueryService
    {
        return new VendorQueryService($this->db());
    }

    public function vendors(): VendorService
    {
        return new VendorService($this->db(), $this->audit());
    }

    public function purchaseQueries(): PurchaseQueryService
    {
        return new PurchaseQueryService($this->db());
    }

    public function purchases(): PurchaseService
    {
        return new PurchaseService($this->db(), $this->stock(), $this->audit());
    }

    public function products(): ProductService
    {
        return new ProductService($this->db(), $this->audit());
    }

    public function productQueries(): ProductQueryService
    {
        return new ProductQueryService($this->db());
    }
}
