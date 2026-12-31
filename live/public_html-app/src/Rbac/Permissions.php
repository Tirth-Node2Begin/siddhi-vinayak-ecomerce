<?php

declare(strict_types=1);

namespace App\Rbac;

/**
 * The only PHP list of permission keys; seed.php copies it into the database (backend.md §6.1).
 * frontend/src/shared/permissions.ts has the same list, and shared-tests/permissions.json is checked against both.
 */
final class Permissions
{
    public const ALL = [
        ['key' => 'dashboard.view', 'module' => 'Dashboard', 'label' => 'See the dashboard'],
        ['key' => 'catalog.view', 'module' => 'Products', 'label' => 'View products and stock'],
        ['key' => 'catalog.edit', 'module' => 'Products', 'label' => 'Add and edit products, categories and brands; show or hide on the website'],
        ['key' => 'prices.edit', 'module' => 'Products', 'label' => 'Change customer and retailer prices'],
        ['key' => 'cost_price.view', 'module' => 'Products', 'label' => 'See cost prices'],
        ['key' => 'stock.adjust', 'module' => 'Stock and purchases', 'label' => 'Make manual stock adjustments'],
        ['key' => 'purchases.view', 'module' => 'Stock and purchases', 'label' => 'View vendors and purchases'],
        ['key' => 'purchases.manage', 'module' => 'Stock and purchases', 'label' => 'Add vendors; create and receive purchases'],
        ['key' => 'orders.view', 'module' => 'Orders', 'label' => 'View orders'],
        ['key' => 'orders.update_status', 'module' => 'Orders', 'label' => 'Move orders to the next step and add delivery details'],
        ['key' => 'orders.cancel', 'module' => 'Orders', 'label' => 'Cancel orders'],
        ['key' => 'payments.record', 'module' => 'Orders', 'label' => 'Record payments received and refunds'],
        ['key' => 'customers.view', 'module' => 'Customers and retailers', 'label' => 'View customers, retailers and their documents'],
        ['key' => 'retailers.approve', 'module' => 'Customers and retailers', 'label' => 'Approve, reject and suspend retailers'],
        ['key' => 'activity.view', 'module' => 'Admin', 'label' => 'View the activity log'],
        ['key' => 'staff.manage', 'module' => 'Admin', 'label' => 'Manage staff and roles'],
        ['key' => 'settings.manage', 'module' => 'Admin', 'label' => 'Change settings'],
    ];

    public const OWNER_ROLE = 'Owner';

    /**
     * Starting roles (info.md §6). The Owner can change all of them except Owner itself.
     *
     * @return array<string, list<string>> role name => permission keys
     */
    public static function defaultRoles(): array
    {
        $all = array_column(self::ALL, 'key');

        return [
            self::OWNER_ROLE => $all,
            'Manager' => array_values(array_diff($all, ['staff.manage', 'settings.manage'])),
            'Sales / Orders' => [
                'dashboard.view', 'catalog.view', 'orders.view', 'orders.update_status', 'orders.cancel', 'customers.view',
            ],
            'Store / Inventory' => [
                'dashboard.view', 'catalog.view', 'catalog.edit', 'stock.adjust', 'purchases.view', 'purchases.manage',
                'orders.view', 'orders.update_status',
            ],
            'Accounts' => [
                'dashboard.view', 'catalog.view', 'cost_price.view', 'purchases.view', 'orders.view', 'payments.record',
                'customers.view',
            ],
        ];
    }
}
