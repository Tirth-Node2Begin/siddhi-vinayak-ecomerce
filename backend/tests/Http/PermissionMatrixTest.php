<?php

declare(strict_types=1);

namespace Tests\Http;

use App\Rbac\Permissions;
use App\Support\Uuid;

/** Every CRM endpoint as each starting role (docs/crm-plan.md §1). A new endpoint adds its row here. */
final class PermissionMatrixTest extends ApiTestCase
{
    /** null = any staff member */
    private const ENDPOINTS = [
        'GET /crm/auth/me' => null,
        'POST /crm/auth/password/change' => null,
        'GET /crm/products' => 'catalog.view',
        'GET /crm/products/{id}' => 'catalog.view',
        'GET /crm/categories' => 'catalog.view',
        'GET /crm/gst-rates' => 'catalog.view',
        'POST /crm/categories' => 'catalog.edit',
        'PATCH /crm/categories/{id}' => 'catalog.edit',
        'DELETE /crm/categories/{id}' => 'catalog.edit',
        'POST /crm/products' => 'catalog.edit',
        'PATCH /crm/products/{id}' => 'catalog.edit',
        'PUT /crm/products/{id}/images' => 'catalog.edit',
        'PUT /crm/products/{id}/specs' => 'catalog.edit',
        'POST /crm/products/{id}/publish' => 'catalog.edit',
        'POST /crm/products/{id}/unpublish' => 'catalog.edit',
        'POST /crm/products/{id}/archive' => 'catalog.edit',
        'POST /crm/products/{id}/restore' => 'catalog.edit',
        'POST /crm/products/{id}/variants' => 'catalog.edit',
        'PATCH /crm/variants/{id}' => 'catalog.edit',
        'PATCH /crm/variants/{id}/prices' => 'prices.edit',
        'GET /crm/inventory' => 'catalog.view',
        'GET /crm/inventory/{id}/movements' => 'catalog.view',
        'POST /crm/inventory/adjustments' => 'stock.adjust',
        'GET /crm/vendors' => 'purchases.view',
        'POST /crm/vendors' => 'purchases.manage',
        'GET /crm/vendors/{id}' => 'purchases.view',
        'PATCH /crm/vendors/{id}' => 'purchases.manage',
        'GET /crm/purchases' => 'purchases.view',
        'POST /crm/purchases' => 'purchases.manage',
        'GET /crm/purchases/{id}' => 'purchases.view',
        'PATCH /crm/purchases/{id}' => 'purchases.manage',
        'POST /crm/purchases/{id}/receive' => 'purchases.manage',
        'POST /crm/purchases/{id}/cancel' => 'purchases.manage',
        'GET /crm/orders' => 'orders.view',
        'GET /crm/orders/{id}' => 'orders.view',
        'POST /crm/orders/{id}/status' => 'orders.update_status',
        'POST /crm/orders/{id}/cancel' => 'orders.cancel',
        'GET /crm/enquiries' => 'enquiries.view',
        'GET /crm/enquiries/{id}' => 'enquiries.view',
        'PATCH /crm/enquiries/{id}' => 'enquiries.manage',
        'GET /crm/customers' => 'customers.view',
        'GET /crm/customers/{id}' => 'customers.view',
        'GET /crm/retailers' => 'customers.view',
        'GET /crm/retailers/{id}' => 'customers.view',
        'POST /crm/retailers/{id}/approve' => 'retailers.approve',
        'POST /crm/retailers/{id}/reject' => 'retailers.approve',
        'POST /crm/retailers/{id}/suspend' => 'retailers.approve',
        'POST /crm/retailers/{id}/reactivate' => 'retailers.approve',
        'GET /crm/staff' => 'staff.manage',
        'POST /crm/staff' => 'staff.manage',
        'GET /crm/staff/{id}' => 'staff.manage',
        'PATCH /crm/staff/{id}' => 'staff.manage',
        'POST /crm/staff/{id}/deactivate' => 'staff.manage',
        'POST /crm/staff/{id}/reactivate' => 'staff.manage',
        'POST /crm/staff/{id}/reset-password' => 'staff.manage',
        'GET /crm/permissions' => 'staff.manage',
        'GET /crm/roles' => 'staff.manage',
        'POST /crm/roles' => 'staff.manage',
        'GET /crm/roles/{id}' => 'staff.manage',
        'PATCH /crm/roles/{id}' => 'staff.manage',
        'DELETE /crm/roles/{id}' => 'staff.manage',
        'GET /crm/settings' => 'settings.manage',
        'PUT /crm/settings/{key}' => 'settings.manage',
        'GET /crm/activity' => 'activity.view',
    ];
    /** They have tests of their own: login is public, the purpose of a file decides the permission, logout ends the login. */
    private const ELSEWHERE = ['POST /crm/auth/login', 'POST /crm/auth/logout', 'POST /crm/uploads', 'GET /crm/files/{id}'];

    public function testEveryEndpointIsInTheTable(): void
    {
        $routes = array_filter(
            array_keys((require dirname(__DIR__, 2) . '/src/routes.php')($this->app)),
            fn (string $route) => str_contains($route, ' /crm/'),
        );
        self::assertEqualsCanonicalizing([...array_keys(self::ENDPOINTS), ...self::ELSEWHERE], $routes);
    }

    public function testEachRoleGetsOnlyWhatItMay(): void
    {
        foreach (Permissions::defaultRoles() as $role => $permissions) {
            $cookies = $this->staff($permissions)['cookies'];
            foreach (self::ENDPOINTS as $endpoint => $permission) {
                $line = str_replace('{id}', Uuid::v7(), $endpoint);
                $code = self::code($this->send($line, cookies: $cookies));
                if ($permission !== null && !in_array($permission, $permissions, true)) {
                    self::assertSame('FORBIDDEN', $code, "$role: $endpoint");
                } else {
                    // nothing was sent and the ID is unknown, so past the check only these are left
                    self::assertContains($code, ['200', 'NOT_FOUND', 'VALIDATION_FAILED'], "$role: $endpoint");
                }
            }
        }
    }

    public function testNothingOpensWithoutAStaffLogin(): void
    {
        $buyer = $this->buyer()['cookies'];
        foreach (array_keys(self::ENDPOINTS) as $endpoint) {
            $line = str_replace('{id}', Uuid::v7(), $endpoint);
            self::assertSame('UNAUTHENTICATED', self::code($this->send($line)), $endpoint);
            self::assertSame('UNAUTHENTICATED', self::code($this->send($line, cookies: $buyer)), "$endpoint as a buyer");
        }
    }
}
