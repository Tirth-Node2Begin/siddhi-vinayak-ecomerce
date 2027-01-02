<?php

declare(strict_types=1);

namespace Tests\Http;

use App\Http\Response;
use App\Services\SettingsService;
use App\Support\Clock;
use App\Support\Uuid;

/** Buyers of the website: their accounts, addresses and orders, and what staff do with those orders. */
final class WebsiteAccountTest extends CatalogueTestCase
{
    private const PASSWORD = 'long enough 42';

    protected function setUp(): void
    {
        parent::setUp();
        $this->manager = $this->staff(['catalog.view', 'catalog.edit', 'prices.edit', 'orders.view', 'orders.update_status', 'orders.cancel']);
        $this->db->run('DELETE FROM rate_limits');
    }

    private function website(string $line, array $body = [], array $cookies = [], ?string $key = null): Response
    {
        return $this->send($line, (require dirname(__DIR__, 2) . '/src/website-routes.php')($this->app), ['idempotency-key' => $key ?? Uuid::v7()], $cookies, $body);
    }

    private function answer(Response $response): array
    {
        self::assertSame(200, $response->status, $response->body);

        return json_decode($response->body, true);
    }

    private function mobile(): string
    {
        return '+919' . random_int(100_000_000, 999_999_999);
    }

    /** @return array<string, string> the cookie that the answer sets */
    private function cookies(Response $response): array
    {
        self::assertSame(200, $response->status, $response->body);
        self::assertStringContainsString('HttpOnly; SameSite=Lax', $response->cookies[0]);
        [$name, $value] = explode('=', explode(';', $response->cookies[0])[0], 2);

        return [$name => $value];
    }

    /** @return array<string, string> */
    private function register(?string $email = null): array
    {
        return $this->cookies($this->website('POST /auth/signup/customer', [
            'name' => 'Asha Test', 'mobile' => $this->mobile(), 'email' => $email ?? Uuid::v7() . '@example.com', 'password' => self::PASSWORD,
        ]));
    }

    private function address(array $cookies, array $changes = []): string
    {
        return $this->answer($this->website('POST /account/addresses', $changes + [
            'label' => 'Shop', 'contactName' => 'Asha Test', 'mobile' => $this->mobile(), 'line1' => '1 Test Road', 'city' => 'Surat', 'stateCode' => '24', 'pincode' => '395001',
        ], $cookies))['id'];
    }

    /** A published variant at ₹100.00 without GST, 18% */
    private function forSale(int $stock = 5, array $fields = []): string
    {
        $tag = bin2hex(random_bytes(4));
        $product = $this->product($this->db->value("SELECT id FROM categories WHERE slug = 'panels-and-distribution'"), $fields);
        $variant = $this->ok('POST', "/crm/products/$product/variants", [
            'sku' => strtoupper("W-$tag"), 'label' => 'One size', 'options' => [], 'lowStockLevel' => 0, 'customerPricePaise' => 10_000, 'retailerPricePaise' => 9_000,
        ])['id'];
        $this->db->run('UPDATE product_variants SET stockOnHand = ? WHERE id = ?', [$stock, $variant]);
        $this->db->run('UPDATE products SET isPublished = 1, publishedAt = NOW(6) WHERE id = ?', [$product]);

        return $variant;
    }

    private function stock(string $variant): int
    {
        return $this->db->value('SELECT stockOnHand FROM product_variants WHERE id = ?', [$variant]);
    }

    private function order(array $cookies, string $address, string $variant, int $quantity = 2): array
    {
        $number = $this->answer($this->website('POST /store/orders', ['addressId' => $address, 'items' => [['variantId' => $variant, 'quantity' => $quantity]]], $cookies))['orderNumber'];

        return $this->db->one('SELECT * FROM orders WHERE orderNumber = ?', [$number]);
    }

    public function testRegisterLogInAndOut(): void
    {
        $email = "$this->tag@example.com";
        $first = $this->register($email);
        $profile = $this->answer($this->website('GET /account/profile', cookies: $first));
        self::assertSame(['Asha Test', $email], [$profile['name'], $profile['email']]);
        self::assertStringNotContainsStringIgnoringCase('password', json_encode($profile));

        $again = json_decode($this->website('POST /auth/signup/customer', ['name' => 'Other One', 'mobile' => $profile['mobile'], 'email' => $email, 'password' => self::PASSWORD])->body, true);
        self::assertSame(['email', 'mobile'], array_keys($again['error']['fields']));
        $common = json_decode($this->website('POST /auth/signup/customer', ['name' => 'Other One', 'mobile' => $this->mobile(), 'email' => "x$email", 'password' => 'password'])->body, true);
        self::assertSame(['password'], array_keys($common['error']['fields']));

        $second = $this->cookies($this->website('POST /auth/login', ['email' => strtoupper($email), 'password' => self::PASSWORD]));
        self::assertSame('422', (string) $this->website('POST /auth/password/change', ['currentPassword' => 'wrong', 'newPassword' => 'another good one'], $second)->status);
        $this->answer($this->website('POST /auth/password/change', ['currentPassword' => self::PASSWORD, 'newPassword' => 'another good one'], $second));
        self::assertSame('UNAUTHENTICATED', self::code($this->website('GET /account/profile', cookies: $first)));
        self::assertSame('200', self::code($this->website('GET /account/profile', cookies: $second)));
        self::assertStringContainsString('Max-Age=0', $this->website('POST /auth/logout', cookies: $second)->cookies[0]);
        self::assertSame('UNAUTHENTICATED', self::code($this->website('GET /account/profile', cookies: $second)));
    }

    public function testFiveWrongPasswordsLockTheAccount(): void
    {
        $email = "$this->tag@example.com";
        $this->register($email);
        for ($i = 0; $i < 5; $i++) {
            self::assertSame('UNAUTHENTICATED', self::code($this->website('POST /auth/login', ['email' => $email, 'password' => 'not this one'])));
        }
        self::assertSame('ACCOUNT_LOCKED', self::code($this->website('POST /auth/login', ['email' => $email, 'password' => self::PASSWORD])));
        self::assertSame('UNAUTHENTICATED', self::code($this->website('POST /auth/login', ['email' => "nobody-$email", 'password' => self::PASSWORD])));
    }

    public function testRetailersCanNotLogInHereYet(): void
    {
        $retailer = $this->buyer('APPROVED');
        $this->db->run('UPDATE users SET passwordHash = ? WHERE id = ?', [\App\Auth\Passwords::hash(self::PASSWORD), $retailer['id']]);
        self::assertSame('FORBIDDEN', self::code($this->website('POST /auth/login', ['email' => "{$retailer['id']}@example.com", 'password' => self::PASSWORD])));
        $body = ['addressId' => Uuid::v7(), 'items' => [['variantId' => Uuid::v7(), 'quantity' => 1]]];
        self::assertSame('FORBIDDEN', self::code($this->website('POST /store/orders', $body, $retailer['cookies'])));
    }

    public function testTheProfileKeepsBusinessDetailsAndOnlyAJpeg(): void
    {
        $cookies = $this->register();
        $mobile = $this->mobile();
        $fields = ['name' => 'Asha T', 'mobile' => $mobile, 'businessName' => 'Test Works', 'gstin' => null, 'photo' => 'data:image/jpeg;base64,AAAA'];
        $this->answer($this->website('PATCH /account/profile', $fields, $cookies));
        $saved = $this->answer($this->website('GET /account/profile', cookies: $cookies));
        self::assertSame(array_values($fields), [$saved['name'], $saved['mobile'], $saved['businessName'], $saved['gstin'], $saved['photo']]);
        self::assertSame('VALIDATION_FAILED', self::code($this->website('PATCH /account/profile', ['photo' => 'data:image/svg+xml;base64,AAAA'] + $fields, $cookies)));
        self::assertSame('VALIDATION_FAILED', self::code($this->website('PATCH /account/profile', $fields, $this->register())), 'the number of someone else');
    }

    public function testThereIsAlwaysOneDefaultAddressAndNobodyReachesAnothersRows(): void
    {
        $cookies = $this->register();
        $first = $this->address($cookies);
        $second = $this->address($cookies, ['isDefault' => true]);
        $default = fn () => array_column(array_filter($this->answer($this->website('GET /account/addresses', cookies: $cookies)), fn (array $a) => $a['isDefault']), 'id');
        self::assertSame([$second], $default());
        $this->answer($this->website("POST /account/addresses/$first/default", cookies: $cookies));
        self::assertSame([$first], $default());

        $other = $this->register();
        foreach (["POST /account/addresses/$first/default", "DELETE /account/addresses/$first"] as $line) {
            self::assertSame('NOT_FOUND', self::code($this->website($line, cookies: $other)));
        }
        $fields = ['contactName' => 'Thief', 'mobile' => $this->mobile(), 'line1' => 'Elsewhere', 'city' => 'Surat', 'stateCode' => '24', 'pincode' => '395001'];
        self::assertSame('NOT_FOUND', self::code($this->website("PATCH /account/addresses/$first", $fields, $other)));
        $variant = $this->forSale();
        self::assertSame('VALIDATION_FAILED', self::code($this->website('POST /store/orders', ['addressId' => $first, 'items' => [['variantId' => $variant, 'quantity' => 1]]], $other)));
        self::assertSame(5, $this->stock($variant));
        $order = $this->order($cookies, $first, $variant);
        self::assertSame('NOT_FOUND', self::code($this->website("GET /account/orders/{$order['orderNumber']}", cookies: $other)));
        self::assertSame('NOT_FOUND', self::code($this->website("POST /account/orders/{$order['orderNumber']}/cancel", ['reason' => 'x'], $other)));

        $this->answer($this->website("DELETE /account/addresses/$first", cookies: $cookies));
        self::assertSame([$second], $default());
    }

    public function testAnOrderTakesStockOnceAndTheSumsComeFromTheCatalogue(): void
    {
        $cookies = $this->register();
        $address = $this->address($cookies);
        $variant = $this->forSale();
        $body = ['addressId' => $address, 'customerNote' => "Gate 2\nAsk for Ravi", 'items' => [
            ['variantId' => $variant, 'quantity' => 1, 'note' => 'Blue'], ['variantId' => $variant, 'quantity' => 2],
        ]];
        $key = Uuid::v7();
        $number = $this->answer($this->website('POST /store/orders', $body, $cookies, $key))['orderNumber'];
        self::assertSame($number, $this->answer($this->website('POST /store/orders', $body, $cookies, $key))['orderNumber']);
        self::assertSame(2, $this->stock($variant));

        $order = $this->db->one('SELECT * FROM orders WHERE orderNumber = ?', [$number]);
        self::assertSame(['PLACED', 'ON_CONFIRMATION', 'UNPAID', 30_000, 2_700, 2_700, 35_400], [
            $order['status'], $order['paymentMethod'], $order['paymentStatus'], $order['subtotalPaise'], $order['cgstPaise'], $order['sgstPaise'], $order['totalPaise'],
        ]);
        self::assertSame([[-3, 2]], array_map(array_values(...), $this->db->all('SELECT quantityChange, stockAfter FROM stock_movements WHERE orderId = ?', [$order['id']])));

        $mine = $this->answer($this->website('GET /account/orders', cookies: $cookies));
        self::assertSame([$number, true, 'Blue'], [$mine[0]['orderNumber'], $mine[0]['canCancel'], $mine[0]['items'][0]['note']]);
        $row = $this->ok('GET', '/crm/orders?q=' . urlencode($number))['items'][0];
        self::assertSame([$order['id'], 2, 'PLACED', 35_400], [$row['id'], $row['itemCount'], $row['status'], $row['totalPaise']]);
        self::assertSame(['Blue', null], array_column($this->ok('GET', "/crm/orders/{$order['id']}")['items'], 'note'));

        // outside Gujarat it is IGST
        $far = $this->order($cookies, $this->address($cookies, ['stateCode' => '27', 'pincode' => '400001']), $variant, 1);
        self::assertSame(['INTER_STATE', 0, 1_800], [$far['taxType'], $far['cgstPaise'], $far['igstPaise']]);
    }

    public function testWhatCanNotBeBoughtIsRefusedAndNothingIsSaved(): void
    {
        $cookies = $this->register();
        $address = $this->address($cookies);
        $good = $this->forSale();
        $quote = $this->forSale();
        $this->db->run("UPDATE products p JOIN product_variants v ON v.productId = p.id SET p.sellingMode = 'REQUEST_QUOTE' WHERE v.id = ?", [$quote]);
        $hidden = $this->forSale();
        $this->db->run('UPDATE products p JOIN product_variants v ON v.productId = p.id SET p.isPublished = 0 WHERE v.id = ?', [$hidden]);
        foreach ([[$quote, 1], [$hidden, 1], [Uuid::v7(), 1], [$good, 5]] as [$variant, $quantity]) {
            $body = ['addressId' => $address, 'items' => [['variantId' => $good, 'quantity' => 1], ['variantId' => $variant, 'quantity' => $quantity]]];
            self::assertSame('OUT_OF_STOCK', self::code($this->website('POST /store/orders', $body, $cookies)));
        }
        self::assertSame(5, $this->stock($good));
        self::assertSame([], $this->answer($this->website('GET /account/orders', cookies: $cookies)));
        self::assertSame('VALIDATION_FAILED', self::code($this->website('POST /store/orders', ['addressId' => $address, 'items' => []], $cookies)));
        self::assertSame('UNAUTHENTICATED', self::code($this->website('POST /store/orders', ['addressId' => $address, 'items' => []])));
    }

    public function testTheBuyerCancelsUntilPackingAndTheStockComesBackOnce(): void
    {
        $cookies = $this->register();
        $address = $this->address($cookies);
        $variant = $this->forSale();
        $order = $this->order($cookies, $address, $variant);
        $cancel = "POST /account/orders/{$order['orderNumber']}/cancel";
        $this->answer($this->website($cancel, ['reason' => 'No longer needed'], $cookies));
        self::assertSame('INVALID_STATUS_TRANSITION', self::code($this->website($cancel, ['reason' => 'Twice'], $cookies)));
        self::assertSame(5, $this->stock($variant));

        $packed = $this->order($cookies, $address, $variant);
        $this->ok('POST', "/crm/orders/{$packed['id']}/status", ['from' => 'PLACED', 'to' => 'CONFIRMED']);
        $this->ok('POST', "/crm/orders/{$packed['id']}/status", ['from' => 'CONFIRMED', 'to' => 'PACKED']);
        self::assertSame('INVALID_STATUS_TRANSITION', self::code($this->website("POST /account/orders/{$packed['orderNumber']}/cancel", ['reason' => 'x'], $cookies)));
        $this->ok('POST', "/crm/orders/{$packed['id']}/cancel", ['from' => 'PACKED', 'reason' => 'Item not available']);
        self::assertSame(5, $this->stock($variant));
        self::assertSame('order.cancelled_by_staff', $this->audit($packed['id'])[0]['action']);
        $last = $this->answer($this->website("GET /account/orders/{$packed['orderNumber']}", cookies: $cookies));
        self::assertSame(['CANCELLED', 'Item not available'], [$last['status'], end($last['events'])['note']]);
    }

    public function testStaffMoveAnOrderToTheBuyersDoor(): void
    {
        $cookies = $this->register();
        $order = $this->order($cookies, $this->address($cookies), $this->forSale());
        $step = "/crm/orders/{$order['id']}/status";
        $this->refused('INVALID_STATUS_TRANSITION', 'POST', $step, ['from' => 'PLACED', 'to' => 'PACKED']);
        $this->ok('POST', $step, ['from' => 'PLACED', 'to' => 'CONFIRMED', 'note' => 'Comes on Monday']);
        self::assertSame('CONFIRMED', $this->refused('INVALID_STATUS_TRANSITION', 'POST', $step, ['from' => 'PLACED', 'to' => 'CONFIRMED'])['currentStatus']);
        $this->ok('POST', $step, ['from' => 'CONFIRMED', 'to' => 'PACKED']);

        $delivery = ['method' => 'COURIER', 'carrierName' => 'Test Courier', 'trackingNumber' => 'T-1', 'vehicleNumber' => null, 'ewayBillNumber' => null, 'expectedDeliveryDate' => Clock::toIst(Clock::now())->format('Y-m-d')];
        $dispatch = ['from' => 'PACKED', 'to' => 'DISPATCHED', 'delivery' => $delivery];
        $this->refused('VALIDATION_FAILED', 'POST', $step, ['from' => 'PACKED', 'to' => 'DISPATCHED']);
        $before = $this->db->value("SELECT value FROM settings WHERE `key` = 'company'");
        $setGstin = fn (?string $gstin) => $this->db->run("UPDATE settings SET value = ? WHERE `key` = 'company'", [json_encode(['gstin' => $gstin] + SettingsService::DEFAULTS['company'])]);
        try {
            $setGstin(null);
            self::assertStringContainsString('GSTIN', $this->refused('VALIDATION_FAILED', 'POST', $step, $dispatch)['message']);
            $setGstin('24ABCDE1234F1Z5');
            $this->ok('POST', $step, $dispatch);
        } finally {
            $this->db->run("UPDATE settings SET value = ? WHERE `key` = 'company'", [$before]);
        }
        $this->ok('POST', $step, ['from' => 'DISPATCHED', 'to' => 'DELIVERED', 'receiverName' => 'Ravi']);

        $detail = $this->ok('GET', "/crm/orders/{$order['id']}");
        self::assertSame(['DELIVERED', 'Ravi', 'T-1'], [$detail['status'], $detail['receiverName'], $detail['delivery']['trackingNumber']]);
        self::assertMatchesRegularExpression('~^SV/\d\d-\d\d/\d{5}$~', $detail['invoice']['invoiceNumber']);
        $mine = $this->answer($this->website("GET /account/orders/{$order['orderNumber']}", cookies: $cookies));
        self::assertSame(['PLACED', 'CONFIRMED', 'PACKED', 'DISPATCHED', 'DELIVERED'], array_column($mine['events'], 'status'));
        self::assertSame('Comes on Monday', $mine['events'][1]['note']);
        $this->refused('INVALID_STATUS_TRANSITION', 'POST', "/crm/orders/{$order['id']}/cancel", ['from' => 'DELIVERED', 'reason' => 'x']);
    }

    public function testTheOrderListFilters(): void
    {
        $cookies = $this->register();
        $address = $this->address($cookies, ['contactName' => "Ship $this->tag"]);
        $variant = $this->forSale(9);
        $one = $this->order($cookies, $address, $variant, 3);
        $two = $this->order($cookies, $address, $variant, 1);
        $this->ok('POST', "/crm/orders/{$two['id']}/status", ['from' => 'PLACED', 'to' => 'CONFIRMED']);
        $ids = fn (string $query) => array_column($this->ok('GET', "/crm/orders?q=$this->tag&$query")['items'], 'id');
        self::assertSame([$two['id'], $one['id']], $ids(''));
        self::assertSame([$one['id'], $two['id']], $ids('sort=totalPaise:desc'));
        self::assertSame([$two['id']], $ids('status=CONFIRMED,PACKED'));
        self::assertSame([], $ids('buyerType=RETAILER'));
        self::assertSame([], $ids('to=2020-01-01'));
        $this->refused('VALIDATION_FAILED', 'GET', '/crm/orders?status=NOPE');
    }

    /** Two staff cancel at the same moment, through a real Apache: the stock may come back only once. */
    public function testACancellationCountsOnceWhenTwoArriveTogether(): void
    {
        $cookies = $this->register();
        $address = $this->address($cookies);
        for ($round = 0; $round < 5; $round++) {
            $variant = $this->forSale();
            $order = $this->order($cookies, $address, $variant);
            $call = ['POST', "/crm/orders/{$order['id']}/cancel", ['from' => 'PLACED', 'reason' => 'Race']];
            $status = array_column($this->atOnce([$call, $call]), 0);
            sort($status);
            self::assertSame([200, 409], $status);
            self::assertSame(5, $this->stock($variant));
        }
    }
}
