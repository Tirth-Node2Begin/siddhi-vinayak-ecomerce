<?php

declare(strict_types=1);

// Starting data (database.md §10). Run it once after migrate.php, as sv_owner. Safe to run again: it updates the list
// of permissions, adds what is missing and leaves alone everything that staff can change.
//
//   php backend/database/seed.php

use App\Auth\Passwords;
use App\Rbac\Permissions;
use App\Support\Clock;
use App\Support\Db;
use App\Support\Uuid;
use App\Validators\Input;

$config = require __DIR__ . '/cli.php';

$settings = [
    'company' => [
        'legalName' => 'Siddhi Vinayak Power Solutions Pvt. Ltd.',
        'gstin' => null, // from the client; no order can be dispatched before it is filled in
        'pan' => null,
        'stateCode' => '24',
        'address' => [
            'line1' => 'Shop No. 7, First Floor, Shreeji Aastha Complex',
            'line2' => 'Palsana–Bardoli Road, Palsana',
            'city' => 'Surat',
            'pincode' => '394315',
        ],
        'phone' => '+919998320254',
        'whatsapp' => '+919998320254',
        'email' => 'info@siddhivinayak.cloud',
        'bank' => null,
        'logoUploadId' => null,
    ],
    'invoice' => ['prefix' => 'SV', 'footerNote' => '', 'terms' => ''],
    'pricing' => ['customerDisplay' => 'INCL_GST', 'retailerDisplay' => 'PLUS_GST', 'allowedGstRatesBp' => [0, 500, 1800, 4000]],
    'delivery' => ['flatChargePaise' => 0, 'freeAboveTaxablePaise' => 0, 'gstRateBp' => 1800, 'serviceablePincodePrefixes' => []],
    'payments' => ['onlineEnabled' => true, 'codEnabled' => false, 'codPincodePrefixes' => ['394', '395'], 'paymentWindowMinutes' => 30],
    'orders' => [
        'buyerCanCancelUntil' => 'CONFIRMED',
        'buyerCancelReasons' => ['Ordered by mistake', 'Found a better price', 'Delivery takes too long', 'Other'],
        'staffCancelReasons' => ['Item not available', 'Buyer asked to cancel', "Can't deliver to this address", 'Other'],
        'roundTotalToRupee' => true,
    ],
    'retailers' => [
        'rejectReasons' => [
            'GST certificate is not clear',
            'PAN does not match GSTIN',
            'Shop photo is not clear',
            'Business address does not match the GST certificate',
        ],
    ],
    'notifications' => ['smsEnabled' => true, 'whatsappEnabled' => false, 'staffAlertEmails' => []],
];

$categories = [
    'Wires & Cables' => [],
    'Lighting' => ['Street lights', 'Flood lights', 'Sensors'],
    'Fans & Ventilation' => ['Air circulators', 'Exhaust fans'],
    'Cooling' => ['Air coolers'],
    'Panels & Distribution' => [],
];

$brands = [
    'Finolex', 'Polycab', 'Crompton', 'Philips', 'Schneider Electric', 'Almonard', 'Bharat Bijlee', 'Yaskawa', '3M',
    'Secure', 'Siddhi Vinayak',
];

$temporaryPassword = connectAsOwner($config)->transaction(function (Db $db) use ($config, $settings, $categories, $brands): ?string {
    $isEmpty = fn (string $table): bool => $db->value("SELECT 1 FROM $table LIMIT 1") === null;
    $slug = fn (string $name): string => strtolower(str_replace([' & ', ' '], ['-and-', '-'], $name));

    foreach (Permissions::ALL as $order => $permission) {
        $db->run(
            'INSERT INTO permissions (`key`, module, label, sortOrder) VALUES (?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE module = VALUES(module), label = VALUES(label), sortOrder = VALUES(sortOrder)',
            [$permission['key'], $permission['module'], $permission['label'], $order],
        );
    }

    // Only into an empty table, so a role, category or brand that staff renamed or removed doesn't come back
    if ($isEmpty('roles')) {
        foreach (Permissions::defaultRoles() as $name => $permissions) {
            $roleId = Uuid::v7();
            $db->insert('roles', ['id' => $roleId, 'name' => $name, 'isSystem' => $name === Permissions::OWNER_ROLE]);
            foreach ($permissions as $permission) {
                $db->insert('role_permissions', ['roleId' => $roleId, 'permissionKey' => $permission]);
            }
        }
    }
    if ($isEmpty('categories')) {
        foreach (array_keys($categories) as $order => $name) {
            $parentId = Uuid::v7();
            $db->insert('categories', ['id' => $parentId, 'name' => $name, 'slug' => $slug($name), 'sortOrder' => $order]);
            foreach ($categories[$name] as $childOrder => $child) {
                $db->insert('categories', [
                    'id' => Uuid::v7(), 'parentId' => $parentId, 'name' => $child, 'slug' => $slug($child), 'sortOrder' => $childOrder,
                ]);
            }
        }
    }
    if ($isEmpty('brands')) {
        foreach ($brands as $order => $name) {
            $db->insert('brands', ['id' => Uuid::v7(), 'name' => $name, 'slug' => $slug($name), 'sortOrder' => $order]);
        }
    }

    // Owner can do everything, so it also gets permissions that a later version adds
    $db->run(
        'INSERT INTO role_permissions (roleId, permissionKey)
         SELECT r.id, p.`key` FROM roles r CROSS JOIN permissions p
         WHERE r.isSystem = 1
           AND NOT EXISTS (SELECT 1 FROM role_permissions x WHERE x.roleId = r.id AND x.permissionKey = p.`key`)',
    );

    $saved = array_column($db->all('SELECT `key` FROM settings'), 'key');
    foreach (array_diff(array_keys($settings), $saved) as $key) {
        $db->insert('settings', ['key' => $key, 'value' => json_encode($settings[$key], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE)]);
    }

    $saved = array_column($db->all('SELECT `key` FROM document_sequences'), 'key');
    foreach (array_diff(['ORDER', 'PURCHASE', 'INVOICE:' . Clock::financialYear(Clock::now())], $saved) as $key) {
        $db->insert('document_sequences', ['key' => $key, 'nextValue' => 1]);
    }

    $ownerRole = $db->value('SELECT id FROM roles WHERE isSystem = 1');
    if ($db->value('SELECT 1 FROM staff WHERE roleId = ? LIMIT 1', [$ownerRole]) !== null) {
        return null;
    }
    $in = new Input(['name' => $config->get('SEED_OWNER_NAME'), 'email' => $config->get('SEED_OWNER_EMAIL')]);
    $name = $in->text('name', 120);
    $email = $in->email('email');
    if ($name === null || $email === null) {
        throw new RuntimeException('config.php: fill in SEED_OWNER_NAME and a correct SEED_OWNER_EMAIL for the first Owner. Nothing was saved.');
    }
    $password = bin2hex(random_bytes(8));
    $db->insert('staff', [
        'id' => Uuid::v7(), 'name' => $name, 'email' => $email, 'passwordHash' => Passwords::hash($password), 'roleId' => $ownerRole,
    ]);

    return $password;
});

echo "Starting data is in place.\n";
if ($temporaryPassword !== null) {
    echo "First Owner: {$config->get('SEED_OWNER_EMAIL')}\n";
    echo "Temporary password (shown only now): $temporaryPassword\n";
}
