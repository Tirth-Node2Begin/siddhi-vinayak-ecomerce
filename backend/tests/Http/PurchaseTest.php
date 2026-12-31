<?php

declare(strict_types=1);

namespace Tests\Http;

use App\Support\Clock;
use App\Support\Db;
use App\Support\Uuid;

/** Purchases from the draft to the receipt. What happens at the same moment: PurchaseServerTest. */
final class PurchaseTest extends CatalogueTestCase
{
    private const LIMIT = 'This is more than one purchase can hold.';

    private string $vendor;

    protected function setUp(): void
    {
        parent::setUp();
        $this->manager = $this->staff(['purchases.view', 'purchases.manage'], ['name' => 'Test Clerk']);
        $this->vendor = self::addVendor($this->db);
    }

    public static function addVendor(Db $db, array $fields = []): string
    {
        $id = Uuid::v7();
        $db->insert('vendors', $fields + ['id' => $id, 'name' => "Test Vendor $id"]);

        return $id;
    }

    /** A variant with two in stock, and a product of its own. */
    public static function addVariant(Db $db, array $variant = [], array $product = []): string
    {
        $productId = Uuid::v7();
        $db->insert('products', $product + [
            'id' => $productId, 'name' => 'Test Coil', 'slug' => "test-coil-$productId",
            'brandId' => $db->value("SELECT id FROM brands WHERE slug = 'philips'"),
            'categoryId' => $db->value("SELECT id FROM categories WHERE slug = 'street-lights'"),
            'hsnCode' => '8544', 'gstRateBp' => 1800, 'unit' => 'COIL', 'searchText' => '',
        ]);
        $id = Uuid::v7();
        $db->insert('product_variants', $variant + [
            'id' => $id, 'productId' => $productId, 'sku' => strtoupper(substr($id, -20)), 'label' => '90 m', 'options' => '{}', 'lowStockLevel' => 3, 'stockOnHand' => 2,
        ]);
        // with its movement, so that the ledger adds up from the start
        $stock = $variant['stockOnHand'] ?? 2;
        $db->insert('stock_movements', [
            'id' => Uuid::v7(), 'variantId' => $id, 'type' => 'ADJUSTMENT', 'quantityChange' => $stock, 'stockAfter' => $stock,
            'adjustmentReason' => 'COUNT_CORRECTION',
        ]);

        return $id;
    }

    /** @param list<array{string, int, int}> $lines variant, quantity, cost */
    public static function body(string $vendorId, array $lines, array $changes = []): array
    {
        return $changes + [
            'vendorId' => $vendorId,
            'vendorInvoiceNumber' => 'INV-' . Uuid::v7(),
            'vendorInvoiceDate' => '2026-12-01',
            'items' => array_map(fn (array $line) => ['variantId' => $line[0], 'quantity' => $line[1], 'costPricePaise' => $line[2]], $lines),
        ];
    }

    private function draft(array $lines, array $changes = []): array
    {
        return $this->ok('POST', '/crm/purchases', self::body($this->vendor, $lines, $changes));
    }

    private function detail(string $id): array
    {
        return $this->ok('GET', "/crm/purchases/$id");
    }

    /** @return array<string, string> */
    private function wrong(array $body, string $path = '/crm/purchases', string $method = 'POST'): array
    {
        return $this->refused('VALIDATION_FAILED', $method, $path, $body)['fields'];
    }

    /** @return array{stockOnHand: int, costPricePaise: ?int, version: int} */
    private function variant(string $id): array
    {
        return $this->db->one('SELECT stockOnHand, costPricePaise, version FROM product_variants WHERE id = ?', [$id]);
    }

    /** @return list<string> */
    private function actions(string $purchaseId): array
    {
        return array_column($this->audit($purchaseId), 'action');
    }

    public function testADraftIsReceivedOnceAndThenStays(): void
    {
        $coil = self::addVariant($this->db);
        $draft = $this->draft([[$coil, 5, 10000]], ['notes' => "Left at the gate\r\nby noon"]);
        self::assertSame(['id', 'version', 'purchaseNumber', 'status'], array_keys($draft));
        self::assertSame([1, 'DRAFT'], [$draft['version'], $draft['status']]);
        $saved = $this->detail($draft['id']);
        self::assertSame([50000, 9000, 59000], [$saved['subtotalPaise'], $saved['taxPaise'], $saved['totalPaise']]);
        self::assertSame("Left at the gate\nby noon", $saved['notes']);
        self::assertSame(
            ['quantity' => 5, 'costPricePaise' => 10000, 'gstRateBp' => 1800, 'taxablePaise' => 50000, 'taxPaise' => 9000, 'totalPaise' => 59000],
            array_intersect_key($saved['items'][0], array_flip(['quantity', 'costPricePaise', 'gstRateBp', 'taxablePaise', 'taxPaise', 'totalPaise'])),
        );
        self::assertSame(['Test Clerk', null, null, null, null], [$saved['createdBy'], $saved['receivedAt'], $saved['receivedBy'], $saved['cancelledAt'], $saved['cancelledBy']]);
        self::assertSame(['stockOnHand' => 2, 'costPricePaise' => null, 'version' => 1], $this->variant($coil));

        // the receipt goes by what was saved, not by a rate that changed since
        $this->db->run('UPDATE products SET gstRateBp = 500 WHERE id = (SELECT productId FROM product_variants WHERE id = ?)', [$coil]);
        $received = $this->ok('POST', "/crm/purchases/{$draft['id']}/receive", ['version' => 1]);
        self::assertSame(['id' => $draft['id'], 'version' => 2, 'purchaseNumber' => $draft['purchaseNumber'], 'status' => 'RECEIVED'], $received);
        self::assertSame(['stockOnHand' => 7, 'costPricePaise' => 10000, 'version' => 1], $this->variant($coil));
        self::assertSame(
            [['quantityChange' => 5, 'stockAfter' => 7, 'type' => 'PURCHASE_RECEIVED', 'staffId' => $this->manager['id']]],
            $this->db->all('SELECT quantityChange, stockAfter, type, staffId FROM stock_movements WHERE purchaseId = ?', [$draft['id']]),
        );
        $after = $this->detail($draft['id']);
        self::assertSame(['RECEIVED', 59000, 1800, 'Test Clerk'], [$after['status'], $after['totalPaise'], $after['items'][0]['gstRateBp'], $after['receivedBy']]);
        self::assertNotNull($after['receivedAt']);
        self::assertSame(['purchase.created', 'purchase.received'], $this->actions($draft['id']));
        self::assertEquals(
            ['status' => 'RECEIVED', 'purchaseNumber' => $draft['purchaseNumber'], 'totalPaise' => 59000],
            $this->audit($draft['id'])[1]['after'],
        );

        // the status counts before the version
        foreach ([['POST', '/receive', []], ['POST', '/cancel', []], ['PATCH', '', self::body($this->vendor, [[$coil, 1, 1]])]] as [$method, $step, $body]) {
            $error = $this->refused('INVALID_STATUS_TRANSITION', $method, "/crm/purchases/{$draft['id']}$step", ['version' => 1] + $body);
            self::assertSame(['RECEIVED', $after['updatedAt'], 'Test Clerk'], [$error['currentStatus'], $error['updatedAt'], $error['updatedBy']]);
        }
        self::assertSame(7, $this->variant($coil)['stockOnHand']);
    }

    public function testTheTaxOfEachLineIsRoundedHalfUpAndThenAdded(): void
    {
        // 18% of 25 is 4.5, 5% of 10 is 0.5, 18% of 3 x 11 is 5.94
        $lines = [
            [self::addVariant($this->db), 1, 25],
            [self::addVariant($this->db, product: ['gstRateBp' => 500]), 1, 10],
            [self::addVariant($this->db), 3, 11],
            [self::addVariant($this->db), 4, 0],
        ];
        $saved = $this->detail($this->draft($lines)['id']);
        self::assertSame([5, 1, 6, 0], array_column($saved['items'], 'taxPaise'));
        self::assertSame([30, 11, 39, 0], array_column($saved['items'], 'totalPaise'));
        self::assertSame([68, 12, 80], [$saved['subtotalPaise'], $saved['taxPaise'], $saved['totalPaise']]);
    }

    public function testAnEditReplacesTheDraftAndKeepsTheOrderOfTheLines(): void
    {
        $variants = array_map(fn () => self::addVariant($this->db), range(1, 12));
        $lines = array_map(fn (string $id) => [$id, 1, 100], $variants);
        $draft = $this->draft($lines, ['notes' => 'x']);
        self::assertSame($variants, array_column($this->detail($draft['id'])['items'], 'variantId'));

        $this->db->run('UPDATE products SET gstRateBp = 500 WHERE id = (SELECT productId FROM product_variants WHERE id = ?)', [$variants[3]]);
        $order = [$variants[3], $variants[11], $variants[0]];
        $body = self::body($this->vendor, array_map(fn (string $id) => [$id, 2, 1000], $order));
        $saved = $this->ok('PATCH', "/crm/purchases/{$draft['id']}", ['version' => 1] + $body);
        self::assertSame([2, $draft['purchaseNumber'], 'DRAFT'], [$saved['version'], $saved['purchaseNumber'], $saved['status']]);
        $detail = $this->detail($draft['id']);
        self::assertSame($order, array_column($detail['items'], 'variantId'));
        self::assertSame([500, 1800, 1800], array_column($detail['items'], 'gstRateBp')); // the rate of today
        self::assertSame([6000, 820, 6820, null], [$detail['subtotalPaise'], $detail['taxPaise'], $detail['totalPaise'], $detail['notes']]);
        self::assertSame(2, $this->variant($variants[0])['stockOnHand']);

        $error = $this->refused('VERSION_CONFLICT', 'PATCH', "/crm/purchases/{$draft['id']}", ['version' => 1] + $body);
        self::assertSame($detail['updatedAt'], $error['updatedAt']);
        $this->refused('VERSION_CONFLICT', 'POST', "/crm/purchases/{$draft['id']}/receive", ['version' => 1]);
        $this->refused('VERSION_CONFLICT', 'POST', "/crm/purchases/{$draft['id']}/cancel", ['version' => 3]);
        self::assertSame(['purchase.created', 'purchase.updated'], $this->actions($draft['id']));
    }

    public function testACancelledDraftLeavesStockAloneAndFreesItsInvoiceNumber(): void
    {
        $coil = self::addVariant($this->db, ['costPricePaise' => 777]);
        $first = $this->draft([[$coil, 5, 10000]], ['vendorInvoiceNumber' => 'Bill/7']);
        $same = self::body($this->vendor, [[$coil, 1, 100]], ['vendorInvoiceNumber' => ' bill/7 ']);
        $message = "{$first['purchaseNumber']} already has this invoice number.";
        $error = $this->refused('CONFLICT', 'POST', '/crm/purchases', $same);
        self::assertSame([$message, ['vendorInvoiceNumber' => $message]], [$error['message'], $error['fields']]);
        $this->ok('POST', '/crm/purchases', ['vendorId' => self::addVendor($this->db)] + $same); // another vendor counts for itself
        $second = $this->draft([[$coil, 1, 100]]);
        $this->refused('CONFLICT', 'PATCH', "/crm/purchases/{$second['id']}", ['version' => 1] + $same);

        $this->manager = $this->staff(['purchases.view', 'purchases.manage'], ['name' => 'Second Clerk']);
        $cancelled = $this->ok('POST', "/crm/purchases/{$first['id']}/cancel", ['version' => 1]);
        self::assertSame([2, 'CANCELLED'], [$cancelled['version'], $cancelled['status']]);
        $detail = $this->detail($first['id']);
        self::assertSame(['CANCELLED', 'Test Clerk', 'Second Clerk'], [$detail['status'], $detail['createdBy'], $detail['cancelledBy']]);
        self::assertNotNull($detail['cancelledAt']);
        self::assertSame(['stockOnHand' => 2, 'costPricePaise' => 777, 'version' => 1], $this->variant($coil));
        self::assertSame(['purchase.created', 'purchase.cancelled'], $this->actions($first['id']));
        $error = $this->refused('INVALID_STATUS_TRANSITION', 'POST', "/crm/purchases/{$first['id']}/receive", ['version' => 2]);
        self::assertSame(['CANCELLED', 'Second Clerk'], [$error['currentStatus'], $error['updatedBy']]);

        $this->ok('PATCH', "/crm/purchases/{$second['id']}", ['version' => 1] + $same);
    }

    public function testNumbersFollowEachOtherAndARefusedDraftUsesNone(): void
    {
        $coil = self::addVariant($this->db);
        $first = $this->draft([[$coil, 1, 100]], ['vendorInvoiceNumber' => 'A1']);
        $this->refused('CONFLICT', 'POST', '/crm/purchases', self::body($this->vendor, [[$coil, 1, 100]], ['vendorInvoiceNumber' => 'A1']));
        $this->wrong(self::body(Uuid::v7(), [[$coil, 1, 100]]));
        $second = $this->draft([[$coil, 1, 100]]);
        self::assertMatchesRegularExpression('/^PUR-\d{6}$/D', $first['purchaseNumber']);
        self::assertSame((int) substr($first['purchaseNumber'], 4) + 1, (int) substr($second['purchaseNumber'], 4));
    }

    public function testWhatCantBeChosenAnyMoreMayStayOnItsDraft(): void
    {
        [$off, $archived, $good] = [self::addVariant($this->db), self::addVariant($this->db), self::addVariant($this->db)];
        $lines = [[$good, 1, 100], [$off, 2, 100], [$archived, 3, 100]];
        $draft = $this->draft($lines);
        $this->db->run('UPDATE product_variants SET isActive = 0 WHERE id = ?', [$off]);
        $this->db->run('UPDATE products SET archivedAt = NOW(6) WHERE id = (SELECT productId FROM product_variants WHERE id = ?)', [$archived]);
        $this->db->run('UPDATE vendors SET isActive = 0 WHERE id = ?', [$this->vendor]);

        $gone = 'This SKU is discontinued. Remove it or choose another one.';
        self::assertSame(
            ['vendorId' => 'This vendor is inactive. Choose an active one.', 'items.1.variantId' => $gone, 'items.2.variantId' => $gone],
            $this->wrong(self::body($this->vendor, $lines)),
        );
        $unknown = self::body(Uuid::v7(), [[Uuid::v7(), 1, 1]]);
        self::assertSame(['vendorId' => 'Choose one from the list.', 'items.0.variantId' => 'Choose one from the list.'], $this->wrong($unknown));

        $this->ok('PATCH', "/crm/purchases/{$draft['id']}", ['version' => 1] + self::body($this->vendor, $lines));
        $this->ok('POST', "/crm/purchases/{$draft['id']}/receive", ['version' => 2]);
        self::assertSame([3, 4, 5], array_map(fn (string $id) => $this->variant($id)['stockOnHand'], [$good, $off, $archived]));
    }

    public function testWrongValuesAreNamedAtTheirField(): void
    {
        [$a, $b] = [self::addVariant($this->db), self::addVariant($this->db)];
        Clock::fix('2026-12-24 19:00:00'); // already the 25th in India
        $this->manager = $this->staff(['purchases.view', 'purchases.manage']);
        $cases = [
            [['vendorInvoiceDate' => '2026-12-26'], ['vendorInvoiceDate' => 'This date is in the future.']],
            [['vendorInvoiceDate' => '2026-02-30'], ['vendorInvoiceDate' => 'Enter a date.']],
            [['vendorInvoiceNumber' => str_repeat('x', 41)], ['vendorInvoiceNumber' => 'Use at most 40 characters.']],
            [['notes' => str_repeat('x', 501)], ['notes' => 'Use at most 500 characters.']],
            [['items' => []], ['items' => 'Add 1 to 200.']],
        ];
        foreach ($cases as [$change, $expected]) {
            self::assertSame($expected, $this->wrong(self::body($this->vendor, [[$a, 1, 1]], $change)));
        }
        self::assertSame(
            ['items.0.quantity' => 'Enter 1 or more.', 'items.1.quantity' => 'Enter 1000000 or less.', 'items.1.costPricePaise' => 'Enter 0 or more.'],
            $this->wrong(self::body($this->vendor, [[$a, 0, 1], [$b, 1_000_001, -1]])),
        );
        foreach ([1.5, '1.5', null, true] as $quantity) {
            self::assertSame(['items.0.quantity'], array_keys($this->wrong(self::body($this->vendor, [[$a, 1, 1]], [
                'items' => [['variantId' => $a, 'quantity' => $quantity, 'costPricePaise' => 1]],
            ]))));
        }
        self::assertSame(
            ['items.2.variantId' => 'This SKU is already on line 1.'],
            $this->wrong(self::body($this->vendor, [[$a, 1, 1], [$b, 1, 1], [$a, 2, 1]])),
        );
        // only the tax makes it too much
        self::assertSame(['items.1.quantity' => self::LIMIT], $this->wrong(self::body($this->vendor, [[$b, 1, 1], [$a, 9, 210_000_000]])));
        self::assertSame(['items' => self::LIMIT], $this->wrong(self::body($this->vendor, [[$a, 8, 210_000_000], [$b, 8, 210_000_000]])));
        $this->draft([[$a, 1_000_000, 1], [$b, 8, 210_000_000]], ['vendorInvoiceDate' => '2026-12-25']);
        self::assertSame(['version'], array_keys($this->wrong([], '/crm/purchases/' . Uuid::v7() . '/receive')));
        foreach (['GET' => '', 'PATCH' => '', 'POST' => '/receive'] as $method => $step) {
            $this->refused('NOT_FOUND', $method, '/crm/purchases/' . Uuid::v7() . $step, ['version' => 1] + self::body($this->vendor, [[$a, 1, 1]]));
        }
    }

    public function testTheInvoiceFile(): void
    {
        $coil = self::addVariant($this->db);
        $upload = function (?array $staff = null): string {
            $source = "$this->folder/" . bin2hex(random_bytes(4));
            file_put_contents($source, "%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF");
            $answer = $this->send('POST /crm/uploads', cookies: ($staff ?? $this->manager)['cookies'], form: ['purpose' => 'PURCHASE_INVOICE'], file: [
                'tmp_name' => $source, 'name' => 'bill.pdf', 'error' => UPLOAD_ERR_OK, 'size' => filesize($source),
            ]);

            return json_decode($answer->body, true)['uploadId'];
        };
        $first = $upload();
        $draft = $this->draft([[$coil, 1, 100]], ['invoiceUploadId' => $first]);
        $path = "/crm/purchases/{$draft['id']}";
        self::assertSame('ATTACHED', $this->uploadStatus($first));
        self::assertSame(['uploadId' => $first, 'name' => 'bill.pdf', 'mimeType' => 'application/pdf', 'sizeBytes' => 44], $this->detail($draft['id'])['invoice']);

        $accounts = $this->staff(['purchases.view']);
        self::assertSame(200, $this->call('GET', "/crm/files/$first", staff: $accounts)->status);
        $this->refused('FORBIDDEN', 'GET', "/crm/files/$first", staff: $this->staff(['orders.view']));
        self::assertSame('UNAUTHENTICATED', self::code($this->send("GET /crm/files/$first")));

        $gone = ['invoiceUploadId' => 'This file is no longer available. Upload it again.'];
        $body = self::body($this->vendor, [[$coil, 1, 100]]);
        $unusable = [
            'of another staff member' => $upload($this->staff(['purchases.manage'])),
            'too old' => $this->file('PURCHASE_INVOICE', changes: ['expiresAt' => Clock::now()->modify('-1 second')]),
            'for something else' => $this->file('PRODUCT_DATASHEET'),
            'of another purchase' => $first,
            'unknown' => Uuid::v7(),
        ];
        foreach ($unusable as $what => $id) {
            self::assertSame($gone, $this->wrong(['invoiceUploadId' => $id] + $body), $what);
        }

        // a refused edit neither links the new file nor lets go of the old one
        $second = $upload();
        $this->wrong(['version' => 1, 'invoiceUploadId' => $second, 'vendorId' => Uuid::v7()] + $body, $path, 'PATCH');
        self::assertSame(['ATTACHED', 'TEMP'], [$this->uploadStatus($first), $this->uploadStatus($second)]);

        $this->ok('PATCH', $path, ['version' => 1, 'invoiceUploadId' => $first] + $body); // the same one stays
        $this->ok('PATCH', $path, ['version' => 2, 'invoiceUploadId' => $second] + $body);
        self::assertSame(['TEMP', 'ATTACHED'], [$this->uploadStatus($first), $this->uploadStatus($second)]);
        $this->refused('NOT_FOUND', 'GET', "/crm/files/$first");
        $this->ok('PATCH', $path, ['version' => 3] + $body);
        self::assertSame('TEMP', $this->uploadStatus($second));
        self::assertNull($this->detail($draft['id'])['invoice']);

        $third = $upload();
        $this->ok('PATCH', $path, ['version' => 4, 'invoiceUploadId' => $third] + $body);
        $this->ok('POST', "$path/cancel", ['version' => 5]);
        self::assertSame(200, $this->call('GET', "/crm/files/$third", staff: $accounts)->status);
    }

    public function testTheSameKeyAnswersAgainWithoutDoingItAgain(): void
    {
        $coil = self::addVariant($this->db);
        $body = self::body($this->vendor, [[$coil, 5, 100]]);
        $key = ['idempotency-key' => Uuid::v7()];
        $draft = $this->ok('POST', '/crm/purchases', $body, headers: $key);
        self::assertSame($draft, $this->ok('POST', '/crm/purchases', $body, headers: $key));
        $this->refused('IDEMPOTENCY_KEY_REUSED', 'POST', '/crm/purchases', ['notes' => 'changed'] + $body, headers: $key);

        $path = "/crm/purchases/{$draft['id']}/receive";
        $key = ['idempotency-key' => Uuid::v7()];
        $received = $this->ok('POST', $path, ['version' => 1], headers: $key);
        self::assertSame($received, $this->ok('POST', $path, ['version' => 1], headers: $key));
        $this->refused('IDEMPOTENCY_KEY_REUSED', 'POST', $path, ['version' => 2], headers: $key);
        $this->refused('INVALID_STATUS_TRANSITION', 'POST', $path, ['version' => 2]);
        self::assertSame(7, $this->variant($coil)['stockOnHand']);
        self::assertSame(['purchase.created', 'purchase.received'], $this->actions($draft['id']));
    }

    public function testWhenOneLineFailsNothingIsReceived(): void
    {
        $first = self::addVariant($this->db);
        $full = self::addVariant($this->db, ['stockOnHand' => 2_000_000_000]);
        self::assertLessThan(0, strcmp($first, $full)); // so the first line has been written when the second one fails
        $draft = $this->draft([[$first, 5, 100], [$full, 5, 100]]);
        $before = $this->detail($draft['id']);
        $key = ['idempotency-key' => Uuid::v7()];
        $this->refused('CONFLICT', 'POST', "/crm/purchases/{$draft['id']}/receive", ['version' => 1], headers: $key);

        self::assertSame($before, $this->detail($draft['id']));
        self::assertSame(['stockOnHand' => 2, 'costPricePaise' => null, 'version' => 1], $this->variant($first));
        self::assertNull($this->db->value('SELECT id FROM stock_movements WHERE purchaseId = ?', [$draft['id']]));
        self::assertSame(['purchase.created'], $this->actions($draft['id']));

        // and the same key works once there is room
        $this->db->run('UPDATE product_variants SET stockOnHand = 0 WHERE id = ?', [$full]);
        $this->ok('POST', "/crm/purchases/{$draft['id']}/receive", ['version' => 1], headers: $key);
        self::assertSame(7, $this->variant($first)['stockOnHand']);
    }

    public function testTheList(): void
    {
        $coil = self::addVariant($this->db);
        $other = self::addVendor($this->db, ['name' => "Gupta 100%_Cables $this->tag"]);
        $this->db->run('UPDATE vendors SET name = ? WHERE id = ?', ["Shah Traders $this->tag", $this->vendor]);
        $make = fn (string $vendor, string $number, string $date, int $cost) => $this->ok('POST', '/crm/purchases', self::body($vendor, [[$coil, 1, $cost]], [
            'vendorInvoiceNumber' => "$this->tag-$number", 'vendorInvoiceDate' => $date,
        ]));
        $a = $make($this->vendor, 'A', '2026-11-30', 300);
        $b = $make($other, 'B', '2026-12-01', 100);
        $c = $make($this->vendor, 'C', '2026-12-02', 200);
        $this->ok('POST', "/crm/purchases/{$a['id']}/receive", ['version' => 1]);
        $this->ok('POST', "/crm/purchases/{$b['id']}/cancel", ['version' => 1]);

        $names = [$a['id'] => 'A', $b['id'] => 'B', $c['id'] => 'C'];
        $found = function (string $query) use ($names): string {
            $page = $this->ok('GET', "/crm/purchases?q=$this->tag&$query");

            return implode('', array_map(fn (array $row) => $names[$row['id']], $page['items'])) . " of {$page['total']}";
        };
        $cases = [
            '' => 'CBA of 3', 'sort=purchaseNumber:asc' => 'ABC of 3',
            'sort=vendorInvoiceDate:asc' => 'ABC of 3', 'sort=vendorInvoiceDate:desc' => 'CBA of 3',
            'sort=totalPaise:asc' => 'BCA of 3', 'sort=totalPaise:desc' => 'ACB of 3',
            'status=DRAFT' => 'C of 1', 'status=RECEIVED' => 'A of 1', 'status=CANCELLED' => 'B of 1',
            "vendor=$this->vendor" => 'CA of 2', "vendor=$this->vendor&status=DRAFT" => 'C of 1', 'vendor=' . Uuid::v7() => ' of 0',
            'from=2026-12-01' => 'CB of 2', 'to=2026-12-01' => 'BA of 2', 'from=2026-12-01&to=2026-12-01' => 'B of 1',
            'pageSize=2' => 'CB of 3', 'pageSize=2&page=2' => 'A of 3', 'page=9' => ' of 3',
        ];
        foreach ($cases as $query => $expected) {
            self::assertSame($expected, $found($query), $query);
        }
        foreach (["shah $this->tag-C" => 1, "$this->tag traders" => 2, "100%_ $this->tag" => 1, "10_%25 $this->tag" => 0, $a['purchaseNumber'] => 1] as $words => $total) {
            self::assertSame($total, $this->ok('GET', '/crm/purchases?q=' . rawurlencode($words))['total'], $words);
        }
        self::assertSame([
            'receivedAt' => null, 'id' => $c['id'], 'purchaseNumber' => $c['purchaseNumber'], 'vendorId' => $this->vendor, 'vendorName' => "Shah Traders $this->tag",
            'vendorInvoiceNumber' => "$this->tag-C", 'vendorInvoiceDate' => '2026-12-02', 'status' => 'DRAFT', 'totalPaise' => 236,
        ], $this->ok('GET', "/crm/purchases?q=$this->tag")['items'][0]);
        self::assertSame(['status', 'vendor', 'from', 'sort'], array_keys($this->refused('VALIDATION_FAILED', 'GET', '/crm/purchases?status=x&vendor=x&from=x&sort=x')['fields']));
    }
}
