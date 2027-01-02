<?php

declare(strict_types=1);

use App\App;
use App\Auth\Cookies;
use App\Auth\StaffSessions;
use App\Http\Request;
use App\Http\Response;
use App\Services\StaffAuthService;
use App\Validators\ActivityQueryValidator;
use App\Validators\CategoryCreateValidator;
use App\Validators\CategoryUpdateValidator;
use App\Validators\CustomerDetailQueryValidator;
use App\Validators\CustomerListQueryValidator;
use App\Validators\EnquiryListQueryValidator;
use App\Validators\EnquiryUpdateValidator;
use App\Validators\FileQueryValidator;
use App\Validators\InventoryListQueryValidator;
use App\Validators\MovementListQueryValidator;
use App\Validators\OrderCancelValidator;
use App\Validators\OrderListQueryValidator;
use App\Validators\OrderStepValidator;
use App\Validators\PasswordChangeValidator;
use App\Validators\ProductCreateValidator;
use App\Validators\ProductImagesValidator;
use App\Validators\ProductListQueryValidator;
use App\Validators\ProductSpecsValidator;
use App\Validators\ProductUpdateValidator;
use App\Validators\ProductVersionValidator;
use App\Validators\PurchaseCreateValidator;
use App\Validators\PurchaseListQueryValidator;
use App\Validators\PurchaseUpdateValidator;
use App\Validators\PurchaseVersionValidator;
use App\Validators\RetailerListQueryValidator;
use App\Validators\RetailerReasonValidator;
use App\Validators\RetailerStepValidator;
use App\Validators\RoleChangesValidator;
use App\Validators\RoleValidator;
use App\Validators\SettingValidator;
use App\Validators\StaffChangesValidator;
use App\Validators\StaffListQueryValidator;
use App\Validators\StaffLoginValidator;
use App\Validators\StaffUploadValidator;
use App\Validators\StaffValidator;
use App\Validators\StockAdjustValidator;
use App\Validators\VariantCreateValidator;
use App\Validators\VariantPricesValidator;
use App\Validators\VariantUpdateValidator;
use App\Validators\VendorCreateValidator;
use App\Validators\VendorListQueryValidator;
use App\Validators\VendorUpdateValidator;

// Every endpoint of the staff API (backend.md §8). The website has its own: website-routes.php. What the keys mean: Http/Router.php
return fn (App $app): array => [
    'GET /health' => [
        'access' => 'public',
        'handler' => fn () => $app->health('siddhi-vinayak'),
    ],

    // ---- CRM: login ----

    'POST /crm/auth/login' => [
        'access' => 'public',
        'body' => StaffLoginValidator::class,
        'handler' => function (Request $r) use ($app) {
            [$token, $actor] = $app->staffAuth()->login($r->body['email'], $r->body['password'], $r->ctx);
            // whoever was logged in on this browser before isn't any more
            $before = $app->staffSessions()->find($app->cookies->read($r, Cookies::STAFF));
            if ($before !== null) {
                $app->staffSessions()->end($before->sessionId);
            }

            return Response::json(StaffAuthService::me($actor))
                ->withCookie($app->cookies->set(Cookies::STAFF, $token, StaffSessions::MAX_SECONDS));
        },
    ],
    'POST /crm/auth/logout' => [
        'access' => 'staff-session',
        'handler' => function (Request $r) use ($app) {
            $app->staffSessions()->end($r->actor->sessionId);

            return Response::json(new stdClass())->withCookie($app->cookies->clear(Cookies::STAFF));
        },
    ],
    'GET /crm/auth/me' => [
        'access' => 'staff-session',
        'handler' => fn (Request $r) => StaffAuthService::me($r->actor),
    ],
    'POST /crm/auth/password/change' => [
        'access' => 'staff-session',
        'body' => PasswordChangeValidator::class,
        'handler' => fn (Request $r) => $app->staffAuth()->changePassword($r->actor, $r->ctx, $r->body['currentPassword'], $r->body['newPassword']),
    ],

    // ---- CRM: catalogue ----

    'GET /crm/products' => [
        'access' => ['staff' => 'catalog.view'],
        'query' => ProductListQueryValidator::class,
        'handler' => fn (Request $r) => $app->productQueries()->list($r->actor, $r->query),
    ],
    'POST /crm/products' => [
        'access' => ['staff' => 'catalog.edit'],
        'body' => ProductCreateValidator::class,
        'idempotent' => true,
        'handler' => fn (Request $r) => $app->products()->create($r->actor, $r->ctx, $r->body),
    ],
    'GET /crm/products/{id}' => [
        'access' => ['staff' => 'catalog.view'],
        'params' => ['id' => 'uuid'],
        'handler' => fn (Request $r) => $app->productQueries()->detail($r->actor, $r->params['id']),
    ],
    'PATCH /crm/products/{id}' => [
        'access' => ['staff' => 'catalog.edit'],
        'params' => ['id' => 'uuid'],
        'body' => ProductUpdateValidator::class,
        'handler' => fn (Request $r) => $app->products()->update($r->actor, $r->ctx, $r->params['id'], $r->body),
    ],
    'PUT /crm/products/{id}/images' => [
        'access' => ['staff' => 'catalog.edit'],
        'params' => ['id' => 'uuid'],
        'body' => ProductImagesValidator::class,
        'handler' => fn (Request $r) => $app->products()->saveImages($r->actor, $r->ctx, $r->params['id'], $r->body),
    ],
    'PUT /crm/products/{id}/specs' => [
        'access' => ['staff' => 'catalog.edit'],
        'params' => ['id' => 'uuid'],
        'body' => ProductSpecsValidator::class,
        'handler' => fn (Request $r) => $app->products()->saveSpecs($r->actor, $r->ctx, $r->params['id'], $r->body),
    ],
    'POST /crm/products/{id}/publish' => [
        'access' => ['staff' => 'catalog.edit'],
        'params' => ['id' => 'uuid'],
        'body' => ProductVersionValidator::class,
        'handler' => fn (Request $r) => $app->products()->setState($r->actor, $r->ctx, $r->params['id'], 'publish', $r->body['version']),
    ],
    'POST /crm/products/{id}/unpublish' => [
        'access' => ['staff' => 'catalog.edit'],
        'params' => ['id' => 'uuid'],
        'body' => ProductVersionValidator::class,
        'handler' => fn (Request $r) => $app->products()->setState($r->actor, $r->ctx, $r->params['id'], 'unpublish', $r->body['version']),
    ],
    'POST /crm/products/{id}/archive' => [
        'access' => ['staff' => 'catalog.edit'],
        'params' => ['id' => 'uuid'],
        'body' => ProductVersionValidator::class,
        'handler' => fn (Request $r) => $app->products()->setState($r->actor, $r->ctx, $r->params['id'], 'archive', $r->body['version']),
    ],
    'POST /crm/products/{id}/restore' => [
        'access' => ['staff' => 'catalog.edit'],
        'params' => ['id' => 'uuid'],
        'body' => ProductVersionValidator::class,
        'handler' => fn (Request $r) => $app->products()->setState($r->actor, $r->ctx, $r->params['id'], 'restore', $r->body['version']),
    ],
    'POST /crm/products/{id}/variants' => [
        'access' => ['staff' => 'catalog.edit'], // and prices.edit when a price is sent
        'params' => ['id' => 'uuid'],
        'body' => VariantCreateValidator::class,
        'idempotent' => true,
        'handler' => fn (Request $r) => $app->products()->createVariant($r->actor, $r->ctx, $r->params['id'], $r->body),
    ],
    'PATCH /crm/variants/{id}' => [
        'access' => ['staff' => 'catalog.edit'],
        'params' => ['id' => 'uuid'],
        'body' => VariantUpdateValidator::class,
        'handler' => fn (Request $r) => $app->products()->updateVariant($r->actor, $r->ctx, $r->params['id'], $r->body),
    ],
    'PATCH /crm/variants/{id}/prices' => [
        'access' => ['staff' => 'prices.edit'],
        'params' => ['id' => 'uuid'],
        'body' => VariantPricesValidator::class,
        'handler' => fn (Request $r) => $app->products()->updatePrices($r->actor, $r->ctx, $r->params['id'], $r->body),
    ],
    'GET /crm/categories' => [
        'access' => ['staff' => 'catalog.view'],
        'handler' => fn (Request $r) => $app->productQueries()->categories($r->actor),
    ],
    'POST /crm/categories' => [
        'access' => ['staff' => 'catalog.edit'],
        'body' => CategoryCreateValidator::class,
        'idempotent' => true,
        'handler' => fn (Request $r) => $app->categories()->create($r->actor, $r->ctx, $r->body),
    ],
    'PATCH /crm/categories/{id}' => [
        'access' => ['staff' => 'catalog.edit'],
        'params' => ['id' => 'uuid'],
        'body' => CategoryUpdateValidator::class,
        'handler' => fn (Request $r) => $app->categories()->update($r->actor, $r->ctx, $r->params['id'], $r->body),
    ],
    'DELETE /crm/categories/{id}' => [
        'access' => ['staff' => 'catalog.edit'],
        'params' => ['id' => 'uuid'],
        'handler' => fn (Request $r) => $app->categories()->delete($r->actor, $r->ctx, $r->params['id']),
    ],
    'GET /crm/gst-rates' => [
        'access' => ['staff' => 'catalog.view'],
        'handler' => fn (Request $r) => $app->productQueries()->gstRates($r->actor),
    ],

    // ---- CRM: inventory, vendors and purchases ----

    'GET /crm/inventory' => [
        'access' => ['staff' => 'catalog.view'],
        'query' => InventoryListQueryValidator::class,
        'handler' => fn (Request $r) => $app->inventoryQueries()->list($r->actor, $r->query),
    ],
    'GET /crm/inventory/{id}/movements' => [
        'access' => ['staff' => 'catalog.view'],
        'params' => ['id' => 'uuid'], // of the variant
        'query' => MovementListQueryValidator::class,
        'handler' => fn (Request $r) => $app->inventoryQueries()->movements($r->actor, $r->params['id'], $r->query),
    ],
    'POST /crm/inventory/adjustments' => [
        'access' => ['staff' => 'stock.adjust'],
        'body' => StockAdjustValidator::class,
        'idempotent' => true,
        'handler' => fn (Request $r) => $app->stock()->adjust($r->actor, $r->ctx, $r->body),
    ],
    'GET /crm/vendors' => [
        'access' => ['staff' => 'purchases.view'],
        'query' => VendorListQueryValidator::class,
        'handler' => fn (Request $r) => $app->vendorQueries()->list($r->actor, $r->query),
    ],
    'POST /crm/vendors' => [
        'access' => ['staff' => 'purchases.manage'],
        'body' => VendorCreateValidator::class,
        'idempotent' => true,
        'handler' => fn (Request $r) => $app->vendors()->create($r->actor, $r->ctx, $r->body),
    ],
    'GET /crm/vendors/{id}' => [
        'access' => ['staff' => 'purchases.view'],
        'params' => ['id' => 'uuid'],
        'handler' => fn (Request $r) => $app->vendorQueries()->detail($r->actor, $r->params['id']),
    ],
    'PATCH /crm/vendors/{id}' => [
        'access' => ['staff' => 'purchases.manage'],
        'params' => ['id' => 'uuid'],
        'body' => VendorUpdateValidator::class,
        'handler' => fn (Request $r) => $app->vendors()->update($r->actor, $r->ctx, $r->params['id'], $r->body),
    ],
    'GET /crm/purchases' => [
        'access' => ['staff' => 'purchases.view'],
        'query' => PurchaseListQueryValidator::class,
        'handler' => fn (Request $r) => $app->purchaseQueries()->list($r->actor, $r->query),
    ],
    'POST /crm/purchases' => [
        'access' => ['staff' => 'purchases.manage'],
        'body' => PurchaseCreateValidator::class,
        'idempotent' => true,
        'handler' => fn (Request $r) => $app->purchases()->create($r->actor, $r->ctx, $r->body),
    ],
    'GET /crm/purchases/{id}' => [
        'access' => ['staff' => 'purchases.view'],
        'params' => ['id' => 'uuid'],
        'handler' => fn (Request $r) => $app->purchaseQueries()->detail($r->actor, $r->params['id']),
    ],
    'PATCH /crm/purchases/{id}' => [
        'access' => ['staff' => 'purchases.manage'],
        'params' => ['id' => 'uuid'],
        'body' => PurchaseUpdateValidator::class,
        'handler' => fn (Request $r) => $app->purchases()->update($r->actor, $r->ctx, $r->params['id'], $r->body),
    ],
    'POST /crm/purchases/{id}/receive' => [
        'access' => ['staff' => 'purchases.manage'],
        'params' => ['id' => 'uuid'],
        'body' => PurchaseVersionValidator::class,
        'idempotent' => true,
        'handler' => fn (Request $r) => $app->purchases()->receive($r->actor, $r->ctx, $r->params['id'], $r->body['version']),
    ],
    'POST /crm/purchases/{id}/cancel' => [
        'access' => ['staff' => 'purchases.manage'],
        'params' => ['id' => 'uuid'],
        'body' => PurchaseVersionValidator::class,
        'handler' => fn (Request $r) => $app->purchases()->cancel($r->actor, $r->ctx, $r->params['id'], $r->body['version']),
    ],

    // ---- CRM: orders ----

    'GET /crm/orders' => [
        'access' => ['staff' => 'orders.view'],
        'query' => OrderListQueryValidator::class,
        'handler' => fn (Request $r) => $app->orderQueries()->list($r->actor, $r->query),
    ],
    'POST /crm/orders/{id}/status' => [
        'access' => ['staff' => 'orders.update_status'],
        'params' => ['id' => 'uuid'],
        'body' => OrderStepValidator::class,
        'handler' => fn (Request $r) => $app->orders()->move($r->actor, $r->params['id'], $r->body),
    ],
    'POST /crm/orders/{id}/cancel' => [
        'access' => ['staff' => 'orders.cancel'],
        'params' => ['id' => 'uuid'],
        'body' => OrderCancelValidator::class,
        'handler' => fn (Request $r) => $app->orders()->cancelByStaff($r->actor, $r->ctx, $r->params['id'], $r->body),
    ],
    'GET /crm/orders/{id}' => [
        'access' => ['staff' => 'orders.view'],
        'params' => ['id' => 'uuid'],
        'handler' => fn (Request $r) => $app->orderQueries()->detail($r->actor, $r->params['id']),
    ],

    // ---- CRM: enquiries from the website ----

    'GET /crm/enquiries' => [
        'access' => ['staff' => 'enquiries.view'],
        'query' => EnquiryListQueryValidator::class,
        'handler' => fn (Request $r) => $app->enquiries()->list($r->actor, $r->query),
    ],
    'GET /crm/enquiries/{id}' => [
        'access' => ['staff' => 'enquiries.view'],
        'params' => ['id' => 'uuid'],
        'handler' => fn (Request $r) => $app->enquiries()->detail($r->actor, $r->params['id']),
    ],
    'PATCH /crm/enquiries/{id}' => [
        'access' => ['staff' => 'enquiries.manage'],
        'params' => ['id' => 'uuid'],
        'body' => EnquiryUpdateValidator::class,
        'handler' => fn (Request $r) => $app->enquiries()->update($r->actor, $r->ctx, $r->params['id'], $r->body),
    ],

    // ---- CRM: customers and retailers ----

    'GET /crm/customers' => [
        'access' => ['staff' => 'customers.view'],
        'query' => CustomerListQueryValidator::class,
        'handler' => fn (Request $r) => $app->customerQueries()->list($r->actor, $r->query),
    ],
    'GET /crm/customers/{id}' => [
        'access' => ['staff' => 'customers.view'],
        'params' => ['id' => 'uuid'],
        'query' => CustomerDetailQueryValidator::class,
        'handler' => fn (Request $r) => $app->customerQueries()->detail($r->actor, $r->params['id'], $r->query['ordersPage']),
    ],
    'GET /crm/retailers' => [
        'access' => ['staff' => 'customers.view'],
        'query' => RetailerListQueryValidator::class,
        'handler' => fn (Request $r) => $app->retailerQueries()->list($r->actor, $r->query),
    ],
    'GET /crm/retailers/{id}' => [
        'access' => ['staff' => 'customers.view'],
        'params' => ['id' => 'uuid'],
        'handler' => fn (Request $r) => $app->retailerQueries()->detail($r->actor, $r->params['id']),
    ],
    'POST /crm/retailers/{id}/approve' => [
        'access' => ['staff' => 'retailers.approve'],
        'params' => ['id' => 'uuid'],
        'body' => RetailerStepValidator::class,
        'handler' => fn (Request $r) => $app->retailers()->approve($r->actor, $r->ctx, $r->params['id'], $r->body),
    ],
    'POST /crm/retailers/{id}/reject' => [
        'access' => ['staff' => 'retailers.approve'],
        'params' => ['id' => 'uuid'],
        'body' => RetailerReasonValidator::class,
        'handler' => fn (Request $r) => $app->retailers()->reject($r->actor, $r->ctx, $r->params['id'], $r->body),
    ],
    'POST /crm/retailers/{id}/suspend' => [
        'access' => ['staff' => 'retailers.approve'],
        'params' => ['id' => 'uuid'],
        'body' => RetailerReasonValidator::class,
        'handler' => fn (Request $r) => $app->retailers()->suspend($r->actor, $r->ctx, $r->params['id'], $r->body),
    ],
    'POST /crm/retailers/{id}/reactivate' => [
        'access' => ['staff' => 'retailers.approve'],
        'params' => ['id' => 'uuid'],
        'body' => RetailerStepValidator::class,
        'handler' => fn (Request $r) => $app->retailers()->reactivate($r->actor, $r->ctx, $r->params['id'], $r->body),
    ],

    // ---- CRM: staff, roles, settings, activity ----

    'GET /crm/staff' => [
        'access' => ['staff' => 'staff.manage'],
        'query' => StaffListQueryValidator::class,
        'handler' => fn (Request $r) => $app->staff()->list($r->actor, $r->query),
    ],
    // not idempotent: that would keep the answer, with the temporary password in it, in the database
    'POST /crm/staff' => [
        'access' => ['staff' => 'staff.manage'],
        'body' => StaffValidator::class,
        'handler' => fn (Request $r) => $app->staff()->create($r->actor, $r->ctx, $r->body),
    ],
    'GET /crm/staff/{id}' => [
        'access' => ['staff' => 'staff.manage'],
        'params' => ['id' => 'uuid'],
        'handler' => fn (Request $r) => $app->staff()->detail($r->actor, $r->params['id']),
    ],
    'PATCH /crm/staff/{id}' => [
        'access' => ['staff' => 'staff.manage'],
        'params' => ['id' => 'uuid'],
        'body' => StaffChangesValidator::class,
        'handler' => fn (Request $r) => $app->staff()->update($r->actor, $r->ctx, $r->params['id'], $r->body),
    ],
    'POST /crm/staff/{id}/deactivate' => [
        'access' => ['staff' => 'staff.manage'],
        'params' => ['id' => 'uuid'],
        'handler' => fn (Request $r) => $app->staff()->deactivate($r->actor, $r->ctx, $r->params['id']),
    ],
    'POST /crm/staff/{id}/reactivate' => [
        'access' => ['staff' => 'staff.manage'],
        'params' => ['id' => 'uuid'],
        'handler' => fn (Request $r) => $app->staff()->reactivate($r->actor, $r->ctx, $r->params['id']),
    ],
    'POST /crm/staff/{id}/reset-password' => [
        'access' => ['staff' => 'staff.manage'],
        'params' => ['id' => 'uuid'],
        'handler' => fn (Request $r) => $app->staff()->resetPassword($r->actor, $r->ctx, $r->params['id']),
    ],
    'GET /crm/permissions' => [
        'access' => ['staff' => 'staff.manage'],
        'handler' => fn (Request $r) => $app->roles()->permissions($r->actor),
    ],
    'GET /crm/roles' => [
        'access' => ['staff' => 'staff.manage'],
        'handler' => fn (Request $r) => $app->roles()->list($r->actor),
    ],
    'POST /crm/roles' => [
        'access' => ['staff' => 'staff.manage'],
        'idempotent' => true,
        'body' => RoleValidator::class,
        'handler' => fn (Request $r) => $app->roles()->create($r->actor, $r->ctx, $r->body),
    ],
    'GET /crm/roles/{id}' => [
        'access' => ['staff' => 'staff.manage'],
        'params' => ['id' => 'uuid'],
        'handler' => fn (Request $r) => $app->roles()->detail($r->actor, $r->params['id']),
    ],
    'PATCH /crm/roles/{id}' => [
        'access' => ['staff' => 'staff.manage'],
        'params' => ['id' => 'uuid'],
        'body' => RoleChangesValidator::class,
        'handler' => fn (Request $r) => $app->roles()->update($r->actor, $r->ctx, $r->params['id'], $r->body),
    ],
    'DELETE /crm/roles/{id}' => [
        'access' => ['staff' => 'staff.manage'],
        'params' => ['id' => 'uuid'],
        'handler' => fn (Request $r) => $app->roles()->delete($r->actor, $r->ctx, $r->params['id']),
    ],
    'GET /crm/settings' => [
        'access' => ['staff' => 'settings.manage'],
        'handler' => fn (Request $r) => $app->settings()->all($r->actor),
    ],
    'PUT /crm/settings/{key}' => [
        'access' => ['staff' => 'settings.manage'],
        'body' => SettingValidator::class,
        'handler' => fn (Request $r) => $app->settings()->save($r->actor, $r->ctx, $r->params['key'], $r->body),
    ],
    'GET /crm/activity' => [
        'access' => ['staff' => 'activity.view'],
        'query' => ActivityQueryValidator::class,
        'handler' => fn (Request $r) => $app->activity()->list($r->actor, $r->query),
    ],

    // ---- CRM: files ----

    'POST /crm/uploads' => [
        'access' => 'staff', // the purpose decides which permission is needed
        'upload' => true,
        'body' => StaffUploadValidator::class,
        'handler' => fn (Request $r) => $app->uploads()->receiveFromStaff($r->actor, $r->body['purpose'], $r->file),
    ],
    'GET /crm/files/{id}' => [
        'access' => 'staff',
        'params' => ['id' => 'uuid'],
        'query' => FileQueryValidator::class,
        'handler' => fn (Request $r) => $app->uploads()->open($r->actor, $r->params['id'], $r->query['download']),
    ],
];
