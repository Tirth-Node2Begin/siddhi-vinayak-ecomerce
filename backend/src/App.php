<?php

declare(strict_types=1);

namespace App;

use App\Auth\Cookies;
use App\Auth\StaffSessions;
use App\Auth\StoreSessions;
use App\Http\Idempotency;
use App\Http\RateLimit;
use App\Services\AuditService;
use App\Services\BrandService;
use App\Services\CategoryService;
use App\Services\CustomerQueryService;
use App\Services\InventoryQueryService;
use App\Services\NotificationService;
use App\Services\OrderQueryService;
use App\Services\ProductQueryService;
use App\Services\ProductService;
use App\Services\PurchaseQueryService;
use App\Services\PurchaseService;
use App\Services\RetailerQueryService;
use App\Services\RetailerService;
use App\Services\StaffAuthService;
use App\Services\StockService;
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
        return new StaffAuthService($this->db(), $this->staffSessions(), $this->rateLimit(), $this->audit());
    }

    public function uploads(): UploadService
    {
        return new UploadService($this->db(), $this->config);
    }

    public function notifications(): NotificationService
    {
        return new NotificationService($this->db());
    }

    public function orderQueries(): OrderQueryService
    {
        return new OrderQueryService($this->db());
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

    public function brands(): BrandService
    {
        return new BrandService($this->db(), $this->audit());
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
