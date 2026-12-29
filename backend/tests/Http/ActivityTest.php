<?php

declare(strict_types=1);

namespace Tests\Http;

use App\Support\Clock;
use App\Support\Uuid;

/** The activity log in the CRM (backend.md §7.13 and §8.12). */
final class ActivityTest extends ApiTestCase
{
    /** One record that no other test writes about */
    private string $id;

    protected function setUp(): void
    {
        parent::setUp();
        $this->id = Uuid::v7();
    }

    public function testShowsWhoDidWhatNewestFirst(): void
    {
        $clerk = $this->staff([], ['name' => 'Test Clerk']);
        $this->log('product.published', 'product', ['isPublished' => false], ['isPublished' => true], $clerk);
        $this->log('product.archived', 'product', null, null, null, '+1 second');
        [$second, $first] = $this->entries(['activity.view']);

        self::assertSame(['product.archived', ['type' => 'SYSTEM', 'id' => null, 'name' => null], []], [$second['action'], $second['actor'], $second['changes']]);
        self::assertSame(['type' => 'STAFF', 'id' => $clerk['id'], 'name' => 'Test Clerk'], $first['actor']);
        self::assertSame([['field' => 'isPublished', 'before' => false, 'after' => true, 'hidden' => false]], $first['changes']);
        // it never existed, or is gone
        self::assertSame(['type' => 'product', 'id' => $this->id, 'label' => null, 'openId' => null], $first['record']);
    }

    public function testFiltersAndPagesStayInOrder(): void
    {
        $clerk = $this->staff();
        foreach (['2026-03-01 18:29:59.999000', '2026-03-01 18:30:00.000000', '2026-03-02 18:29:59.000000', '2026-03-02 18:30:00.000000'] as $i => $time) {
            $this->log($i === 1 ? 'brand.updated' : 'brand.created', 'brand', null, null, $i < 2 ? $clerk : null, $time);
        }
        $count = fn (string $more) => count($this->entries(['activity.view'], $more));
        self::assertSame(4, $count(''));
        self::assertSame(2, $count('&from=2026-03-02&to=2026-03-02')); // days in India
        self::assertSame(2, $count("&staffId=$clerk[id]"));
        self::assertSame(1, $count('&action=brand.updated'));
        self::assertSame(4, $count('&entityType=brand'));
        self::assertSame(0, $count('&entityType=product'));

        for ($i = 0; $i < 3; $i++) {
            $this->log('brand.created', 'brand', null, null, null, '2026-03-05 10:00:00.000000'); // the same moment
        }
        $all = array_column($this->entries(['activity.view']), 'id');
        $pages = array_merge(...array_map(fn (int $page) => array_column($this->entries(['activity.view'], "&pageSize=2&page=$page"), 'id'), [1, 2, 3, 4]));
        self::assertCount(7, $all);
        self::assertSame($all, $pages);

        foreach (['action=x', 'entityType=nonsense', 'staffId=1', 'from=2026-02-30'] as $wrong) {
            self::assertSame('VALIDATION_FAILED', $this->get(['activity.view'], $wrong)['error']['code'], $wrong);
        }
    }

    public function testBankDetailsAndTaxNumbersNeverLeaveTheLog(): void
    {
        $bank = ['name' => 'Test Bank', 'accountNumber' => '998877665544', 'ifsc' => 'TEST0123456', 'branch' => 'Test'];
        $this->log('settings.updated', 'settings', ['bank' => null, 'gstin' => null, 'pan' => 'ABCDE1234F', 'phone' => '1'], [
            'bank' => $bank, 'gstin' => '24ABCDE1234F1Z5', 'pan' => 'ABCDE1234G', 'phone' => '2', 'apiKey' => 'synthetic-key',
        ]);
        $everything = array_column(\App\Rbac\Permissions::ALL, 'key');
        $json = (string) json_encode($this->entries($everything));
        $leaks = array_filter(['998877665544', 'TEST0123456', 'Test Bank', 'ABCDE1234', 'synthetic-key', 'apiKey'], fn (string $secret) => str_contains($json, $secret));
        self::assertCount(0, $leaks);
        $changes = array_column($this->entries($everything)[0]['changes'], null, 'field');
        self::assertTrue($changes['bank.accountNumber']['hidden']);
        self::assertTrue($changes['gstin']['hidden']);
        self::assertSame(['1', '2'], [$changes['phone']['before'], $changes['phone']['after']]);

        // written by the service, the bank details aren't in the log at all
        $other = Uuid::v7();
        $this->db->transaction(fn () => $this->app->audit()->write(null, null, 'settings.updated', 'settings', $other, ['bank' => null], ['bank' => $bank]));
        $row = $this->db->one('SELECT `before`, `after` FROM audit_logs WHERE entityId = ?', [$other]);
        self::assertSame(['{"bank":null}', '{"bank":"hidden"}'], [$row['before'], $row['after']]);
        // changed again: still an entry that says so
        $this->id = Uuid::v7();
        $this->db->transaction(fn () => $this->app->audit()->write(null, null, 'settings.updated', 'settings', $this->id, ['bank' => $bank], ['bank' => ['branch' => 'Other'] + $bank]));
        self::assertSame([['field' => 'bank', 'before' => null, 'after' => null, 'hidden' => true]], $this->entries($everything)[0]['changes']);
    }

    public function testOtherRightsStillCount(): void
    {
        $this->log('variant.updated', 'product_variant', ['costPricePaise' => 100], ['costPricePaise' => 200]);
        self::assertSame(['before' => null, 'after' => null, 'hidden' => true], array_slice($this->entries(['activity.view', 'catalog.view'])[0]['changes'][0], 1));
        self::assertSame(200, $this->entries(['activity.view', 'cost_price.view'])[0]['changes'][0]['after']);

        // a vendor: its name and what changed are for people who may see vendors
        $this->id = Uuid::v7();
        $name = "Volt $this->id";
        $this->db->insert('vendors', ['id' => $this->id, 'name' => $name]);
        $this->log('vendor.updated', 'vendor', ['mobile' => null], ['mobile' => '+919998320254']);
        $entry = $this->entries(['activity.view'])[0];
        self::assertSame([null, null, true, null], [$entry['record']['label'], $entry['record']['openId'], $entry['changes'][0]['hidden'], $entry['changes'][0]['after']]);
        $entry = $this->entries(['activity.view', 'purchases.view'])[0];
        self::assertSame([$name, $this->id, '+919998320254'], [$entry['record']['label'], $entry['record']['openId'], $entry['changes'][0]['after']]);
        // nor can the name be guessed with the search
        self::assertCount(0, $this->get(['activity.view'], 'q=' . $this->id)['items']);
        self::assertCount(1, $this->get(['activity.view', 'purchases.view'], 'q=' . $this->id)['items']);
        self::assertCount(1, $this->get(['activity.view', 'purchases.view'], "q=$this->id+updated")['items']);
        self::assertCount(0, $this->get(['activity.view', 'purchases.view'], "q=$this->id+deleted")['items']);

        $this->id = $this->staff()['id'];
        $this->log('staff.created', 'staff', null, ['name' => 'New Person', 'email' => 'new@example.com', 'role' => 'Clerk']);
        $changes = fn (array $rights) => array_column($this->entries(['activity.view', ...$rights])[0]['changes'], 'after', 'field');
        self::assertSame(['name' => 'New Person', 'email' => null, 'role' => 'Clerk'], $changes([]));
        self::assertSame('new@example.com', $changes(['staff.manage'])['email']);
    }

    public function testValuesAreReadable(): void
    {
        $brand = Uuid::v7();
        $this->db->insert('brands', ['id' => $brand, 'name' => "Brand $brand", 'slug' => $brand]);
        $this->log('product.updated', 'product', ['brandId' => Uuid::v7(), 'specs' => []], [
            'brandId' => $brand, 'specs' => [['name' => 'Watt', 'value' => '9 W']], 'images' => [['uploadId' => Uuid::v7()], ['uploadId' => Uuid::v7()]],
        ]);
        $this->log('purchase.created', 'purchase', null, ['notes' => null, 'items' => [['variantId' => Uuid::v7(), 'quantity' => 5, 'costPricePaise' => 777123]]], null, '+1 second');
        [$purchase, $product] = $this->entries(['activity.view', 'purchases.view']);
        self::assertSame(
            [['Removed', "Brand $brand"], [[], ['Watt: 9 W']], [null, 2]],
            array_map(fn (array $change) => [$change['before'], $change['after']], $product['changes']),
        );
        self::assertSame([['field' => 'items', 'before' => null, 'after' => ['Removed × 5'], 'hidden' => false]], $purchase['changes']);
    }

    public function testARoleWithOnlyThisRightCanFilterByStaff(): void
    {
        $gone = $this->staff([], ['name' => 'Left Long Ago', 'status' => 'DEACTIVATED']);
        $staff = array_column($this->get(['activity.view'], 'pageSize=1')['staff'], null, 'id');
        self::assertSame(['id' => $gone['id'], 'name' => 'Left Long Ago'], $staff[$gone['id']]);
    }

    /** @param array<string, mixed>|null $by from staff() */
    private function log(string $action, string $type, ?array $before, ?array $after, ?array $by = null, string $time = 'now'): void
    {
        $this->db->insert('audit_logs', [
            'id' => Uuid::v7(), 'actorType' => $by === null ? 'SYSTEM' : 'STAFF', 'staffId' => $by['id'] ?? null,
            'action' => $action, 'entityType' => $type, 'entityId' => $this->id,
            'before' => $before === null ? null : json_encode($before), 'after' => $after === null ? null : json_encode($after),
            'createdAt' => str_starts_with($time, '2026') ? $time : Clock::now()->modify($time),
        ]);
    }

    /**
     * @param list<string> $permissions
     * @return list<array<string, mixed>>
     */
    private function entries(array $permissions, string $more = ''): array
    {
        return $this->get($permissions, "entityId=$this->id$more")['items'];
    }

    /**
     * @param list<string> $permissions
     * @return array<string, mixed>
     */
    private function get(array $permissions, string $query): array
    {
        return json_decode($this->send("GET /crm/activity?$query", cookies: $this->staff($permissions)['cookies'])->body, true);
    }
}
