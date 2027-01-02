<?php

declare(strict_types=1);

use App\Auth\Passwords;
use App\Config;
use App\Services\AuditService;
use App\Support\Clock;
use App\Support\Db;
use App\Support\Gst;
use App\Support\Gstin;
use Random\Engine\Mt19937;
use Random\Randomizer;

/**
 * Fills an empty shop with a year of made-up business (database.md §10). The arrays beside this file say what is in it;
 * this class works out the rest: the older orders, numbers, GST, payments, stock history, activity log and messages.
 *
 * All rows are made in memory and saved at the end. The random numbers start from a fixed seed and all days count back
 * from today, so every run on the same day gives the same shop.
 */
final class DemoData
{
    public const PASSWORD = 'demo-Surat-2026';

    private const MARKER = 'demo.owner@example.com';
    private const SEED = 2026;
    private const MORNING = 9 * 3600 * 1000; // 09:00 in milliseconds
    private const PICTURE = 640; // width and height in pixels
    /** Orders on Monday to Sunday, in percent of an average day */
    private const WEEKDAYS = [1 => 110, 120, 115, 115, 110, 90, 40];

    /** In this order, so that a row is saved after the rows it points to */
    private const TABLES = [
        'staff', 'users', 'uploads', 'retailer_profiles', 'retailer_documents', 'retailer_review_events', 'addresses',
        'products', 'product_specs', 'product_variants', 'product_images', 'vendors', 'purchases', 'purchase_items',
        'orders', 'order_items', 'order_events', 'payments', 'refunds', 'invoices', 'stock_movements', 'audit_logs', 'notifications',
    ];
    private const WITHOUT_CREATED_AT = ['product_specs', 'product_images', 'purchase_items', 'order_items'];

    private readonly Randomizer $random;
    private readonly DateTimeImmutable $midnight; // the start of today in India
    private readonly int $soFar; // milliseconds since then
    private readonly string $passwordHash;
    private int $ids = 0;

    /** @var array<string, list<array<string, mixed>>> table => rows to save */
    private array $rows = [];
    /** @var list<string> */
    private array $files = [];
    /** @var array<string, array<string, mixed>> */
    private array $settings = [];
    /** @var array<string, DateTimeImmutable> */
    private array $changedSettings = [];
    /** @var array<string, int> document sequence => next number */
    private array $sequences = [];

    /** @var array<string, string> key in people.php => id */
    private array $staff = [];
    /** @var array<string, array<string, mixed>> those who can order; key in people.php => details */
    private array $buyers = [];
    /** @var array<string, array<string, mixed>> SKU => details; 'row' is what is saved */
    private array $variants = [];
    /** @var list<array{DateTimeImmutable, string}> time and order id */
    private array $dispatched = [];
    /** @var list<array{at: DateTimeImmutable, sku: string, by: ?string, row: array<string, mixed>}> every change of stock */
    private array $moves = [];

    public function __construct(private readonly Db $db, private readonly Config $config)
    {
        $now = Clock::toIst(Clock::now());
        $this->midnight = $now->setTime(0, 0);
        $this->soFar = (int) $now->format('Uv') - (int) $this->midnight->format('Uv');
        $this->random = new Randomizer(new Mt19937(self::SEED));
    }

    /**
     * Call it inside a transaction.
     *
     * @return array<string, int>|null new rows per table; null = the demo data was already there
     */
    public function fill(): ?array
    {
        if ($this->config->isProduction()) {
            throw new RuntimeException('Demo data never goes into the real shop (APP_ENV is production).');
        }
        // the lock makes a second run wait, so that it sees what the first one saved
        $this->sequences = array_column($this->db->all('SELECT `key`, nextValue FROM document_sequences FOR UPDATE'), 'nextValue', 'key');
        if ($this->sequences === []) {
            throw new RuntimeException('The starting data is missing. Run seed.php first.');
        }
        if ($this->db->value('SELECT 1 FROM staff WHERE email = ?', [self::MARKER]) !== null) {
            return null;
        }
        foreach (['products', 'orders', 'purchases', 'vendors', 'users', 'staff'] as $table) {
            // the one staff member is the first Owner, from seed.php
            if ($this->db->value("SELECT COUNT(*) FROM $table") > ($table === 'staff' ? 1 : 0)) {
                throw new RuntimeException("This shop has $table of its own. Demo data only goes into an empty shop.");
            }
        }
        try {
            $this->build();
            $this->save();
        } catch (Throwable $error) {
            array_map(fn (string $file) => is_file($file) && unlink($file), $this->files);
            throw $error;
        }

        return array_map(count(...), $this->rows);
    }

    private function build(): void
    {
        $this->settings = array_map(
            fn (string $json): array => json_decode($json, true, 512, JSON_THROW_ON_ERROR),
            array_column($this->db->all('SELECT `key`, value FROM settings'), 'value', 'key'),
        );
        $this->passwordHash = Passwords::hash(self::PASSWORD); // slow on purpose, so once for everybody
        $people = $this->dated(require __DIR__ . '/people.php');
        $history = $this->dated(require __DIR__ . '/history.php');

        $this->addStaff($people['staff']);
        $this->changeSettings($history['settings']);
        $this->addProducts(require __DIR__ . '/products.php');
        $this->changePrices($history['priceChanges']);
        $this->addCustomers($people['customers']);
        $this->addRetailers($people['retailers']);

        $orders = [...$this->olderOrders(), ...$history['orders']];
        usort($orders, fn (array $a, array $b): int => $a['created'] <=> $b['created']);
        foreach ($orders as $order) {
            $this->addOrder($order);
        }
        $this->addInvoices();
        foreach ($history['adjustments'] as [$sku, $change, $reason, $note, $at, $by]) {
            $this->move($at, $sku, $change, 'ADJUSTMENT', $by, ['adjustmentReason' => $reason, 'note' => $note]);
        }
        $this->addPurchases($people['vendors'], $history['purchases']);
        $this->addStock();
    }

    private function save(): void
    {
        foreach (self::TABLES as $table) {
            $columns = array_keys($this->rows[$table][0]);
            foreach ($this->rows[$table] as $row) {
                if (array_keys($row) !== $columns) {
                    throw new LogicException("Every row of $table needs the same columns in the same order.");
                }
            }
            $names = '`' . implode('`, `', $columns) . '`';
            $marks = '(' . implode(', ', array_fill(0, count($columns), '?')) . ')';
            foreach (array_chunk($this->rows[$table], 100) as $rows) {
                $this->db->run(
                    "INSERT INTO $table ($names) VALUES " . implode(', ', array_fill(0, count($rows), $marks)),
                    array_merge(...array_map(array_values(...), $rows)),
                );
            }
        }
        foreach ($this->changedSettings as $key => $at) {
            $this->db->run(
                'UPDATE settings SET value = ?, updatedById = ?, updatedAt = ? WHERE `key` = ?',
                [self::json($this->settings[$key]), $this->staff['owner'], $at, $key],
            );
        }
        foreach ($this->sequences as $key => $next) {
            $this->db->run(
                'INSERT INTO document_sequences (`key`, nextValue) VALUES (?, ?) ON DUPLICATE KEY UPDATE nextValue = VALUES(nextValue)',
                [$key, $next],
            );
        }
    }

    // ---- staff, settings, products ----

    private function addStaff(array $staff): void
    {
        $roles = array_column($this->db->all('SELECT id, name FROM roles'), 'id', 'name');
        $at = $this->when(373, 600);
        foreach ($staff as $key => [$name, $role, $mobile]) {
            $login = $this->when(0, 485);
            $this->staff[$key] = $this->add('staff', $at, [
                'name' => $name, 'email' => "demo.$key@example.com", 'mobile' => $mobile, 'passwordHash' => $this->passwordHash,
                'mustChangePassword' => false, 'roleId' => $roles[$role] ?? throw self::notAsSeeded("role $role"),
                'lastLoginAt' => $login, 'updatedAt' => $at,
            ]);
            $this->audit($at, null, 'staff.created', 'staff', $this->staff[$key], null, ['name' => $name, 'role' => $role]);
            $this->audit($login, $key, 'staff.login', 'staff', $this->staff[$key], null, null);
        }
    }

    private function changeSettings(array $changes): void
    {
        foreach ($changes as [$at, $key, $values]) {
            $old = $this->settings[$key];
            foreach ($values as $field => $value) {
                if (empty($old[$field]) || $value === false) {
                    $this->settings[$key][$field] = $value;
                }
            }
            if ($this->settings[$key] !== $old) {
                $this->changedSettings[$key] = $at;
                $this->audit($at, 'owner', 'settings.updated', 'settings', $key, ...AuditService::changed($old, $this->settings[$key]));
            }
        }
    }

    private function addProducts(array $products): void
    {
        $find = fn (string $table, string $slug): array => $this->db->one("SELECT id, name FROM $table WHERE slug = ?", [$slug])
            ?? throw self::notAsSeeded("$slug in $table");
        foreach ($products as $i => $product) {
            $brand = $find('brands', $product['brand']);
            $category = $find('categories', $product['category']);
            $created = $this->when($product['added'], 600 + $i);
            $published = $product['published'] === null ? null : $this->when($product['published'], 720 + $i);
            $archived = $product['archived'] === null ? null : $this->when($product['archived'], 1020 + $i);
            $labels = array_map(fn (array $variant): string => implode(' · ', $variant[0]) ?: 'Standard', $product['variants']);
            $slug = trim((string) preg_replace('/[^a-z0-9]+/', '-', strtolower($product['name'])), '-');
            $id = $this->add('products', $created, [
                'name' => $product['name'],
                'slug' => $slug,
                'brandId' => $brand['id'], 'categoryId' => $category['id'], 'modelNumber' => $product['model'],
                'shortDescription' => $product['short'], 'description' => $product['text'],
                'hsnCode' => $product['hsn'], 'gstRateBp' => $product['gst'], 'unit' => $product['unit'], 'isFeatured' => $product['featured'],
                'isPublished' => $published !== null, 'publishedAt' => $published, 'archivedAt' => $archived,
                'searchText' => mb_strtolower(implode(' ', array_filter([
                    $product['name'], $brand['name'], $product['model'], $category['name'], ...array_keys($labels), ...array_values($labels),
                ]))),
                'updatedById' => $this->staff[$published === null ? 'store' : 'manager'], 'updatedAt' => $archived ?? $published ?? $created,
            ]);
            $this->audit($created, 'store', 'product.created', 'product', $id, null, ['name' => $product['name']]);
            if ($published !== null) {
                $this->audit($published, 'manager', 'product.published', 'product', $id, ['isPublished' => false], ['isPublished' => true]);
            }
            if ($archived !== null) {
                $after = ['archivedAt' => Clock::toApi(Clock::forDb($archived))];
                $this->audit($archived, 'manager', 'product.archived', 'product', $id, ['archivedAt' => null], $after);
            }
            foreach (array_keys($product['specs']) as $order => $name) {
                $this->add('product_specs', $created, ['productId' => $id, 'name' => $name, 'value' => $product['specs'][$name], 'sortOrder' => $order]);
            }
            if ($product['photo']) {
                $large = self::picture($product['name'], self::PICTURE, 'webp');
                $photo = __DIR__ . "/photos/$slug.webp"; // a real one, where there is one (docs/instagram-catalogue.md)
                // the four files of UploadService; a picture is never enlarged, so three of them are the same
                $files = is_file($photo) ? self::photo($photo)
                    : ['-320' => self::picture($product['name'], 320, 'webp'), '-640' => $large, '-960' => $large, '-1600' => $large];
                $this->add('product_images', $created, [
                    'productId' => $id, 'uploadId' => $this->upload($created, 'PRODUCT_IMAGE', 'photo.webp', $files, 'uploadedByStaffId', $this->staff['store']),
                    'alt' => $product['name'], 'sortOrder' => 0,
                ]);
            }
            foreach (array_keys($product['variants']) as $order => $sku) {
                [$values, $mrp, $price, $trade, $cost, $stock, $level] = $product['variants'][$sku];
                $this->variants[$sku] = [
                    'row' => [
                        'id' => $this->uuid($created), 'productId' => $id, 'sku' => $sku, 'label' => $labels[$sku],
                        'options' => json_encode((object) array_combine($product['options'], $values), JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
                        ...self::prices($mrp, $price, $trade, $product['gst']),
                        'costPricePaise' => null, 'stockOnHand' => 0, 'lowStockLevel' => $level, 'sortOrder' => $order, 'version' => 1,
                        'createdAt' => $created, 'updatedAt' => $created,
                    ],
                    'product' => $product, 'created' => $created, 'published' => $published, 'archived' => $archived,
                    'cost' => $cost, 'stock' => $stock, 'isShort' => $stock <= $level,
                ];
            }
        }
    }

    private function changePrices(array $changes): void
    {
        foreach ($changes as [$sku, $at, $by, $mrp, $price, $trade]) {
            $old = self::prices($mrp, $price, $trade, $this->variants[$sku]['product']['gst']);
            $new = array_intersect_key($this->variants[$sku]['row'], $old);
            $this->variants[$sku]['before'] = ['until' => $at, 'prices' => $old];
            $this->variants[$sku]['row']['version'] = 2;
            $this->variants[$sku]['row']['updatedAt'] = $at;
            $this->audit($at, $by, 'variant.prices_changed', 'product_variant', $this->variants[$sku]['row']['id'], ...AuditService::changed($old, $new));
        }
    }

    /** The arrays have the MRP and the customer price with GST, the way staff know them; they are stored without. */
    private static function prices(?int $mrp, ?int $price, ?int $trade, int $gst): array
    {
        return [
            'mrpPaise' => $mrp === null ? null : Gst::priceExGst($mrp, $gst),
            'customerPricePaise' => $price === null ? null : Gst::priceExGst($price, $gst),
            'retailerPricePaise' => $trade,
        ];
    }

    // ---- customers and retailers ----

    private function addCustomers(array $customers): void
    {
        foreach ($customers as $key => $person) {
            $buyer = $this->addUser('CUSTOMER', "$key.sample@example.com", $person, $person['since']);
            $this->canOrder($key, $buyer + ['gstin' => null, 'business' => null], $person['addresses'], $person['since'], null);
        }
    }

    private function addRetailers(array $retailers): void
    {
        foreach ($retailers as $key => $person) {
            $reached = array_column($person['history'], 1, 0); // status => when, the last time
            [$status, $changed] = $last = end($person['history']);
            $isReviewed = $status !== 'PENDING';
            [, $line1, $line2, $city, $state, $pincode] = $person['address'];
            $since = $person['history'][0][1];
            $buyer = $this->addUser('RETAILER', "$key.demo@example.com", $person, $since);
            $profileId = $this->add('retailer_profiles', $since, [
                'userId' => $buyer['id'], 'businessName' => $person['business'], 'businessType' => $person['type'],
                'gstin' => $person['gstin'], 'pan' => Gstin::pan($person['gstin']),
                'addressLine1' => $line1, 'addressLine2' => $line2, 'city' => $city, 'stateCode' => $state, 'pincode' => $pincode,
                'status' => $status, 'rejectionReason' => $status === 'REJECTED' ? $last[2] : null,
                'submittedAt' => $reached['PENDING'], 'submissionCount' => count(array_keys(array_column($person['history'], 0), 'PENDING', true)),
                'reviewedAt' => $isReviewed ? $changed : null, 'reviewedById' => $isReviewed ? $this->staff['manager'] : null,
                'updatedAt' => $changed,
            ]);
            $from = null;
            foreach ($person['history'] as $step) {
                [$to, $at, $reason] = $step + [2 => null];
                $this->add('retailer_review_events', $at, [
                    'retailerProfileId' => $profileId, 'fromStatus' => $from, 'toStatus' => $to, 'reason' => $reason,
                    'staffId' => $to === 'PENDING' ? null : $this->staff['manager'],
                ]);
                $why = $reason === null ? [] : ['reason' => $reason];
                if ($to === 'PENDING') {
                    $this->addDocuments($profileId, $buyer, $at, $from !== null);
                    $this->notify($at, 'retailer.submitted', $this->staffEmails(), ['businessName' => $person['business']]);
                } else {
                    $name = 'retailer.' . strtolower($to);
                    $this->audit($at, 'manager', $name, 'retailer_profile', $profileId, ['status' => $from], ['status' => $to] + $why);
                    if ($to !== 'SUSPENDED') { // there is no message for that
                        $this->notify($at, $name, [$person['mobile'], $buyer['email']], ['businessName' => $person['business']] + $why, $buyer['id']);
                    }
                }
                $from = $to;
            }
            if (isset($reached['APPROVED'])) {
                $this->canOrder($key, $buyer, [$person['address']], $reached['APPROVED'], $reached['SUSPENDED'] ?? null);
            }
        }
    }

    /** @return array<string, mixed> the person with id, type and email */
    private function addUser(string $type, string $email, array $person, DateTimeImmutable $since): array
    {
        $id = $this->add('users', $since, [
            'type' => $type, 'name' => $person['name'], 'mobile' => $person['mobile'], 'mobileVerifiedAt' => $since, 'email' => $email,
            'passwordHash' => $this->passwordHash, 'passwordChangedAt' => $since, 'lastLoginAt' => null, 'updatedAt' => $since,
        ]);

        return ['id' => $id, 'type' => $type, 'email' => $email, 'row' => array_key_last($this->rows['users'])] + $person;
    }

    private function canOrder(string $key, array $buyer, array $addresses, DateTimeImmutable $from, ?DateTimeImmutable $until): void
    {
        $this->buyers[$key] = ['addresses' => $addresses, 'from' => $from, 'until' => $until] + $buyer;
        foreach ($addresses as $i => [$label, $line1, $line2, $city, $state, $pincode]) {
            $this->add('addresses', $from, [
                'userId' => $buyer['id'], 'label' => $label, 'contactName' => $buyer['name'], 'mobile' => $buyer['mobile'],
                'line1' => $line1, 'line2' => $line2, 'city' => $city, 'stateCode' => $state, 'pincode' => $pincode,
                'isDefault' => $i === 0, 'updatedAt' => $from,
            ]);
        }
    }

    /** The three required documents. Applying again replaces the GST certificate only. */
    private function addDocuments(string $profileId, array $buyer, DateTimeImmutable $at, bool $isAgain): void
    {
        $documents = ['GST_CERTIFICATE' => ['gst-certificate.pdf', self::pdf([
            'SAMPLE - NOT A REAL CERTIFICATE', '', 'GST registration certificate', $buyer['business'], $buyer['gstin'],
        ])]];
        if ($isAgain) {
            foreach ($this->rows['retailer_documents'] as &$row) {
                if ($row['retailerProfileId'] === $profileId && $row['kind'] === 'GST_CERTIFICATE') {
                    $row['supersededAt'] = $at;
                }
            }
            unset($row);
        } else {
            $documents['PAN_CARD'] = ['pan-card.jpg', self::picture('SAMPLE PAN CARD ' . Gstin::pan($buyer['gstin']), self::PICTURE, 'jpg')];
            $documents['SHOP_PHOTO'] = ['shop-photo.jpg', self::picture("SAMPLE SHOP PHOTO {$buyer['business']}", self::PICTURE, 'jpg')];
        }
        foreach ($documents as $kind => [$name, $content]) {
            $this->add('retailer_documents', $at, [
                'retailerProfileId' => $profileId, 'kind' => $kind,
                'uploadId' => $this->upload($at, 'RETAILER_DOCUMENT', $name, ['' => $content], 'uploadedByUserId', $buyer['id']),
                'supersededAt' => null,
            ]);
        }
    }

    // ---- orders ----

    /**
     * Everything up to two weeks ago: a little more every month, less at the weekend, and all of it finished by now.
     * It starts on the first day of a month, so the year chart has twelve full bars and nothing before them.
     */
    private function olderOrders(): array
    {
        $orders = [];
        $days = $this->midnight->modify('first day of -11 months')->diff($this->midnight)->days;
        $due = 0; // in thousandths of an order, like the next two
        for ($day = $days; $day >= 14; $day--) {
            $date = $this->midnight->modify("-$day days");
            $perDay = 480 + intdiv(670 * ($days - $day), $days - 14);
            $due += intdiv($perDay * self::WEEKDAYS[(int) $date->format('N')] * $this->random->getInt(50, 150), 10000);
            for (; $due >= 1000; $due -= 1000) {
                $orders[] = $this->olderOrder($date, count($orders));
            }
        }

        return $orders;
    }

    /** One order in the form of those in history.php. */
    private function olderOrder(DateTimeImmutable $date, int $n): array
    {
        $type = $n % 5 % 2 === 1 ? 'RETAILER' : 'CUSTOMER'; // two of every five
        $key = $this->oneOf(array_keys(array_filter(
            $this->buyers,
            fn (array $buyer): bool => $buyer['type'] === $type && self::isWithin($date, $buyer['from'], $buyer['until']),
        )));
        $address = $this->random->getInt(0, count($this->buyers[$key]['addresses']) - 1);
        $isNear = $this->isNear($this->buyers[$key]['addresses'][$address][5]);
        // every 17th order is cancelled: by the buyer, because nobody paid, or by staff
        $cancelledBy = $n % 17 === 16 ? ['USER', 'SYSTEM', 'STAFF'][intdiv($n, 17) % 3] : null;
        $isCash = $isNear && $cancelledBy !== 'SYSTEM' && $this->chance(40);
        [$opens, $closes] = $type === 'RETAILER' ? [9, 19] : [8, 22];
        $created = $this->later($date, $opens * 60, $closes * 60);
        $order = [
            'buyer' => $key, 'address' => $address, 'pay' => $isCash ? 'COD' : $this->oneOf(['upi', 'upi', 'card', 'netbanking']),
            'items' => $this->someItems($date, $type, $cancelledBy !== null), 'created' => $created, 'steps' => [],
        ];

        if ($cancelledBy === 'SYSTEM') {
            $order['failed'] = $this->chance(50) ? $this->later($created, 2, 20) : null;
            $order['cancelled'] = ['SYSTEM', $this->later($created, $this->paymentWindow() + 1, $this->paymentWindow() + 15), 'Not paid in time'];

            return $order;
        }
        $at = $created;
        if (!$isCash) {
            $at = $order['steps']['PLACED'] = $this->later($at, 1, 9);
        }
        if ($cancelledBy === 'USER') {
            $order['cancelled'] = ['USER', $at = $this->later($at, 20, 300), $this->oneOf($this->settings['orders']['buyerCancelReasons'])];
        } else {
            $at = $order['steps']['CONFIRMED'] = $this->atWork($at, 15, 120);
        }
        if ($cancelledBy === 'STAFF') {
            $order['cancelled'] = ['STAFF', $at = $this->atWork($at, 30, 300), $this->oneOf($this->settings['orders']['staffCancelReasons'])];
        }
        if ($cancelledBy !== null) {
            $order['refunded'] = $isCash ? null : $this->atWork($at, 600, 3000);

            return $order;
        }
        $at = $order['steps']['PACKED'] = $this->atWork($at, 60, 300);
        $at = $order['steps']['DISPATCHED'] = $this->atWork($at, 60, 1200);
        if ($isNear) { // our own vehicle, mostly the same day
            $at = $order['steps']['DELIVERED'] = $this->atWork($at, 120, 400);
        } else {
            $at = $this->atWork($at, 2 * 1440, 4 * 1440);
            $order['steps']['OUT_FOR_DELIVERY'] = $at->modify('-' . $this->random->getInt(40, 110) . ' minutes');
            $order['steps']['DELIVERED'] = $at;
        }
        if ($isCash) {
            $order['paid'] = $this->atWork($at, 60, 2000);
        }

        return $order;
    }

    /** @return array<string, int> SKU => quantity */
    private function someItems(DateTimeImmutable $date, string $type, bool $isCancelled): array
    {
        // a cancelled order puts goods back, and that would spoil the exact stock of what is short today
        $onSale = array_filter($this->variants, fn (array $variant): bool => $variant['published'] !== null
            && self::isWithin($date, $variant['published'], $variant['archived']) && !($isCancelled && $variant['isShort']));
        $count = $type === 'RETAILER' ? $this->random->getInt(2, 4) : $this->random->getInt(1, 3);
        $items = [];
        foreach ($this->random->pickArrayKeys($onSale, $count) as $sku) {
            ['unit' => $unit, 'buys' => $buys] = $onSale[$sku]['product'];
            [$from, $to] = $type === 'RETAILER' ? [$buys[2], $buys[3]] : [$buys[0], $buys[1]];
            $step = $unit === 'METRE' ? 10 : 1;
            $items[$sku] = $step * $this->random->getInt(intdiv($from, $step), intdiv($to, $step));
        }

        return $items;
    }

    private function addOrder(array $order): void
    {
        $order += [
            'address' => 0, 'steps' => [], 'cancelled' => null, 'failed' => null, 'paid' => null, 'refunded' => null, 'returned' => null,
            'staffNote' => null, 'note' => null,
        ];
        $buyer = $this->buyers[$order['buyer']];
        [, $line1, $line2, $city, $state, $pincode] = $buyer['addresses'][$order['address']];
        $created = $order['created'];
        $isCash = $order['pay'] === 'COD';
        $steps = ($isCash ? ['PLACED' => $created] : []) + $order['steps'];
        $paid = $isCash ? $order['paid'] : $steps['PLACED'] ?? null;
        $cancelled = $order['cancelled'];

        $taxType = Gst::taxType($state, $this->settings['company']['stateCode']);
        $lines = [];
        foreach ($order['items'] as $sku => $quantity) {
            $variant = $this->variants[$sku];
            $prices = isset($variant['before']) && $created < $variant['before']['until'] ? $variant['before']['prices'] : $variant['row'];
            $price = $prices[$buyer['type'] === 'RETAILER' ? 'retailerPricePaise' : 'customerPricePaise'];
            $lines[$sku] = [
                'variantId' => $variant['row']['id'], 'productName' => $variant['product']['name'], 'variantLabel' => $variant['row']['label'],
                'sku' => $sku, 'hsnCode' => $variant['product']['hsn'], 'unit' => $variant['product']['unit'],
                'quantity' => $quantity, 'unitPricePaise' => $price, 'gstRateBp' => $variant['product']['gst'],
                ...Gst::line($price, $quantity, $variant['product']['gst'], $taxType),
                'returnedQuantity' => $order['returned'][1][$sku] ?? 0,
            ];
        }
        $delivery = $this->settings['delivery'];
        $isFree = array_sum(array_column($lines, 'taxablePaise')) >= $delivery['freeAboveTaxablePaise'];
        $totals = Gst::totals(
            array_values($lines), $isFree ? 0 : $delivery['flatChargePaise'], $delivery['gstRateBp'], $taxType, $this->settings['orders']['roundTotalToRupee'],
        );
        $sent = isset($steps['DISPATCHED']) ? $this->deliveryDetails($pincode, $buyer['type'], $steps['DISPATCHED'], $totals['totalPaise']) : null;
        $times = [
            $created, ...array_values($steps), $paid, $order['failed'], $order['refunded'],
            $cancelled[1] ?? null, $order['returned'][0] ?? null, $order['staffNote'][0] ?? null,
        ];

        $number = sprintf('SV-%06d', $this->sequences['ORDER']++);
        $id = $this->add('orders', $created, [
            'orderNumber' => $number, 'userId' => $buyer['id'], 'buyerType' => $buyer['type'],
            'status' => $cancelled !== null ? 'CANCELLED' : array_key_last($steps) ?? 'AWAITING_PAYMENT',
            'paymentMethod' => $isCash ? 'COD' : 'ONLINE',
            'paymentStatus' => match (true) {
                $paid === null => 'UNPAID',
                $cancelled === null => 'PAID',
                $order['refunded'] === null => 'REFUND_PENDING',
                default => 'REFUNDED',
            },
            'paymentDueBy' => $steps === [] && $cancelled === null ? $created->modify("+{$this->paymentWindow()} minutes") : null,
            ...$totals,
            'taxType' => $taxType, 'placeOfSupplyStateCode' => $state,
            'shipName' => $buyer['name'], 'shipMobile' => $buyer['mobile'], 'shipLine1' => $line1, 'shipLine2' => $line2,
            'shipCity' => $city, 'shipStateCode' => $state, 'shipPincode' => $pincode,
            'invoiceGstin' => $buyer['gstin'], 'invoiceBusinessName' => $buyer['business'], 'customerNote' => $order['note'],
            'placedAt' => $steps['PLACED'] ?? null, 'confirmedAt' => $steps['CONFIRMED'] ?? null, 'packedAt' => $steps['PACKED'] ?? null,
            'dispatchedAt' => $steps['DISPATCHED'] ?? null, 'outForDeliveryAt' => $steps['OUT_FOR_DELIVERY'] ?? null,
            'deliveredAt' => $steps['DELIVERED'] ?? null,
            'cancelledAt' => $cancelled[1] ?? null, 'cancelledBy' => $cancelled[0] ?? null, 'cancelReason' => $cancelled[2] ?? null,
            'deliveryMethod' => $sent['method'] ?? null, 'carrierName' => $sent['carrierName'] ?? null, 'trackingNumber' => $sent['trackingNumber'] ?? null,
            'vehicleNumber' => $sent['vehicleNumber'] ?? null, 'ewayBillNumber' => $sent['ewayBillNumber'] ?? null,
            'expectedDeliveryDate' => $sent['expectedDeliveryDate'] ?? null, 'receiverName' => isset($steps['DELIVERED']) ? $buyer['name'] : null,
            'updatedAt' => max(array_filter($times)),
        ]);
        $itemIds = [];
        foreach ($lines as $sku => $line) {
            $itemIds[$sku] = $this->add('order_items', $created, ['orderId' => $id] + $line);
            $this->move($created, $sku, -$line['quantity'], 'ORDER_PLACED', null, ['orderId' => $id]);
            if ($cancelled !== null) {
                $this->move($cancelled[1], $sku, $line['quantity'], 'ORDER_CANCELLED', $cancelled[0] === 'STAFF' ? 'sales' : null, ['orderId' => $id]);
            }
            if ($line['returnedQuantity'] > 0) {
                $this->move($order['returned'][0], $sku, $line['returnedQuantity'], 'RETURN', 'store', ['orderId' => $id]);
            }
        }
        if ($sent !== null) {
            $this->dispatched[] = [$steps['DISPATCHED'], $id];
        }
        $this->rows['users'][$buyer['row']]['lastLoginAt'] = $created;

        $made = [
            'id' => $id, 'number' => $number, 'buyer' => $buyer, 'isCash' => $isCash, 'steps' => $steps, 'paid' => $paid, 'sent' => $sent,
            'totalPaise' => $totals['totalPaise'], 'taxType' => $taxType, 'lines' => $lines, 'itemIds' => $itemIds,
        ] + $order;
        $this->addTimeline($made);
        $this->addPayments($made);
        $this->addMessages($made);
    }

    /** @return array<string, ?string> */
    private function deliveryDetails(string $pincode, string $buyerType, DateTimeImmutable $at, int $totalPaise): array
    {
        $isNear = $this->isNear($pincode);
        $method = $isNear ? 'OWN_VEHICLE' : ($buyerType === 'RETAILER' ? 'TRANSPORT' : 'COURIER');
        $n = $this->random->getInt(100_000, 999_999);

        return [
            'method' => $method,
            'carrierName' => ['COURIER' => 'Demo Courier', 'TRANSPORT' => 'Sample Roadlines'][$method] ?? null,
            'trackingNumber' => ['COURIER' => "DC$n", 'TRANSPORT' => "LR-$n"][$method] ?? null,
            'vehicleNumber' => $isNear ? 'GJ05ZZ0000' : null, // no real vehicle has 0000
            'expectedDeliveryDate' => $at->modify($isNear ? '+0 days' : '+4 days')->format('Y-m-d'),
            'ewayBillNumber' => $totalPaise > 50_000_00 ? "999999$n" : null,
        ];
    }

    private function addTimeline(array $order): void
    {
        $by = [
            'PLACED' => 'SYSTEM', 'CONFIRMED' => 'sales', 'PACKED' => 'store', 'DISPATCHED' => 'store',
            'OUT_FOR_DELIVERY' => 'store', 'DELIVERED' => 'sales',
        ];
        $from = $order['isCash'] ? 'PLACED' : 'AWAITING_PAYMENT';
        $this->event($order, $order['created'], 'STATUS_CHANGE', 'USER', ['toStatus' => $from]);
        foreach (array_diff_key($order['steps'], [$from => true]) as $to => $at) {
            $this->event($order, $at, 'STATUS_CHANGE', $by[$to], [
                'fromStatus' => $from, 'toStatus' => $to,
                'note' => $to === 'PLACED' ? 'Payment received' : null,
                'data' => $to === 'DISPATCHED' ? self::json($order['sent']) : null,
            ]);
            $from = $to;
        }
        if ($order['cancelled'] !== null) {
            [$who, $at, $reason] = $order['cancelled'];
            $this->event($order, $at, 'STATUS_CHANGE', $who === 'STAFF' ? 'sales' : $who, [
                'fromStatus' => $from, 'toStatus' => 'CANCELLED', 'note' => $reason,
            ]);
            if ($who === 'STAFF') {
                $after = ['status' => 'CANCELLED', 'cancelReason' => $reason];
                $this->audit($at, 'sales', 'order.cancelled_by_staff', 'order', $order['id'], ['status' => $from], $after);
            }
        }
        if ($order['returned'] !== null) {
            [$at, $items, $note] = $order['returned'];
            $data = array_map(fn (string $sku): array => ['orderItemId' => $order['itemIds'][$sku], 'quantity' => $items[$sku]], array_keys($items));
            $this->event($order, $at, 'RETURN', 'store', ['note' => $note, 'data' => self::json(['items' => $data])]);
        }
        if ($order['staffNote'] !== null) {
            $this->event($order, $order['staffNote'][0], 'NOTE', 'sales', ['note' => $order['staffNote'][1], 'visibleToBuyer' => false]);
        }
    }

    private function addPayments(array $order): void
    {
        $digits = substr($order['number'], 3);
        $paymentId = null;
        if ($order['isCash'] && $order['paid'] !== null) {
            $method = $order['buyer']['type'] === 'RETAILER' ? 'BANK_TRANSFER' : $this->oneOf(['CASH', 'CASH', 'UPI']);
            $reference = $method === 'CASH' ? null : 'UTR' . $this->random->getInt(100_000_000, 999_999_999);
            $paymentId = $this->payment($order, $order['paid'], $order['paid'], [
                'provider' => 'MANUAL', 'status' => 'CAPTURED', 'method' => $method, 'capturedAt' => $order['paid'],
                'recordedById' => $this->staff['accounts'], 'reference' => $reference,
            ]);
            $this->event($order, $order['paid'], 'PAYMENT', 'accounts', ['note' => 'Payment received']);
            $this->audit($order['paid'], 'accounts', 'order.payment_recorded', 'order', $order['id'], ['paymentStatus' => 'UNPAID'], [
                'paymentStatus' => 'PAID', 'amountPaise' => $order['totalPaise'], 'method' => $method, 'reference' => $reference,
            ]);
        }
        if (!$order['isCash']) {
            if ($order['failed'] !== null) {
                $this->payment($order, $order['created'], $order['failed'], [
                    'providerOrderId' => "order_demo{$digits}a", 'providerPaymentId' => "pay_demo{$digits}a", 'status' => 'FAILED',
                    'method' => $order['pay'], 'failureReason' => 'The bank declined the payment',
                ]);
            }
            if ($order['paid'] !== null) {
                $paymentId = $this->payment($order, $order['failed'] ?? $order['created'], $order['paid'], [
                    'providerOrderId' => "order_demo{$digits}", 'providerPaymentId' => "pay_demo{$digits}", 'status' => 'CAPTURED',
                    'method' => $order['pay'], 'capturedAt' => $order['paid'],
                ]);
            } elseif ($order['failed'] === null) {
                $this->payment($order, $order['created'], $order['created'], ['providerOrderId' => "order_demo{$digits}"]);
            }
        }
        if ($order['refunded'] !== null) {
            $amount = $order['totalPaise'];
            if ($order['returned'] !== null) {
                $values = array_map(
                    fn (array $line): int => Gst::line($line['unitPricePaise'], $line['returnedQuantity'], $line['gstRateBp'], $order['taxType'])['totalPaise'],
                    $order['lines'],
                );
                $amount = array_sum($values);
            }
            $note = $order['returned'] === null ? 'Order cancelled' : 'Goods returned';
            $this->add('refunds', $order['refunded'], [
                'orderId' => $order['id'], 'paymentId' => $paymentId, 'amountPaise' => $amount, 'gatewayRefundId' => "rfnd_demo$digits",
                'note' => $note, 'recordedById' => $this->staff['accounts'],
            ]);
            $this->event($order, $order['refunded'], 'REFUND', 'accounts', ['note' => $note]);
            $this->audit($order['refunded'], 'accounts', 'order.refund_recorded', 'order', $order['id'], null, [
                'amountPaise' => $amount, 'gatewayRefundId' => "rfnd_demo$digits",
            ]);
        }
    }

    private function payment(array $order, DateTimeImmutable $at, DateTimeImmutable $updated, array $more): string
    {
        return $this->add('payments', $at, [
            ...[
                'orderId' => $order['id'], 'provider' => 'RAZORPAY', 'providerOrderId' => null, 'providerPaymentId' => null,
                'amountPaise' => $order['totalPaise'], 'status' => 'CREATED', 'method' => null, 'failureReason' => null, 'capturedAt' => null,
                'recordedById' => null, 'reference' => null, 'updatedAt' => $updated,
            ],
            ...$more,
        ]);
    }

    private function addMessages(array $order): void
    {
        $email = [$order['buyer']['email']];
        $both = [$order['buyer']['mobile'], $order['buyer']['email']];
        $payload = ['orderNumber' => $order['number']];
        foreach (['PLACED' => $email, 'CONFIRMED' => $both, 'DISPATCHED' => $both, 'DELIVERED' => $email] as $step => $to) {
            if (isset($order['steps'][$step])) {
                $this->notify($order['steps'][$step], 'order.' . strtolower($step), $to, $payload, $order['buyer']['id'], $order['id']);
            }
        }
        if (isset($order['steps']['PLACED'])) {
            $this->notify($order['steps']['PLACED'], 'order.placed', $this->staffEmails(), $payload, null, $order['id']);
        }
        if ($order['cancelled'] !== null) {
            [, $at, $reason] = $order['cancelled'];
            $this->notify($at, 'order.cancelled', $both, $payload + ['reason' => $reason], $order['buyer']['id'], $order['id']);
            if ($order['paid'] !== null) {
                $this->notify($at, 'payment.needs_refund', $this->staffEmails(), $payload, null, $order['id']);
            }
        }
    }

    /** Numbered in the order of dispatch and per financial year, so the numbers follow the dates without gaps. */
    private function addInvoices(): void
    {
        usort($this->dispatched, fn (array $a, array $b): int => $a[0] <=> $b[0]);
        foreach ($this->dispatched as [$at, $orderId]) {
            $year = Clock::financialYear($at);
            $this->sequences["INVOICE:$year"] ??= 1;
            $sequence = $this->sequences["INVOICE:$year"]++;
            $this->add('invoices', $at, [
                'orderId' => $orderId, 'invoiceNumber' => sprintf('%s/%s/%05d', $this->settings['invoice']['prefix'], substr($year, 2), $sequence),
                'financialYear' => $year, 'sequence' => $sequence, 'invoiceDate' => $at->format('Y-m-d'),
                'companySnapshot' => self::json($this->settings['company']),
            ]);
        }
    }

    // ---- purchases and stock ----

    private function addPurchases(array $vendors, array $purchases): void
    {
        $vendorIds = [];
        foreach ($vendors as $key => [$name, $person, $mobile, $email, $gstin, $address, $city, $state, $pincode, $notes]) {
            $at = $this->when(371, 900 + count($vendorIds));
            $vendorIds[$key] = $this->add('vendors', $at, [
                'name' => $name, 'contactPerson' => $person, 'mobile' => $mobile, 'email' => $email, 'gstin' => $gstin,
                'addressLine1' => $address, 'city' => $city, 'stateCode' => $state, 'pincode' => $pincode, 'notes' => $notes, 'updatedAt' => $at,
            ]);
        }
        $empty = ['received' => null, 'cancelled' => null, 'items' => [], 'notes' => null];
        $purchases = array_map(fn (array $purchase): array => $purchase + $empty, $purchases);
        usort($purchases, fn (array $a, array $b): int => $a['created'] <=> $b['created']);
        foreach ($this->withQuantities($purchases) as $purchase) {
            $this->addPurchase($purchase, $vendorIds[$purchase['vendor']]);
        }
    }

    /**
     * Works out how much each received purchase brought: enough for everything that was sold before the next one came,
     * and with the last one the stock of today. So stock never runs below zero, and all of it comes from purchases.
     */
    private function withQuantities(array $purchases): array
    {
        usort($this->moves, fn (array $a, array $b): int => $a['at'] <=> $b['at']);
        foreach ($this->variants as $sku => $variant) {
            $mine = array_keys(array_filter($purchases, fn (array $purchase): bool => $purchase['received'] !== null
                && $purchase['vendor'] === $variant['product']['vendor']
                && self::isWithin($purchase['received'], $variant['created'], $variant['archived'])));
            $gone = 0;
            $most = array_fill_keys($mine, 0); // the most that was gone at any time before the next delivery
            foreach ($this->moves as $move) {
                if ($move['sku'] !== $sku) {
                    continue;
                }
                $gone -= $move['row']['quantityChange'];
                foreach ($mine as $i => $index) {
                    if (!isset($mine[$i + 1]) || $move['at'] < $purchases[$mine[$i + 1]]['received']) {
                        $most[$index] = max($most[$index], $gone);
                    }
                }
            }
            $pack = $variant['product']['unit'] === 'METRE' ? 100 : 5;
            $all = self::roundUp(max($gone + $variant['stock'], ...$most), $variant['isShort'] ? 1 : $pack);
            $bought = 0;
            $quantities = [];
            foreach ($mine as $index) {
                $upTo = $index === end($mine) ? $all : min($all, self::roundUp(intdiv($most[$index] * 115, 100) + $variant['row']['lowStockLevel'], $pack));
                if ($upTo > $bought) {
                    $quantities[$index] = $upTo - $bought;
                    $bought = $upTo;
                }
            }
            $percent = 100; // each earlier delivery cost 2% less, in whole rupees
            foreach (array_reverse($quantities, true) as $index => $quantity) {
                $purchases[$index]['items'][$sku] = [$quantity, 100 * Gst::divRoundHalfUp($variant['cost'] * $percent, 10000)];
                $percent -= 2;
            }
        }

        return $purchases;
    }

    private function addPurchase(array $purchase, string $vendorId): void
    {
        $items = [];
        foreach ($purchase['items'] as $sku => $item) {
            [$quantity, $cost] = is_array($item) ? $item : [$item, $this->variants[$sku]['cost']];
            $gst = $this->variants[$sku]['product']['gst'];
            $tax = Gst::divRoundHalfUp($quantity * $cost * $gst, 10000);
            $items[$sku] = [
                'variantId' => $this->variants[$sku]['row']['id'], 'quantity' => $quantity, 'costPricePaise' => $cost, 'gstRateBp' => $gst,
                'taxablePaise' => $quantity * $cost, 'taxPaise' => $tax, 'totalPaise' => $quantity * $cost + $tax,
            ];
        }
        $received = $purchase['received'];
        $cancelled = $purchase['cancelled'];
        $number = sprintf('PUR-%06d', $this->sequences['PURCHASE']++);
        $total = array_sum(array_column($items, 'totalPaise'));
        $id = $this->add('purchases', $purchase['created'], [
            'purchaseNumber' => $number, 'vendorId' => $vendorId,
            'vendorInvoiceNumber' => $purchase['invoice'], 'vendorInvoiceDate' => $purchase['created']->modify('-1 day')->format('Y-m-d'),
            'status' => $received !== null ? 'RECEIVED' : ($cancelled !== null ? 'CANCELLED' : 'DRAFT'),
            'subtotalPaise' => array_sum(array_column($items, 'taxablePaise')),
            'taxPaise' => array_sum(array_column($items, 'taxPaise')), 'totalPaise' => $total,
            'notes' => $purchase['notes'], 'createdById' => $this->staff['store'], 'receivedById' => $received === null ? null : $this->staff['store'],
            'receivedAt' => $received, 'cancelledAt' => $cancelled, 'updatedAt' => $received ?? $cancelled ?? $purchase['created'],
        ]);
        foreach ($items as $sku => $item) {
            $this->add('purchase_items', $purchase['created'], ['purchaseId' => $id] + $item);
            if ($received !== null) {
                $this->move($received, $sku, $item['quantity'], 'PURCHASE_RECEIVED', 'store', ['purchaseId' => $id]);
                $this->variants[$sku]['row']['costPricePaise'] = $item['costPricePaise'];
            }
        }
        if ($received !== null || $cancelled !== null) {
            $status = $received !== null ? 'RECEIVED' : 'CANCELLED';
            $this->audit($received ?? $cancelled, 'store', 'purchase.' . strtolower($status), 'purchase', $id, ['status' => 'DRAFT'], [
                'status' => $status, 'purchaseNumber' => $number, 'totalPaise' => $total,
            ]);
        }
    }

    /** Goes through every change in the order of time, which gives each its stockAfter and each variant its stock of today. */
    private function addStock(): void
    {
        usort($this->moves, fn (array $a, array $b): int => $a['at'] <=> $b['at']);
        foreach ($this->moves as ['at' => $at, 'sku' => $sku, 'by' => $by, 'row' => $row]) {
            $before = $this->variants[$sku]['row']['stockOnHand'];
            $after = $before + $row['quantityChange'];
            if ($after < 0) {
                throw new LogicException("The demo sells more of $sku than it has on {$at->format('Y-m-d')}.");
            }
            $variantId = $this->variants[$sku]['row']['id'];
            $this->variants[$sku]['row']['stockOnHand'] = $after;
            $this->variants[$sku]['row']['updatedAt'] = max($at, $this->variants[$sku]['row']['updatedAt']);
            $this->add('stock_movements', $at, ['variantId' => $variantId, 'stockAfter' => $after] + $row);
            if ($row['type'] === 'ADJUSTMENT') {
                $this->audit($at, $by, 'stock.adjusted', 'product_variant', $variantId, ['stockOnHand' => $before], [
                    'stockOnHand' => $after, 'reason' => $row['adjustmentReason'], 'note' => $row['note'],
                ]);
            }
        }
        $this->rows['product_variants'] = array_column($this->variants, 'row');
    }

    /** @param string|null $by key of the staff member; null = the buyer or the system */
    private function move(DateTimeImmutable $at, string $sku, int $change, string $type, ?string $by, array $more): void
    {
        $this->moves[] = ['at' => $at, 'sku' => $sku, 'by' => $by, 'row' => [
            ...['type' => $type, 'quantityChange' => $change, 'adjustmentReason' => null, 'note' => null, 'orderId' => null, 'purchaseId' => null],
            ...$more,
            'staffId' => $by === null ? null : $this->staff[$by],
        ]];
    }

    // ---- rows that many of the above write ----

    /** @return string the id of the new row */
    private function add(string $table, DateTimeImmutable $at, array $row): string
    {
        $id = $this->uuid($at);
        $this->rows[$table][] = ['id' => $id] + $row + (in_array($table, self::WITHOUT_CREATED_AT, true) ? [] : ['createdAt' => $at]);

        return $id;
    }

    /** @param string $by USER, SYSTEM or the key of a staff member */
    private function event(array $order, DateTimeImmutable $at, string $kind, string $by, array $more): void
    {
        $this->add('order_events', $at, [
            ...['orderId' => $order['id'], 'fromStatus' => null, 'toStatus' => null, 'kind' => $kind, 'note' => null, 'data' => null, 'visibleToBuyer' => true],
            ...$more,
            'actorType' => isset($this->staff[$by]) ? 'STAFF' : $by,
            'staffId' => $this->staff[$by] ?? null,
            'userId' => $by === 'USER' ? $order['buyer']['id'] : null,
        ]);
    }

    /** @param string|null $by key of the staff member; null = the system */
    private function audit(DateTimeImmutable $at, ?string $by, string $action, string $entityType, string $entityId, ?array $before, ?array $after): void
    {
        $this->add('audit_logs', $at, [
            'actorType' => $by === null ? 'SYSTEM' : 'STAFF', 'staffId' => $by === null ? null : $this->staff[$by],
            'action' => $action, 'entityType' => $entityType, 'entityId' => $entityId,
            'before' => $before === null ? null : self::json($before), 'after' => $after === null ? null : self::json($after),
        ]);
    }

    /**
     * Marked as skipped, so the step that sends messages leaves these alone (backend.md §7.12).
     *
     * @param list<string> $to email addresses and mobile numbers
     */
    private function notify(DateTimeImmutable $at, string $template, array $to, array $payload, ?string $userId = null, ?string $orderId = null): void
    {
        foreach ($to as $address) {
            $this->add('notifications', $at, [
                'channel' => str_contains($address, '@') ? 'EMAIL' : 'SMS', 'template' => $template, 'to' => $address,
                'userId' => $userId, 'orderId' => $orderId, 'payload' => self::json($payload),
                'status' => 'FAILED', 'lastError' => 'skipped', 'sendAfter' => $at,
            ]);
        }
    }

    /** @return list<string> */
    private function staffEmails(): array
    {
        return $this->settings['notifications']['staffAlertEmails'];
    }

    // ---- files ----

    /**
     * Saves files under the same names as UploadService.
     *
     * @param array<array-key, string> $contents what stands between the id and the extension => the file; the row describes the last one
     */
    private function upload(DateTimeImmutable $at, string $purpose, string $name, array $contents, string $byColumn, string $by): string
    {
        $isPrivate = $purpose === 'RETAILER_DOCUMENT';
        $extension = pathinfo($name, PATHINFO_EXTENSION);
        $id = $this->uuid($at);
        $month = $at->setTimezone(new DateTimeZone('UTC'))->format('Y/m');
        $key = strtolower(strtr($purpose, '_', '-')) . "/$month/$id";
        $folder = $isPrivate ? "{$this->config->get('STORAGE_DIR')}/private" : $this->config->get('MEDIA_DIR');
        if (!is_dir(dirname("$folder/$key"))) {
            mkdir(dirname("$folder/$key"), $isPrivate ? 0700 : 0755, true);
        }
        foreach ($contents as $suffix => $content) {
            $this->files[] = $file = "$folder/$key$suffix.$extension";
            file_put_contents($file, $content);
        }
        $last = end($contents);
        [$width, $height] = $extension === 'pdf' ? [null, null] : getimagesizefromstring($last);
        $this->rows['uploads'][] = [
            'id' => $id, 'purpose' => $purpose, 'status' => 'ATTACHED', 'isPrivate' => $isPrivate, 'storageKey' => "$key.$extension", 'originalName' => $name,
            'mimeType' => ['pdf' => 'application/pdf', 'jpg' => 'image/jpeg', 'webp' => 'image/webp'][$extension],
            'sizeBytes' => strlen($last), 'sha256' => hash('sha256', $last), 'width' => $width, 'height' => $height,
            ...['uploadedByStaffId' => null, 'uploadedByUserId' => null], ...[$byColumn => $by],
            'createdAt' => $at,
        ];

        return $id;
    }

    /** @return array<string, string> the sizes of UploadService for a photo from photos/ */
    private static function photo(string $file): array
    {
        $image = imagecreatefromwebp($file);
        $files = [];
        foreach ([320, 640, 960, 1600] as $width) {
            ob_start();
            imagewebp(imagesx($image) <= $width ? $image : imagescale($image, $width, -1, IMG_BICUBIC), null, 82);
            $files["-$width"] = (string) ob_get_clean();
        }

        return $files;
    }

    /** A light grey square with the text in dark letters. GD's own font is tiny, so it is drawn small and enlarged. */
    private static function picture(string $text, int $size, string $type): string
    {
        $small = imagecreatetruecolor(160, 160);
        imagefill($small, 0, 0, imagecolorallocate($small, 236, 238, 241));
        $dark = imagecolorallocate($small, 31, 36, 44);
        $lines = explode("\n", wordwrap($text, 16, "\n", true));
        foreach ($lines as $i => $line) {
            imagestring($small, 5, intdiv(160 - 9 * strlen($line), 2), 80 - 9 * count($lines) + 18 * $i, $line, $dark);
        }
        $picture = imagescale($small, $size, $size, IMG_NEAREST_NEIGHBOUR);
        ob_start();
        $type === 'webp' ? imagewebp($picture, null, 82) : imagejpeg($picture, null, 88);

        return (string) ob_get_clean();
    }

    /** A complete PDF of one page with a few lines of text. */
    private static function pdf(array $lines): string
    {
        $text = "BT /F1 16 Tf 24 TL 60 760 Td\n";
        foreach ($lines as $line) {
            $text .= '(' . addcslashes($line, '()\\') . ") Tj T*\n";
        }
        $text .= 'ET';
        $objects = [
            '<< /Type /Catalog /Pages 2 0 R >>',
            '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
            '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 5 0 R /Resources << /Font << /F1 4 0 R >> >> >>',
            '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
            '<< /Length ' . strlen($text) . " >>\nstream\n$text\nendstream",
        ];
        $pdf = "%PDF-1.4\n";
        $places = '';
        foreach ($objects as $i => $object) {
            $places .= sprintf("%010d 00000 n \n", strlen($pdf));
            $pdf .= $i + 1 . " 0 obj\n$object\nendobj\n";
        }

        return "{$pdf}xref\n0 6\n0000000000 65535 f \n{$places}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" . strlen($pdf) . "\n%%EOF\n";
    }

    // ---- times, random choices, small sums ----

    /** Turns every time in the arrays, such as '4 18:20', into a moment. */
    private function dated(array $data): array
    {
        array_walk_recursive($data, function (mixed &$value): void {
            if (is_string($value) && preg_match('/^(\d+) (\d\d):(\d\d)$/D', $value, $match)) {
                $value = $this->when((int) $match[1], 60 * (int) $match[2] + (int) $match[3]);
            }
        });

        return $data;
    }

    /**
     * A moment that many days ago, within that minute of the day in India. Before 09:00 the times of today are squeezed
     * together, so that none of them is still to come.
     */
    private function when(int $daysAgo, int $minute): DateTimeImmutable
    {
        $milliseconds = 60_000 * $minute + $this->random->getInt(0, 59_999);
        if ($daysAgo === 0) {
            $milliseconds = intdiv($milliseconds * min($this->soFar, self::MORNING), self::MORNING);
        }

        return $this->midnight->modify("-$daysAgo days")->modify("+$milliseconds milliseconds");
    }

    private function later(DateTimeImmutable $at, int $fromMinutes, int $toMinutes): DateTimeImmutable
    {
        return $at->modify('+' . $this->random->getInt(60 * $fromMinutes, 60 * $toMinutes) . ' seconds');
    }

    /** Like later(), but moved into working hours: Monday to Saturday, 10:00 to 18:30. */
    private function atWork(DateTimeImmutable $at, int $fromMinutes, int $toMinutes): DateTimeImmutable
    {
        $at = $this->later($at, $fromMinutes, $toMinutes);
        if ($at->format('H:i') > '18:30') {
            $at = $at->modify('tomorrow');
        }
        if ($at->format('N') === '7') {
            $at = $at->modify('tomorrow');
        }

        return $at->format('H:i') < '10:00' ? $this->later($at->setTime(10, 0), 0, 90) : $at;
    }

    /** True when that whole day lies between the two moments. */
    private static function isWithin(DateTimeImmutable $day, DateTimeImmutable $from, ?DateTimeImmutable $until): bool
    {
        return $day > $from && ($until === null || $day->modify('+1 day') < $until);
    }

    /** Where our own vehicle goes and where cash on delivery is offered. */
    private function isNear(string $pincode): bool
    {
        foreach ($this->settings['payments']['codPincodePrefixes'] as $prefix) {
            if (str_starts_with($pincode, $prefix)) {
                return true;
            }
        }

        return false;
    }

    private function paymentWindow(): int
    {
        return $this->settings['payments']['paymentWindowMinutes'];
    }

    private function chance(int $percent): bool
    {
        return $this->random->getInt(1, 100) <= $percent;
    }

    private function oneOf(array $list): mixed
    {
        return $list[$this->random->getInt(0, count($list) - 1)];
    }

    private static function roundUp(int $number, int $step): int
    {
        return intdiv($number + $step - 1, $step) * $step;
    }

    private static function json(array $values): string
    {
        return json_encode($values, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
    }

    /** A UUID v7 like Uuid::v7(), but for a moment in the past and the same on every run. */
    private function uuid(DateTimeImmutable $at): string
    {
        $hex = sprintf('%012x7%03x', (int) $at->format('Uv'), $this->ids++ % 4096) . bin2hex($this->random->getBytes(8));
        $hex[16] = '89ab'[hexdec($hex[16]) % 4];

        return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split($hex, 4));
    }

    private static function notAsSeeded(string $what): RuntimeException
    {
        return new RuntimeException("Not found: $what. Demo data needs the starting data the way seed.php made it.");
    }
}
