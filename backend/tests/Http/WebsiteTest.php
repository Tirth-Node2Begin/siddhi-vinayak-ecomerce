<?php

declare(strict_types=1);

namespace Tests\Http;

use App\Http\Response;
use App\Services\SettingsService;
use App\Support\Clock;
use App\Support\Uuid;

/** The website API: the public catalogue, enquiries, and what the CRM does with them. */
final class WebsiteTest extends CatalogueTestCase
{
    private const MOBILE = '+919876543210';

    protected function setUp(): void
    {
        parent::setUp();
        $this->manager = $this->staff(['catalog.view', 'catalog.edit', 'prices.edit', 'enquiries.view', 'enquiries.manage', 'activity.view']);
        $this->db->run('DELETE FROM rate_limits');
    }

    private function website(string $line, array $body = [], ?string $key = null, array $headers = []): Response
    {
        return $this->send($line, (require dirname(__DIR__, 2) . '/src/website-routes.php')($this->app), $headers + ['idempotency-key' => $key ?? Uuid::v7()], body: $body);
    }

    /** @return array<string, mixed>|null the product as the website gets it */
    private function shown(string $id): ?array
    {
        $answer = $this->website('GET /store/catalogue');
        self::assertSame(200, $answer->status, $answer->body);

        return array_column(json_decode($answer->body, true)['products'], null, 'id')[$id] ?? null;
    }

    /** @return array{string, string} the IDs of a product with a photo, not published yet, and of its variant */
    private function draft(array $fields = [], array $prices = []): array
    {
        $id = $this->product($this->db->value("SELECT id FROM categories WHERE slug = 'panels-and-distribution'"), fields: $fields);
        $variant = $this->ok('POST', "/crm/products/$id/variants", [
            'sku' => strtoupper("P-$this->tag-" . bin2hex(random_bytes(3))), 'label' => '4-way', 'options' => [['name' => 'Ways', 'value' => '4-way']], 'lowStockLevel' => 1,
        ] + $prices)['id'];
        $this->ok('PUT', "/crm/products/$id/images", ['version' => 1, 'images' => [['uploadId' => $this->file('PRODUCT_IMAGE'), 'alt' => null, 'variantId' => null]]]);

        return [$id, $variant];
    }

    private function publish(string $id): void
    {
        $this->ok('POST', "/crm/products/$id/publish", ['version' => $this->ok('GET', "/crm/products/$id")['version']]);
    }

    private function message(array $changes = []): array
    {
        return $changes + ['name' => "Asker $this->tag", 'mobile' => self::MOBILE, 'message' => 'Please call me.'];
    }

    public function testEachApiHasOnlyItsOwnRoutes(): void
    {
        self::assertSame('404', (string) $this->send('GET /store/catalogue')->status);
        self::assertSame('404', (string) $this->website('GET /crm/products')->status);
        self::assertSame('404', (string) $this->website('POST /crm/auth/login')->status);
        self::assertSame('siddhi-vinayak-website', json_decode($this->website('GET /health')->body, true)['app']);
    }

    public function testAnEditInTheCrmShowsOnTheWebsite(): void
    {
        [$id, $variant] = $this->draft(prices: ['mrpPaise' => 200000, 'customerPricePaise' => 150000, 'retailerPricePaise' => 130000]);
        self::assertNull($this->shown($id));
        $this->publish($id);

        $product = $this->shown($id);
        self::assertSame(['BUY_ONLINE', 150000, 200000], [$product['sellingMode'], $product['variants'][0]['customerPricePaise'], $product['variants'][0]['mrpPaise']]);
        self::assertSame(['id', 'sku', 'label', 'options', 'mrpPaise', 'customerPricePaise', 'stockOnHand', 'lowStockLevel'], array_keys($product['variants'][0]));
        self::assertStringNotContainsStringIgnoringCase('retailerPrice', $this->website('GET /store/catalogue')->body);
        self::assertStringNotContainsStringIgnoringCase('costPrice', $this->website('GET /store/catalogue')->body);

        $this->ok('PATCH', "/crm/variants/$variant/prices", ['version' => 1, 'mrpPaise' => null, 'customerPricePaise' => 140000, 'retailerPricePaise' => 130000]);
        $this->ok('PATCH', "/crm/products/$id", ['version' => $product = $this->ok('GET', "/crm/products/$id")['version'], 'name' => "Renamed $this->tag"]);
        self::assertSame(["Renamed $this->tag", 140000], [$this->shown($id)['name'], $this->shown($id)['variants'][0]['customerPricePaise']]);

        $this->ok('POST', "/crm/products/$id/unpublish", ['version' => $product + 1]);
        self::assertNull($this->shown($id));
    }

    public function testAQuoteProductNeedsADescriptionButNoPrice(): void
    {
        [$id, $variant] = $this->draft();
        // without a price it stays a product to buy, and stays off the website
        $error = $this->refused('PUBLISH_CHECK_FAILED', 'POST', "/crm/products/$id/publish", ['version' => 2]);
        self::assertStringStartsWith('prices:', $error['missing'][0]);

        $this->ok('PATCH', "/crm/products/$id", ['version' => 2, 'sellingMode' => 'REQUEST_QUOTE', 'leadTime' => '2 to 3 weeks']);
        self::assertSame(['scope'], $this->refused('PUBLISH_CHECK_FAILED', 'POST', "/crm/products/$id/publish", ['version' => 3])['missing']);
        $this->ok('PATCH', "/crm/products/$id", ['version' => 3, 'shortDescription' => 'Built to your drawing.']);
        $this->publish($id);
        self::assertSame(['REQUEST_QUOTE', '2 to 3 weeks', null], [$this->shown($id)['sellingMode'], $this->shown($id)['leadTime'], $this->shown($id)['variants'][0]['customerPricePaise']]);

        // a price for our own use never gets out
        $this->ok('PATCH', "/crm/variants/$variant/prices", ['version' => 1, 'mrpPaise' => 900000, 'customerPricePaise' => 800000, 'retailerPricePaise' => 700000]);
        self::assertSame([null, null], [$this->shown($id)['variants'][0]['customerPricePaise'], $this->shown($id)['variants'][0]['mrpPaise']]);

        // and it can't be switched to a product to buy while it has none
        $this->ok('PATCH', "/crm/variants/$variant/prices", ['version' => 2, 'mrpPaise' => null, 'customerPricePaise' => null, 'retailerPricePaise' => null]);
        $this->refused('PUBLISH_CHECK_FAILED', 'PATCH', "/crm/products/$id", ['version' => 5, 'sellingMode' => 'BUY_ONLINE']);
    }

    public function testTheCompanyDetailsLeaveTheBankOut(): void
    {
        $bank = ['bank' => ['name' => 'Test Bank', 'accountNumber' => '000111222333', 'ifsc' => 'TEST0000001', 'branch' => 'Test']];
        $before = $this->db->value("SELECT value FROM settings WHERE `key` = 'company'");
        $this->db->run("UPDATE settings SET value = ? WHERE `key` = 'company'", [json_encode($bank + SettingsService::DEFAULTS['company'])]);
        try {
            $answer = $this->website('GET /store/catalogue')->body;
        } finally {
            $this->db->run("UPDATE settings SET value = ? WHERE `key` = 'company'", [$before]);
        }
        self::assertStringNotContainsString('000111222333', $answer);
        $company = json_decode($answer, true)['company'];
        self::assertSame(['name', 'phone', 'email', 'address'], array_keys($company));
        self::assertStringEndsWith('Surat, Gujarat 394315', $company['address']);
    }

    /** In 2035, so that no order of another test counts. */
    public function testStaffChooseWhichProductOpensTheHomePage(): void
    {
        $prices = ['customerPricePaise' => 150000, 'retailerPricePaise' => 130000];
        [$day, $week, $month, $gone] = array_map(function () use ($prices): array {
            [$id, $variant] = $this->draft(prices: $prices);
            $this->publish($id);

            return [$id, $variant];
        }, range(1, 4));
        $this->db->run('UPDATE product_variants SET stockOnHand = 5 WHERE id IN (?, ?, ?)', [$day[1], $week[1], $month[1]]); // $gone is sold out
        $buyer = $this->buyer()['id'];
        $before = $this->db->value("SELECT value FROM settings WHERE `key` = 'website'");
        $orders = [];
        $sell = function (array $product, string $placedAt, int $times, int $quantity = 1, array $order = [], int $returned = 0) use ($buyer, &$orders): void {
            while ($times-- > 0) {
                $orders[] = $id = Uuid::v7();
                $this->db->insert('orders', $order + [
                    'id' => $id, 'orderNumber' => 'H-' . substr($id, -12), 'userId' => $buyer, 'buyerType' => 'CUSTOMER', 'status' => 'PLACED', 'paymentMethod' => 'COD',
                    'subtotalPaise' => 100, 'totalPaise' => 100, 'taxType' => 'INTRA_STATE', 'placeOfSupplyStateCode' => '24', 'shipName' => 'Test', 'shipMobile' => '+919000000999',
                    'shipLine1' => '1 Test Road', 'shipCity' => 'Surat', 'shipStateCode' => '24', 'shipPincode' => '395001', 'placedAt' => $placedAt,
                ]);
                $this->db->insert('order_items', [
                    'id' => Uuid::v7(), 'orderId' => $id, 'variantId' => $product[1], 'productName' => 'x', 'variantLabel' => 'x', 'sku' => 'x', 'hsnCode' => '940542', 'unit' => 'PIECE',
                    'quantity' => $quantity, 'returnedQuantity' => $returned, 'unitPricePaise' => 100, 'gstRateBp' => 0, 'taxablePaise' => 100 * $quantity, 'totalPaise' => 100 * $quantity,
                ]);
            }
        };
        /** @return array{string|null, string|null} the product's ID and the reason */
        $hero = function (string $rule): array {
            $this->db->run("REPLACE INTO settings (`key`, value) VALUES ('website', ?)", [json_encode(['heroProduct' => $rule])]);
            $answer = json_decode($this->website('GET /store/catalogue')->body, true);

            return [array_column($answer['products'], 'id', 'slug')[$answer['hero']['slug']] ?? null, $answer['hero']['reason']];
        };
        try {
            Clock::fix('2035-06-30 12:00:00');
            self::assertSame([$month[0], 'NEWEST'], $hero('NEWEST')); // the one published last that is not sold out
            self::assertContains($hero('BEST_SELLER_DAY')[1], ['BEST_SELLER', 'NEWEST']); // no sale this month; older ones are of other tests

            $sell($month, '2035-06-10 12:00:00', 4);
            self::assertSame([$month[0], 'BEST_SELLER_MONTH'], $hero('BEST_SELLER_DAY')); // nothing sold in a day or a week
            $sell($week, '2035-06-25 12:00:00', 3);
            $sell($day, '2035-06-30 09:00:00', 2);
            $sell($month, '2035-06-30 09:00:00', 1, 90); // one large order is one sale
            $sell($month, '2035-06-30 10:00:00', 5, order: ['status' => 'CANCELLED', 'cancelledAt' => '2035-06-30 10:30:00', 'cancelledBy' => 'USER', 'cancelReason' => 'x']);
            $sell($month, '2035-06-30 10:00:00', 5, returned: 1);
            $sell($gone, '2035-06-30 11:00:00', 9);
            self::assertSame([$day[0], 'BEST_SELLER_DAY'], $hero('BEST_SELLER_DAY'));
            self::assertSame([$week[0], 'BEST_SELLER_WEEK'], $hero('BEST_SELLER_WEEK'));
            self::assertSame([$month[0], 'BEST_SELLER_MONTH'], $hero('BEST_SELLER_MONTH'));
            self::assertSame('BEST_SELLER', $hero('BEST_SELLER')[1]);
        } finally {
            Clock::fix(null);
            foreach ($orders as $id) {
                $this->db->run('DELETE FROM order_items WHERE orderId = ?', [$id]);
                $this->db->run('DELETE FROM orders WHERE id = ?', [$id]);
            }
            $this->db->run("DELETE FROM settings WHERE `key` = 'website'");
            if ($before !== null) {
                $this->db->insert('settings', ['key' => 'website', 'value' => $before]);
            }
        }
    }

    public function testAQuoteRequestReachesTheCrmAndKeepsWhatWasAsked(): void
    {
        [$id, $variant] = $this->draft(['sellingMode' => 'REQUEST_QUOTE', 'shortDescription' => 'Built to your drawing.']);
        $ask = $this->message(['productId' => $id, 'variantId' => $variant, 'quantity' => 3, 'email' => ' Buyer@Example.com ']);
        self::assertSame('VALIDATION_FAILED', self::code($this->website('POST /store/enquiries', $ask))); // not published
        $this->publish($id);

        $key = Uuid::v7();
        $answer = $this->website('POST /store/enquiries', $ask, $key);
        self::assertSame(200, $answer->status, $answer->body);
        $number = json_decode($answer->body, true)['enquiryNumber'];
        self::assertMatchesRegularExpression('/^ENQ-\d{6}$/', $number);
        // the same request again, as after a lost answer
        self::assertSame($answer->body, $this->website('POST /store/enquiries', $ask, $key)->body);

        $list = $this->ok('GET', "/crm/enquiries?q=$this->tag&status=NEW&kind=QUOTE");
        self::assertSame([1, $number, "Lamp $this->tag"], [$list['total'], $list['items'][0]['enquiryNumber'], $list['items'][0]['productName']]);
        $this->ok('PATCH', "/crm/products/$id", ['version' => 3, 'name' => 'Something else']);
        $enquiry = $this->ok('GET', "/crm/enquiries/{$list['items'][0]['id']}");
        self::assertSame(
            ['QUOTE', 'NEW', "Lamp $this->tag", '4-way', 3, 'buyer@example.com', self::MOBILE],
            array_map(fn ($field) => $enquiry[$field], ['kind', 'status', 'productName', 'variantLabel', 'quantity', 'email', 'mobile']),
        );
        self::assertSame(0, $this->db->value('SELECT COUNT(*) FROM stock_movements WHERE variantId = ?', [$variant]));
        // a phone number as people type it
        self::assertSame($list['total'], $this->ok('GET', '/crm/enquiries?q=' . rawurlencode('+91 98765 43210') . '&kind=QUOTE')['total']);
    }

    public function testStaffWorkOnAnEnquiry(): void
    {
        $this->website('POST /store/enquiries', $this->message());
        $id = $this->ok('GET', "/crm/enquiries?q=$this->tag")['items'][0]['id'];
        $first = $this->ok('GET', "/crm/enquiries/$id");
        self::assertSame(['MESSAGE', null, []], [$first['kind'], $first['productName'], $first['events']]);
        self::assertContains($this->manager['id'], array_column($first['staff'], 'id'));

        $saved = $this->ok('PATCH', "/crm/enquiries/$id", [
            'updatedAt' => $first['updatedAt'], 'status' => 'IN_PROGRESS', 'assignedToId' => $this->manager['id'], 'note' => "Called.\nWants 5.",
        ]);
        $enquiry = $this->ok('GET', "/crm/enquiries/$id");
        self::assertSame(['IN_PROGRESS', 'Test Staff', $saved['updatedAt']], [$enquiry['status'], $enquiry['assignedTo'], $enquiry['updatedAt']]);
        self::assertSame(['NEW', 'IN_PROGRESS', "Called.\nWants 5.", 'Test Staff'], array_map(fn ($key) => $enquiry['events'][0][$key], ['fromStatus', 'toStatus', 'note', 'staffName']));

        $this->refused('VERSION_CONFLICT', 'PATCH', "/crm/enquiries/$id", ['updatedAt' => $first['updatedAt'], 'status' => 'CLOSED']);
        $gone = $this->staff([], ['status' => 'DEACTIVATED']);
        self::assertArrayHasKey('assignedToId', $this->refused('VALIDATION_FAILED', 'PATCH', "/crm/enquiries/$id", ['updatedAt' => $saved['updatedAt'], 'assignedToId' => $gone['id']])['fields']);
        $this->refused('VALIDATION_FAILED', 'PATCH', "/crm/enquiries/$id", ['updatedAt' => $saved['updatedAt'], 'message' => 'Rewritten']);
        $this->ok('PATCH', "/crm/enquiries/$id", ['updatedAt' => $saved['updatedAt'], 'note' => 'Second call.']);

        // the log says what changed, but never the text of a note
        $log = $this->audit($id);
        self::assertSame(['enquiry.updated', 'enquiry.note_added'], array_column($log, 'action'));
        self::assertSame(['status' => 'IN_PROGRESS', 'assignedToId' => $this->manager['id']], $log[0]['after']);
        self::assertStringNotContainsString('call', json_encode($log[1]));
        self::assertSame($enquiry['enquiryNumber'], $this->ok('GET', "/crm/activity?entityId=$id")['items'][0]['record']['label']);

        $viewer = $this->staff(['enquiries.view']);
        $this->ok('GET', "/crm/enquiries/$id", staff: $viewer);
        $this->refused('FORBIDDEN', 'PATCH', "/crm/enquiries/$id", ['updatedAt' => $saved['updatedAt'], 'status' => 'CLOSED'], $viewer);
        $this->refused('FORBIDDEN', 'GET', '/crm/enquiries', staff: $this->staff(['orders.view']));
    }

    public function testRefusesWrongEnquiriesAndTooMany(): void
    {
        $wrong = [
            [['name' => ' '], 'name'], [['mobile' => '12345'], 'mobile'], [['email' => 'x'], 'email'], [['message' => ''], 'message'],
            [['quantity' => 2], 'quantity'], [['status' => 'WON'], 'status'], [['productId' => Uuid::v7()], 'productId'],
        ];
        foreach ($wrong as [$change, $field]) {
            $answer = $this->website('POST /store/enquiries', $this->message($change));
            self::assertArrayHasKey($field, json_decode($answer->body, true)['error']['fields'] ?? [], $answer->body);
        }
        self::assertSame('FORBIDDEN', self::code($this->website('POST /store/enquiries', $this->message(), headers: ['origin' => 'https://example.com'])));

        $codes = array_map(fn () => self::code($this->website('POST /store/enquiries', $this->message())), range(1, 7));
        self::assertSame(['200', '200', '200', '200', '200', 'RATE_LIMITED', 'RATE_LIMITED'], $codes);
        self::assertSame('200', self::code($this->website('POST /store/enquiries', $this->message(['mobile' => '+919876543211']))));
    }
}
