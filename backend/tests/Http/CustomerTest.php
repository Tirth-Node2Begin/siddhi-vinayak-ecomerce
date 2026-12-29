<?php

declare(strict_types=1);

namespace Tests\Http;

use App\Http\Response;
use App\Support\Uuid;

/** Buyers in the CRM (backend.md §8.11). Each test searches for names of its own. */
final class CustomerTest extends ApiTestCase
{
    /** Makes every name and email of a test its own */
    private string $tag;
    /** @var array{id: string, roleId: string, cookies: array<string, string>} */
    private array $sales;

    protected function setUp(): void
    {
        parent::setUp();
        $this->tag = bin2hex(random_bytes(5));
        $this->sales = $this->staff(['customers.view', 'orders.view']);
    }

    public function testTheProfileHasTheDefaultAddressFirst(): void
    {
        $id = $this->customer(['mobileVerifiedAt' => '2026-12-24 10:05:00', 'createdAt' => '2026-12-24 10:05:00']);
        $this->address($id, ['label' => 'Site', 'city' => 'Bharuch', 'createdAt' => '2026-12-01 00:00:00']);
        $this->address($id, ['label' => 'Home', 'city' => 'Surat', 'isDefault' => true, 'createdAt' => '2026-12-02 00:00:00']);

        $detail = $this->ok("/crm/customers/$id");
        self::assertSame(['Home', 'Site'], array_column($detail['addresses'], 'label'));
        self::assertSame([true, false], array_column($detail['addresses'], 'isDefault'));
        self::assertSame('2026-12-24T10:05:00.000Z', $detail['mobileVerifiedAt']);
        self::assertNull($detail['emailVerifiedAt']);
        self::assertNull($detail['retailer']);
        self::assertSame(0, $detail['orderCount']);
        self::assertSame(['items' => [], 'page' => 1, 'pageSize' => 25, 'total' => 0], $detail['orders']);

        $row = $this->rows()[0];
        self::assertSame(['Surat', null, null, 0], [$row['city'], $row['businessName'], $row['retailerStatus'], $row['orderCount']]);
    }

    public function testCityMatchesTheDisplayedCityAcrossPages(): void
    {
        $city = "New Town $this->tag";
        $customer = $this->customer();
        $this->address($customer, ['city' => $city, 'isDefault' => true]);
        $this->address($customer, ['city' => "Other $this->tag"]);
        $retailer = RetailerTest::addRetailer($this->db, ['city' => $city], ['name' => "Shop $this->tag"]);
        $this->customer(); // no address

        $path = "/crm/customers?q=$this->tag&city=" . rawurlencode($city);
        $first = $this->ok("$path&pageSize=1");
        self::assertSame(2, $first['total']);
        self::assertCount(1, $first['items']);
        self::assertSame([$retailer['userId']], array_column($this->ok("$path&type=RETAILER")['items'], 'id'));
        self::assertSame([], $this->rows('&city=New'));
        self::assertSame([], $this->rows("&city=Other%20$this->tag"));

        $this->address($retailer['userId'], ['city' => "Office $this->tag", 'isDefault' => true]);
        $filtered = $this->ok($path);
        self::assertSame([$customer], array_column($filtered['items'], 'id'));
        self::assertContains($city, $filtered['cities']);
        self::assertContains("Office $this->tag", $filtered['cities']);
        self::assertNotContains("Other $this->tag", $filtered['cities']);
    }

    public function testTwoBuyersWithTheSameNameKeepTheirOwnOrders(): void
    {
        [$first, $second] = [$this->customer(), $this->customer()];
        $old = $this->order($first, '2026-12-01 00:00:00');
        $new = $this->order($first, '2026-12-02 00:00:00');
        $other = $this->order($second, '2026-12-03 00:00:00');

        $detail = $this->ok("/crm/customers/$first");
        self::assertSame([$new, $old], array_column($detail['orders']['items'], 'id'));
        self::assertEqualsCanonicalizing(['id', 'orderNumber', 'createdAt', 'status', 'paymentStatus', 'totalPaise'], array_keys($detail['orders']['items'][0]));
        self::assertSame([2, 2], [$detail['orderCount'], $detail['orders']['total']]);
        self::assertSame([$other], array_column($this->ok("/crm/customers/$second")['orders']['items'], 'id'));
        self::assertSame([$first => 2, $second => 1], array_column($this->rows('&sort=orderCount:desc'), 'orderCount', 'id'));
    }

    public function testOrdersComeInPagesAndOnlyWithTheRightToSeeThem(): void
    {
        $id = $this->customer();
        for ($i = 0; $i < 26; $i++) {
            $this->order($id, '2026-12-01 00:00:00'); // the same moment, so the ID decides
        }
        $pages = [$this->ok("/crm/customers/$id")['orders'], $this->ok("/crm/customers/$id?ordersPage=2")['orders']];
        self::assertSame([25, 1], array_map(fn (array $page) => count($page['items']), $pages));
        self::assertCount(26, array_unique(array_column([...$pages[0]['items'], ...$pages[1]['items']], 'id')));
        self::assertSame([2, 26], [$pages[1]['page'], $pages[1]['total']]);

        $detail = $this->ok("/crm/customers/$id", $this->staff(['customers.view']));
        self::assertArrayNotHasKey('orders', $detail);
        self::assertSame(26, $detail['orderCount']);
        self::assertSame('VALIDATION_FAILED', self::code($this->get("/crm/customers/$id?ordersPage=0")));
    }

    public function testARetailerLinksToTheApplicationWithoutItsNumbers(): void
    {
        $retailer = RetailerTest::addRetailer($this->db, ['businessName' => "Switch House $this->tag"], ['name' => "Ravi $this->tag"]);
        self::assertNotSame($retailer['id'], $retailer['userId']);
        $answer = $this->get("/crm/customers/{$retailer['userId']}");
        $detail = json_decode($answer->body, true);
        self::assertSame(
            ['profileId' => $retailer['id'], 'businessName' => "Switch House $this->tag", 'status' => 'PENDING', 'submittedAt' => '2026-12-24T10:05:00.000Z'],
            $detail['retailer'],
        );
        self::assertSame($retailer['userId'], $this->ok("/crm/retailers/{$retailer['id']}")['userId']);
        self::assertSame('NOT_FOUND', self::code($this->get("/crm/customers/{$retailer['id']}"))); // the other kind of ID

        $list = $this->get("/crm/customers?q=$this->tag");
        self::assertSame(["Switch House $this->tag", 'PENDING', 'Surat'], array_map(
            fn (string $key) => json_decode($list->body, true)['items'][0][$key],
            ['businessName', 'retailerStatus', 'city'],
        ));
        foreach ([$answer->body, $list->body] as $body) {
            self::assertStringNotContainsString($retailer['pan'], $body); // the GSTIN contains it too
        }
    }

    public function testSearch(): void
    {
        $mobile = RetailerTest::mobile();
        $digits = substr($mobile, 3);
        $id = $this->customer(['name' => "Asha 100%_Patel $this->tag", 'email' => "$this->tag.asha@example.com", 'mobile' => $mobile]);
        $this->customer(['name' => "Asha 1000 Patel $this->tag"]);
        $shop = RetailerTest::addRetailer($this->db, ['businessName' => "Volt\\Mart $this->tag"], ['name' => "Meena $this->tag"]);

        foreach (["$this->tag ASHA 100%", "patel $this->tag 0%_p", "$this->tag.asha@example.com"] as $q) {
            self::assertSame([$id], $this->ids($q), $q);
        }
        self::assertSame([$shop['userId']], $this->ids("volt $this->tag"));
        self::assertSame([$shop['userId']], $this->ids("t\\m $this->tag"));
        self::assertSame([], $this->ids("asha volt $this->tag")); // every word must fit
        $spaced = substr($digits, 0, 5) . ' ' . substr($digits, 5);
        foreach ([$digits, $spaced, substr($digits, 0, 5) . '-' . substr($digits, 5), "0$digits", "+91 $spaced", "91$digits", "0091 $digits", substr($digits, 1)] as $q) {
            self::assertSame([$id], $this->ids($q), $q);
        }
        self::assertSame([], $this->ids(strrev($this->tag) . 'zz'));
        self::assertGreaterThan(2, $this->ok('/crm/customers?q=%20')['total']); // only a space is no search
    }

    public function testJoinedDaysInIndiaAndInclusiveOrderCounts(): void
    {
        $this->customer(['createdAt' => '2026-12-01 18:29:59.999999']);
        $first = $this->customer(['createdAt' => '2026-12-01 18:30:00']);
        $last = $this->customer(['createdAt' => '2026-12-02 18:29:59.999999']);
        $next = $this->customer(['createdAt' => '2026-12-02 18:30:00']);
        $this->order($first, '2026-12-03 00:00:00');
        $this->order($first, '2026-12-04 00:00:00');
        $this->order($next, '2026-12-04 00:00:00');

        $day = '&from=2026-12-02&to=2026-12-02';
        self::assertSame([$last, $first], array_column($this->rows($day), 'id'));
        self::assertSame([$last], array_column($this->rows("$day&maxOrders=0"), 'id'));
        self::assertSame([$first], array_column($this->rows("$day&minOrders=2&maxOrders=2"), 'id'));
        self::assertSame([$next], array_column($this->rows('&minOrders=1&maxOrders=1'), 'id'));
        $page = $this->ok("/crm/customers?q=$this->tag&minOrders=1&pageSize=1&page=2");
        self::assertSame(2, $page['total']);
        self::assertSame([$first], array_column($page['items'], 'id'));
        self::assertGreaterThanOrEqual(2, $this->ok("/crm/customers?q=$this->tag&maxOrders=0")['maxOrderCount']);
        foreach (['from=2026-02-30', 'minOrders=-1', 'maxOrders=1.5'] as $query) {
            self::assertSame('VALIDATION_FAILED', self::code($this->get("/crm/customers?$query")), $query);
        }
    }

    public function testFiltersSortsAndPages(): void
    {
        $asha = $this->customer(['name' => "Asha $this->tag", 'createdAt' => '2026-12-02 00:00:00']);
        $bina = $this->customer(['name' => "Bina $this->tag", 'createdAt' => '2026-12-03 00:00:00', 'status' => 'DISABLED']);
        $chetan = RetailerTest::addRetailer($this->db, [], ['name' => "Chetan $this->tag", 'createdAt' => '2026-12-01 00:00:00'])['userId'];
        $this->order($bina, '2026-12-04 00:00:00');

        foreach ([
            '' => [$bina, $asha, $chetan],
            '&sort=createdAt:asc' => [$chetan, $asha, $bina],
            '&sort=name:asc' => [$asha, $bina, $chetan],
            '&sort=name:desc' => [$chetan, $bina, $asha],
            '&sort=orderCount:desc' => [$bina, max($asha, $chetan), min($asha, $chetan)],
            '&sort=orderCount:asc' => [min($asha, $chetan), max($asha, $chetan), $bina],
            '&type=RETAILER' => [$chetan],
            '&type=CUSTOMER' => [$bina, $asha],
            '&pageSize=2&page=2' => [$chetan],
            '&page=9' => [],
        ] as $query => $expected) {
            self::assertSame($expected, array_column($this->rows($query), 'id'), $query);
        }
        self::assertSame(3, $this->ok("/crm/customers?q=$this->tag&pageSize=2")['total']);
        self::assertSame('DISABLED', $this->rows()[0]['accountStatus']);
        foreach (['type=STAFF', 'city=' . str_repeat('a', 81), 'sort=email:asc', 'page=0', 'pageSize=101'] as $query) {
            self::assertSame('VALIDATION_FAILED', self::code($this->get("/crm/customers?$query")), $query);
        }
    }

    public function testUnknownAndMalformedIds(): void
    {
        foreach ([Uuid::v7(), 'x', '1%20OR%201'] as $id) {
            self::assertSame('NOT_FOUND', self::code($this->get("/crm/customers/$id")));
        }
    }

    /** @param array<string, mixed> $user */
    private function customer(array $user = []): string
    {
        return RetailerTest::addUser($this->db, $user + ['type' => 'CUSTOMER', 'name' => "Same Name $this->tag"]);
    }

    /** @param array<string, mixed> $address */
    private function address(string $userId, array $address): void
    {
        $this->db->insert('addresses', $address + [
            'id' => Uuid::v7(), 'userId' => $userId, 'contactName' => 'Test Buyer', 'mobile' => '+919000000207',
            'line1' => '1 Test Road', 'city' => 'Surat', 'stateCode' => '24', 'pincode' => '395006',
        ]);
    }

    private function order(string $userId, string $createdAt): string
    {
        $id = Uuid::v7();
        $this->db->insert('orders', [
            'id' => $id, 'orderNumber' => 'T-' . strtoupper(bin2hex(random_bytes(7))), 'userId' => $userId, 'buyerType' => 'CUSTOMER',
            'status' => 'PLACED', 'paymentMethod' => 'COD', 'subtotalPaise' => 100000, 'cgstPaise' => 9000, 'sgstPaise' => 9000, 'totalPaise' => 118000,
            'taxType' => 'INTRA_STATE', 'placeOfSupplyStateCode' => '24', 'shipName' => 'Test Buyer', 'shipMobile' => '+919000000207',
            'shipLine1' => '1 Test Road', 'shipCity' => 'Surat', 'shipStateCode' => '24', 'shipPincode' => '395006', 'createdAt' => $createdAt,
        ]);

        return $id;
    }

    private function get(string $path, ?array $staff = null): Response
    {
        return $this->send("GET $path", cookies: ($staff ?? $this->sales)['cookies']);
    }

    /** @return array<string, mixed> */
    private function ok(string $path, ?array $staff = null): array
    {
        $answer = $this->get($path, $staff);
        self::assertSame(200, $answer->status, "$path: $answer->body");

        return json_decode($answer->body, true);
    }

    /** @return list<array<string, mixed>> the buyers of this test */
    private function rows(string $query = ''): array
    {
        return $this->ok("/crm/customers?q=$this->tag$query")['items'];
    }

    /** @return list<string> */
    private function ids(string $q): array
    {
        return array_column($this->ok('/crm/customers?q=' . rawurlencode($q))['items'], 'id');
    }
}
