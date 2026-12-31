<?php

declare(strict_types=1);

namespace Tests\Http;

use App\Support\Clock;
use App\Support\Gstin;
use App\Support\Uuid;
use PHPUnit\Framework\Attributes\DataProvider;

/** Vendors in the CRM (backend.md §8.9). */
final class VendorTest extends CatalogueTestCase
{
    private const OPTIONAL = ['contactPerson', 'mobile', 'email', 'gstin', 'addressLine1', 'city', 'stateCode', 'pincode', 'notes'];

    protected function setUp(): void
    {
        parent::setUp();
        $this->manager = $this->staff(['purchases.view', 'purchases.manage']);
    }

    public function testAVendorIsSavedCleanedUp(): void
    {
        $gstin = self::gstin();
        $sent = [
            'name' => "  Volt $this->tag ", 'contactPerson' => ' Test Person ', 'mobile' => '099983 20254', 'email' => ' Sales@Example.com ',
            'gstin' => ' ' . strtolower($gstin) . ' ', 'addressLine1' => '1 Test Road', 'city' => 'Vadodara', 'stateCode' => '24',
            'pincode' => '390 001', 'notes' => " One\r\nTwo ",
        ];
        $saved = $this->ok('POST', '/crm/vendors', $sent);
        self::assertSame(['id', 'updatedAt'], array_keys($saved));
        $clean = [
            'name' => "Volt $this->tag", 'contactPerson' => 'Test Person', 'mobile' => '+919998320254', 'email' => 'sales@example.com',
            'gstin' => $gstin, 'pincode' => '390001', 'notes' => "One\nTwo",
        ] + $sent;
        $vendor = $clean + $saved + ['isActive' => true];
        self::assertEquals([$vendor], $this->rows());
        self::assertEquals($vendor + ['createdAt' => $saved['updatedAt'], 'purchaseCount' => 0, 'recentPurchases' => []], $this->detail($saved['id']));
        $log = $this->audit($saved['id']);
        self::assertSame([['vendor.created', 'vendor', $this->manager['id']], null], [[$log[0]['action'], $log[0]['entityType'], $log[0]['staffId']], $log[0]['before']]);
        self::assertEquals($clean, $log[0]['after']);

        // emptied again: null, never ""
        $this->edit($saved['id'], array_fill_keys(self::OPTIONAL, ' '));
        self::assertSame(array_fill_keys(self::OPTIONAL, null), $this->optional($saved['id']));
        self::assertSame(array_fill_keys(self::OPTIONAL, null), $this->optional($this->vendor('Blank', array_fill_keys(self::OPTIONAL, ''))));
        self::assertSame(array_fill_keys(self::OPTIONAL, null), $this->optional($this->vendor('Name only')));
    }

    /** What counts as a valid value is in shared-tests/fields.json; this is which rule belongs to which field. */
    #[DataProvider('wrongFields')]
    public function testRefusesWrongFields(string $field, mixed $value, string $message): void
    {
        $id = $this->vendor('Fine');
        $body = [$field => $value];
        self::assertSame([$field => $message], $this->refused('VALIDATION_FAILED', 'POST', '/crm/vendors', $body + ['name' => 'X'])['fields']);
        self::assertSame([$field => $message], $this->refused('VALIDATION_FAILED', 'PATCH', "/crm/vendors/$id", $body + ['updatedAt' => $this->version($id)])['fields']);
    }

    public static function wrongFields(): array
    {
        $long = fn (string $field, int $max) => [$field, str_repeat('x', $max + 1), "Use at most $max characters."];

        return [
            ['name', ' ', 'Fill in this field.'],
            $long('name', 160),
            $long('contactPerson', 120),
            ['mobile', '12345', 'Enter a 10-digit mobile number.'],
            ['email', 'sales@', 'Enter a valid email address.'],
            ['gstin', '24ABCDE1234F1Z', 'GSTIN must be 15 characters.'],
            ['gstin', '27AAPFU0939F1ZW', 'This GSTIN is not valid. Check it against the GST certificate.'],
            $long('addressLine1', 160),
            $long('city', 80),
            ['stateCode', '99', 'Choose a state.'],
            ['pincode', '012345', 'Enter a 6-digit pincode.'],
            $long('notes', 500),
        ];
    }

    public function testStatusIsYesOrNoAndOnlyForAnEdit(): void
    {
        $id = $this->vendor('Fine');
        self::assertSame(['isActive'], array_keys($this->refused('VALIDATION_FAILED', 'POST', '/crm/vendors', ['name' => 'X', 'isActive' => false])['fields']));
        self::assertSame(['isActive'], array_keys($this->refused('VALIDATION_FAILED', 'PATCH', "/crm/vendors/$id", ['updatedAt' => $this->version($id), 'isActive' => 'no'])['fields']));
        self::assertSame(['updatedAt'], array_keys($this->refused('VALIDATION_FAILED', 'PATCH', "/crm/vendors/$id", ['isActive' => false])['fields']));
        self::assertTrue($this->detail($id)['isActive']);
    }

    public function testAGstinBelongsToOneVendor(): void
    {
        $gstin = self::gstin();
        $first = $this->vendor('First', ['gstin' => $gstin]);
        $second = $this->vendor('Second');
        $this->vendor('Third'); // the second one without a GSTIN
        $taken = ['gstin' => "First $this->tag already has this GSTIN."];
        self::assertSame($taken, $this->refused('CONFLICT', 'POST', '/crm/vendors', ['name' => "Fourth $this->tag", 'gstin' => strtolower($gstin)])['fields']);
        self::assertSame($taken, $this->refused('CONFLICT', 'PATCH', "/crm/vendors/$second", ['updatedAt' => $this->version($second), 'name' => 'Lost', 'gstin' => $gstin])['fields']);
        self::assertSame(["First $this->tag", "Second $this->tag", "Third $this->tag"], array_column($this->rows(), 'name'));

        $this->edit($first, ['gstin' => $gstin]); // its own
        $this->edit($first, ['gstin' => null]);
        $this->edit($second, ['gstin' => $gstin]);
        self::assertSame($gstin, $this->detail($second)['gstin']);
    }

    public function testAnOldVersionChangesNothing(): void
    {
        $id = $this->vendor('Before');
        $old = $this->version($id);
        $new = $this->edit($id, ['city' => 'Surat']);
        self::assertGreaterThan($old, $new);
        $error = $this->refused('VERSION_CONFLICT', 'PATCH', "/crm/vendors/$id", ['updatedAt' => $old, 'name' => 'After']);
        self::assertSame($new, $error['updatedAt']);
        self::assertSame(["Before $this->tag", 'Surat'], [$this->detail($id)['name'], $this->detail($id)['city']]);
        self::assertSame(['vendor.created', 'vendor.updated'], array_column($this->audit($id), 'action'));
        foreach (['GET', 'PATCH'] as $method) {
            $this->refused('NOT_FOUND', $method, '/crm/vendors/' . Uuid::v7(), ['updatedAt' => $old]);
        }
    }

    public function testSwitchedOffItKeepsItsPurchases(): void
    {
        $id = $this->vendor('Switch');
        $purchase = $this->purchase($id, '2026-12-01 05:00:00');
        $this->edit($id, ['isActive' => false]);
        self::assertSame([false, 1, [$purchase]], [$this->detail($id)['isActive'], $this->detail($id)['purchaseCount'], array_column($this->detail($id)['recentPurchases'], 'id')]);
        self::assertSame([[], [$id], [$id]], [
            array_column($this->rows('&active=true'), 'id'), array_column($this->rows('&active=false'), 'id'), array_column($this->rows(), 'id'),
        ]);
        $this->edit($id, ['isActive' => true]);
        self::assertSame([[$id], []], [array_column($this->rows('&active=true'), 'id'), array_column($this->rows('&active=false'), 'id')]);

        $log = $this->audit($id);
        self::assertSame(['vendor.created', 'vendor.deactivated', 'vendor.reactivated'], array_column($log, 'action'));
        self::assertSame([['isActive' => true], ['isActive' => false]], [$log[1]['before'], $log[1]['after']]);
    }

    public function testTheTenLatestPurchases(): void
    {
        $id = $this->vendor('Busy');
        $this->purchase($this->vendor('Other'), '2026-12-28 05:00:00');
        $ids = [];
        for ($day = 1; $day <= 12; $day++) {
            array_unshift($ids, $this->purchase($id, sprintf('2026-12-%02d 05:00:00', $day)));
        }
        $detail = $this->detail($id);
        self::assertSame(12, $detail['purchaseCount']);
        self::assertSame(array_slice($ids, 0, 10), array_column($detail['recentPurchases'], 'id'));
        self::assertEquals([
            'id' => $ids[0], 'purchaseNumber' => $detail['recentPurchases'][0]['purchaseNumber'], 'vendorInvoiceNumber' => 'INV-2026-12-12 05:00:00',
            'vendorInvoiceDate' => '2026-12-11', 'status' => 'RECEIVED', 'totalPaise' => 59000, 'receivedAt' => '2026-12-12T05:00:00.000Z',
        ], $detail['recentPurchases'][0]);
    }

    public function testSearch(): void
    {
        // no 91 in anything random, or the last search here finds it
        $this->tag = str_replace('91', '92', $this->tag);
        $number = str_replace('91', '92', (string) random_int(6000000000, 9999999999));
        do {
            $gstin = self::gstin();
        } while (str_contains($gstin, '91'));
        $all = $this->vendor('Volt 100%_Copper', [
            'contactPerson' => "Meera $this->tag", 'mobile' => $number, 'email' => "sales@$this->tag.example.com", 'gstin' => $gstin, 'city' => "Surat$this->tag",
        ]);
        $this->vendor('Volt 100 Copper');
        $spaced = substr($number, 0, 5) . ' ' . substr($number, 5);
        foreach ([
            "copper VOLT 100%_ $this->tag", "meera $this->tag", "sales@$this->tag", strtolower($gstin), "surat$this->tag", "$this->tag $number",
            $number, $spaced, "+91 $spaced", "0$spaced", "91$number", "+91-$spaced",
        ] as $q) {
            self::assertSame([$all], array_column($this->found($q)['items'], 'id'), $q);
        }
        self::assertSame(2, $this->found("volt copper $this->tag")['total']);
        foreach (["volt missing $this->tag", "volt \\ $this->tag"] as $q) {
            self::assertSame(0, $this->found($q)['total'], $q);
        }
        self::assertSame(0, $this->ok('GET', '/crm/vendors?q=' . urlencode("91 $this->tag"))['total']); // the +91 of everyone
    }

    public function testPagesByName(): void
    {
        $ids = array_map(fn (string $name) => $this->vendor($name), ['Beta', 'alpha', 'Gamma']);
        $twins = [$this->vendor('Delta'), $this->vendor('Delta')];
        sort($twins);
        $page = fn (int $number) => $this->ok('GET', "/crm/vendors?q=$this->tag&pageSize=2&page=$number");
        self::assertSame([$ids[1], $ids[0]], array_column($page(1)['items'], 'id'));
        self::assertSame($twins, array_column($page(2)['items'], 'id'));
        self::assertSame([$ids[2]], array_column($page(3)['items'], 'id'));
        self::assertSame(['items' => [], 'page' => 4, 'pageSize' => 2, 'total' => 5], $page(4));
        self::assertSame(25, $this->ok('GET', '/crm/vendors')['pageSize']);
        $this->refused('VALIDATION_FAILED', 'GET', '/crm/vendors?active=maybe');
    }

    public function testARepeatedRequestAddsNothing(): void
    {
        $key = ['idempotency-key' => Uuid::v7()];
        $first = $this->ok('POST', '/crm/vendors', ['name' => "Once $this->tag"], headers: $key);
        self::assertSame($first, $this->ok('POST', '/crm/vendors', ['name' => "Once $this->tag"], headers: $key));
        self::assertCount(1, $this->rows());
    }

    private function vendor(string $name, array $fields = []): string
    {
        return $this->ok('POST', '/crm/vendors', $fields + ['name' => "$name $this->tag"])['id'];
    }

    /** @return string the new version */
    private function edit(string $id, array $fields): string
    {
        return $this->ok('PATCH', "/crm/vendors/$id", ['updatedAt' => $this->version($id)] + $fields)['updatedAt'];
    }

    private function version(string $id): string
    {
        return Clock::toApi($this->db->value('SELECT updatedAt FROM vendors WHERE id = ?', [$id]));
    }

    /** @return array<string, mixed> */
    private function detail(string $id): array
    {
        return $this->ok('GET', "/crm/vendors/$id");
    }

    /** @return array<string, mixed> */
    private function optional(string $id): array
    {
        return array_intersect_key($this->detail($id), array_flip(self::OPTIONAL));
    }

    /** @return array<string, mixed> */
    private function found(string $q): array
    {
        return $this->ok('GET', '/crm/vendors?q=' . urlencode($q));
    }

    /** @return list<array<string, mixed>> the vendors of this test */
    private function rows(string $filter = ''): array
    {
        return $this->ok('GET', "/crm/vendors?q=$this->tag$filter")['items'];
    }

    private function purchase(string $vendorId, string $at): string
    {
        $id = Uuid::v7();
        $this->db->insert('purchases', [
            'id' => $id, 'purchaseNumber' => 'T-' . bin2hex(random_bytes(8)), 'vendorId' => $vendorId, 'vendorInvoiceNumber' => "INV-$at",
            'vendorInvoiceDate' => (new \DateTimeImmutable($at))->modify('-1 day')->format('Y-m-d'), 'status' => 'RECEIVED', 'subtotalPaise' => 50000,
            'taxPaise' => 9000, 'totalPaise' => 59000, 'createdById' => $this->manager['id'], 'receivedById' => $this->manager['id'],
            'receivedAt' => $at, 'createdAt' => $at,
        ]);

        return $id;
    }

    private static function gstin(): string
    {
        $letters = implode('', array_map(fn () => chr(random_int(65, 90)), range(1, 5)));
        $start = "24$letters" . random_int(1000, 9999) . 'F1Z';

        return $start . Gstin::checkDigit($start);
    }
}
