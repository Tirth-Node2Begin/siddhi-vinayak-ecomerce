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
        ['key' => 'dashboard.view', 'module' => 'Dashboard', 'label' => 'See the dashboard', 'description' => 'Opens the dashboard after login. Its figures still follow the other permissions.'],
        ['key' => 'catalog.view', 'module' => 'Products', 'label' => 'View products and stock', 'description' => 'Opens products, categories, stock levels and stock history. Changes nothing.'],
        ['key' => 'catalog.edit', 'module' => 'Products', 'label' => 'Add and edit products and categories; show or hide on the website', 'description' => 'Changes product details, photos and categories, and what the website shows. Prices need their own permission.'],
        ['key' => 'prices.edit', 'module' => 'Products', 'label' => 'Change customer and retailer prices', 'description' => 'Sets the MRP, customer price and retailer price. Other product details need their own permission.'],
        ['key' => 'cost_price.view', 'module' => 'Products', 'label' => 'See cost prices', 'description' => 'Shows what products cost us, on products and stock. Purchases show their own amounts without it.'],
        ['key' => 'stock.adjust', 'module' => 'Stock and purchases', 'label' => 'Make manual stock adjustments', 'description' => "Corrects stock by hand, with a reason. Stock from purchases doesn't need it."],
        ['key' => 'purchases.view', 'module' => 'Stock and purchases', 'label' => 'View vendors and purchases', 'description' => 'Opens vendors and purchases, with what was paid. Changes nothing.'],
        ['key' => 'purchases.manage', 'module' => 'Stock and purchases', 'label' => 'Add vendors; create and receive purchases', 'description' => 'Adds and edits vendors and purchases, and puts received goods into stock.'],
        ['key' => 'orders.view', 'module' => 'Orders', 'label' => 'View orders', 'description' => 'Opens orders with their invoices and packing slips. Changes nothing.'],
        ['key' => 'orders.update_status', 'module' => 'Orders', 'label' => 'Move orders to the next step and add delivery details', 'description' => "Moves an order forward, for example to packed or dispatched, and records returns. Can't cancel it."],
        ['key' => 'orders.cancel', 'module' => 'Orders', 'label' => 'Cancel orders', 'description' => 'Cancels an order and puts its stock back. Recording the refund needs its own permission.'],
        ['key' => 'payments.record', 'module' => 'Orders', 'label' => 'Record payments received and refunds', 'description' => "Records COD and bank payments that arrived, and refunds that were paid. Can't change an order's status."],
        ['key' => 'enquiries.view', 'module' => 'Enquiries', 'label' => 'View enquiries from the website', 'description' => 'Opens messages and quote requests from the website, with the phone number of the sender. Changes nothing.'],
        ['key' => 'enquiries.manage', 'module' => 'Enquiries', 'label' => 'Work on enquiries', 'description' => 'Changes the status of an enquiry, gives it to someone and adds notes.'],
        ['key' => 'customers.view', 'module' => 'Customers and retailers', 'label' => 'View customers, retailers and their documents', 'description' => "Opens buyer details and the documents of retailers. Can't decide about a retailer."],
        ['key' => 'retailers.approve', 'module' => 'Customers and retailers', 'label' => 'Approve, reject and suspend retailers', 'description' => 'Decides which retailers get trade prices, and can suspend them.'],
        ['key' => 'activity.view', 'module' => 'Admin', 'label' => 'View the activity log', 'description' => 'Shows who changed what, and when. Nobody can change this log.'],
        ['key' => 'staff.manage', 'module' => 'Admin', 'label' => 'Manage staff and roles', 'description' => 'Adds staff, resets passwords and changes roles, but never beyond the permissions the person has.'],
        ['key' => 'settings.manage', 'module' => 'Admin', 'label' => 'Change settings', 'description' => 'Changes company details, invoices, GST rates, delivery, payments and messages for the whole business.'],
    ];

    public const OWNER_ROLE = 'Owner';

    /**
     * @param list<string> $keys
     * @return list<string> in the order of ALL
     */
    public static function sorted(array $keys): array
    {
        return array_values(array_intersect(array_column(self::ALL, 'key'), $keys));
    }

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
                'dashboard.view', 'catalog.view', 'orders.view', 'orders.update_status', 'orders.cancel',
                'enquiries.view', 'enquiries.manage', 'customers.view',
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
