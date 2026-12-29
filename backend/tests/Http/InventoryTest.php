<?php

declare(strict_types=1);

namespace Tests\Http;

use App\Auth\StaffActor;
use App\Http\AppError;
use App\Support\Clock;
use App\Support\Uuid;
use PHPUnit\Framework\Attributes\DataProvider;

/** Stock per variant, its history and manual adjustments (backend.md §8.9). Each test searches for a tag of its own. */
final class InventoryTest extends CatalogueTestCase
{
    /** @var array{id: string, roleId: string, cookies: array<string, string>} */
    private array $clerk;
    private string $category;
    private string $product;

    protected function setUp(): void
    {
        parent::setUp();
        $this->clerk = $this->staff(['catalog.view', 'stock.adjust'], ['name' => 'Test Clerk']);
        $this->category = $this->ok('POST', '/crm/categories', ['name' => "Lights $this->tag", 'slug' => "lights-$this->tag", 'parentId' => null])['id'];
        $this->product = $this->product($this->category);
    }

    public function testStatusCountsAndTheStockFilterGoByTheSameRules(): void
    {
        $before = $this->ok('GET', '/crm/inventory')['counts'];
        $this->variant('IN', ['stockOnHand' => 4, 'lowStockLevel' => 3]);
        $this->variant('AT', ['stockOnHand' => 3, 'lowStockLevel' => 3]);
        $this->variant('OUT', ['stockOnHand' => 0, 'lowStockLevel' => 0]);
        $this->variant('OFF', ['stockOnHand' => 0, 'lowStockLevel' => 3, 'isActive' => false]);
        $archived = $this->product($this->category);
        $this->variant('ARCHIVED', ['productId' => $archived, 'stockOnHand' => 1, 'lowStockLevel' => 3]);
        $this->db->run('UPDATE products SET archivedAt = NOW(6) WHERE id = ?', [$archived]);

        $all = $this->inventory();
        self::assertSame(
            ['ARCHIVED' => 'DISCONTINUED', 'AT' => 'LOW', 'IN' => 'IN_STOCK', 'OFF' => 'DISCONTINUED', 'OUT' => 'OUT'],
            array_combine($this->names($all), array_column($all['items'], 'status')),
        );
        self::assertSame(['low' => $before['low'] + 1, 'out' => $before['out'] + 1], $all['counts']);
        self::assertSame(['AT', 'OUT'], $this->names($this->inventory('&stock=low')));
        self::assertSame(['OUT'], $this->names($this->inventory('&stock=out')));
        self::assertSame(['AT', 'IN', 'OUT'], $this->names($this->inventory('&active=true')));
        // the tile on the dashboard adds both and leads to ?stock=low
        ['low' => $low, 'out' => $out] = $all['counts'];
        self::assertSame($low + $out, $this->ok('GET', '/crm/inventory?stock=low')['total']);
        self::assertSame($out, $this->ok('GET', '/crm/inventory?stock=out')['total']);
    }

    public function testCategoryBrandSortingAndPages(): void
    {
        $child = $this->ok('POST', '/crm/categories', ['name' => "Street $this->tag", 'slug' => "street-$this->tag", 'parentId' => $this->category])['id'];
        $brand = $this->ok('POST', '/crm/brands', ['name' => "Maker $this->tag", 'slug' => "maker-$this->tag"])['id'];
        $this->variant('A', ['stockOnHand' => 5]);
        $this->variant('B', ['productId' => $this->product($child, $brand), 'stockOnHand' => 5]);
        $this->variant('C', ['stockOnHand' => 1]);

        self::assertSame(['A', 'B', 'C'], $this->names($this->ok('GET', "/crm/inventory?category=$this->category&sort=sku:asc")));
        self::assertSame(['B'], $this->names($this->ok('GET', "/crm/inventory?category=$child")));
        self::assertSame(['B'], $this->names($this->ok('GET', "/crm/inventory?brand=$brand")));
        self::assertSame(['C', 'A', 'B'], $this->names($this->inventory('', 'stockOnHand:asc')));
        self::assertSame(['B', 'A', 'C'], $this->names($this->inventory('', 'stockOnHand:desc')));
        $second = $this->inventory('&pageSize=2&page=2');
        self::assertSame([['C'], 2, 2, 3], [$this->names($second), $second['page'], $second['pageSize'], $second['total']]);
        $this->refused('VALIDATION_FAILED', 'GET', '/crm/inventory?stock=all');
    }

    public function testSearchFindsEveryTypedWordAndTakesSignsAsTheyAre(): void
    {
        $brand = $this->ok('POST', '/crm/brands', ['name' => "Maker$this->tag", 'slug' => "maker-$this->tag"])['id'];
        $product = $this->product($this->category, $brand, ['name' => "Tube $this->tag", 'modelNumber' => "MOD-$this->tag"]);
        $this->variant('S1', ['productId' => $product, 'label' => '100% copper']);
        $this->variant('S_2', ['productId' => $product, 'label' => '100 W']);
        $find = fn (string $q) => $this->names($this->ok('GET', '/crm/inventory?sort=sku:asc&q=' . rawurlencode($q)));

        self::assertSame(['S_2', 'S1'], $find("tube $this->tag"));
        self::assertSame(['S_2', 'S1'], $find("MOD-$this->tag"));
        self::assertSame(['S_2', 'S1'], $find("maker$this->tag"));
        self::assertSame(['S1'], $find("copper tube $this->tag"));
        self::assertSame([], $find("copper lamp $this->tag"));
        self::assertSame(['S1'], $find("$this->tag 100%"));
        self::assertSame(['S_2'], $find("$this->tag s_2"));
        self::assertSame([], $find("$this->tag S_1"));
    }

    public function testCostIsOnlyForThoseWhoMaySeeIt(): void
    {
        $id = $this->variant('A', ['costPricePaise' => 10_000]);
        $keys = ['id', 'sku', 'variantLabel', 'productId', 'productName', 'modelNumber', 'brandName', 'categoryName', 'unit', 'gstRateBp', 'stockOnHand', 'lowStockLevel', 'status'];
        $history = "/crm/inventory/$id/movements";
        self::assertSame($keys, array_keys($this->inventory()['items'][0]));
        self::assertSame($keys, array_keys($this->ok('GET', $history)['variant']));

        $accounts = $this->staff(['catalog.view', 'cost_price.view']);
        self::assertSame(10_000, $this->ok('GET', "/crm/inventory?q=$this->tag", staff: $accounts)['items'][0]['costPricePaise']);
        self::assertSame(10_000, $this->ok('GET', $history, staff: $accounts)['variant']['costPricePaise']);
    }

    public function testHistoryShowsOrdersAndPurchasesOnlyToThoseWhoMayOpenThem(): void
    {
        // the history of a discontinued variant stays
        $id = $this->variant('A', ['isActive' => false]);
        $order = Uuid::v7();
        $this->db->insert('orders', [
            'id' => $order, 'orderNumber' => "T-$this->tag", 'userId' => $this->buyer()['id'], 'buyerType' => 'CUSTOMER', 'status' => 'PLACED', 'paymentMethod' => 'COD',
            'subtotalPaise' => 100, 'cgstPaise' => 9, 'sgstPaise' => 9, 'totalPaise' => 118, 'taxType' => 'INTRA_STATE', 'placeOfSupplyStateCode' => '24',
            'shipName' => 'Test', 'shipMobile' => '+919000000000', 'shipLine1' => '1 Test Road', 'shipCity' => 'Surat', 'shipStateCode' => '24', 'shipPincode' => '394315',
        ]);
        $purchase = $this->purchase();
        $this->movement($id, '2026-12-01 10:00:00', ['type' => 'PURCHASE_RECEIVED', 'quantityChange' => 5, 'stockAfter' => 5, 'purchaseId' => $purchase, 'staffId' => $this->clerk['id']]);
        $this->movement($id, '2026-12-02 10:00:00', ['type' => 'ORDER_PLACED', 'quantityChange' => -1, 'stockAfter' => 4, 'orderId' => $order]);

        $history = $this->ok('GET', "/crm/inventory/$id/movements");
        self::assertSame('DISCONTINUED', $history['variant']['status']);
        [$placed, $received] = $history['items'];
        self::assertSame([null, null], [$placed['order'], $received['purchase']]);
        $all = $this->ok('GET', "/crm/inventory/$id/movements", staff: $this->staff(['catalog.view', 'orders.view', 'purchases.view']))['items'];
        self::assertSame(['id' => $order, 'orderNumber' => "T-$this->tag"], $all[0]['order']);
        self::assertSame([
            'id' => $received['id'], 'createdAt' => '2026-12-01T10:00:00.000Z', 'type' => 'PURCHASE_RECEIVED', 'quantityChange' => 5, 'stockAfter' => 5,
            'reason' => null, 'note' => null, 'staffName' => 'Test Clerk', 'order' => null, 'purchase' => ['id' => $purchase, 'purchaseNumber' => "P-$this->tag"],
        ], $all[1]);
        self::assertNull($all[0]['staffName']);
        $this->refused('NOT_FOUND', 'GET', '/crm/inventory/' . Uuid::v7() . '/movements');
    }

    public function testHistoryGoesByIndianDaysAndTypes(): void
    {
        $id = $this->variant('A');
        // midnight in India is 18:30 UTC of the day before
        $changes = ['2026-12-23 18:29:59.999999' => 1, '2026-12-23 18:30:00' => 2, '2026-12-24 18:29:59.999999' => 3, '2026-12-24 18:30:00' => 4];
        foreach ($changes as $at => $change) {
            $this->movement($id, $at, ['quantityChange' => $change, 'stockAfter' => $change] + ($change === 3 ? ['type' => 'RETURN'] : []));
        }
        $find = fn (string $query) => array_column($this->ok('GET', "/crm/inventory/$id/movements?$query")['items'], 'quantityChange');
        self::assertSame([3, 2], $find('from=2026-12-24&to=2026-12-24'));
        self::assertSame([4, 3, 2], $find('from=2026-12-24'));
        self::assertSame([1], $find('to=2026-12-23'));
        self::assertSame([3], $find('type=RETURN'));
        self::assertSame([], $find('from=2026-12-25&to=2026-12-24'));
        $this->refused('VALIDATION_FAILED', 'GET', "/crm/inventory/$id/movements?from=2026-02-30");
    }

    public function testHistoryPagesKeepTheirOrderWhenTimesAreEqual(): void
    {
        $id = $this->variant('A');
        $ids = [];
        for ($i = 1; $i <= 26; $i++) {
            $ids[] = $this->movement($id, '2026-12-01 10:00:00', ['quantityChange' => 1, 'stockAfter' => $i]);
        }
        $pages = [$this->ok('GET', "/crm/inventory/$id/movements"), $this->ok('GET', "/crm/inventory/$id/movements?page=2")];
        rsort($ids);
        self::assertSame($ids, array_column([...$pages[0]['items'], ...$pages[1]['items']], 'id'));
        self::assertSame([25, 1, 2, 25, 26], [count($pages[0]['items']), count($pages[1]['items']), $pages[1]['page'], $pages[1]['pageSize'], $pages[1]['total']]);
    }

    public function testAnAdjustmentIsInTheStockTheHistoryAndTheLog(): void
    {
        $id = $this->variant('A', ['stockOnHand' => 2, 'isActive' => false]); // what is left of a discontinued one can break too
        self::assertSame(['variantId' => $id, 'stockAfter' => 1], $this->adjust($id, -1, ['note' => " Dropped\r\nin the yard "]));
        self::assertSame(['variantId' => $id, 'stockAfter' => 4], $this->adjust($id, 3, ['reason' => 'COUNT_CORRECTION']));

        self::assertSame(['stockOnHand' => 4, 'version' => 1], $this->db->one('SELECT stockOnHand, version FROM product_variants WHERE id = ?', [$id]));
        $rows = $this->ok('GET', "/crm/inventory/$id/movements")['items'];
        self::assertSame(
            [[3, 4, 'COUNT_CORRECTION', null, 'Test Clerk'], [-1, 1, 'DAMAGED', "Dropped\nin the yard", 'Test Clerk']],
            array_map(fn (array $row) => [$row['quantityChange'], $row['stockAfter'], $row['reason'], $row['note'], $row['staffName']], $rows),
        );
        $log = $this->audit($id)[0];
        self::assertSame(['stock.adjusted', 'product_variant', $this->clerk['id']], [$log['action'], $log['entityType'], $log['staffId']]);
        self::assertSame(['stockOnHand' => 2], array_filter($log['before'], fn (mixed $value) => $value !== null));
        self::assertEquals(['stockOnHand' => 1, 'quantityChange' => -1, 'reason' => 'DAMAGED', 'note' => "Dropped\nin the yard"], $log['after']);
    }

    #[DataProvider('wrongAdjustments')]
    public function testRefusesWrongAdjustments(array $change, string $field, string $message): void
    {
        $id = $this->variant('A', ['stockOnHand' => 2]);
        $error = $this->refused('VALIDATION_FAILED', 'POST', '/crm/inventory/adjustments', $change + ['variantId' => $id, 'quantityChange' => -1, 'reason' => 'DAMAGED'], $this->clerk);
        self::assertSame([$field => $message], $error['fields']);
        $this->assertUntouched($id, 2);
    }

    /** @return array<string, array{array<string, mixed>, string, string}> */
    public static function wrongAdjustments(): array
    {
        return [
            'nothing' => [['quantityChange' => 0], 'quantityChange', 'Enter a number other than 0.'],
            'a part' => [['quantityChange' => 1.5], 'quantityChange', 'Enter a whole number.'],
            'too much' => [['quantityChange' => 1_000_001], 'quantityChange', 'Enter 1000000 or less.'],
            'unknown reason' => [['reason' => 'STOLEN'], 'reason', 'Choose one from the list.'],
            'other without a note' => [['reason' => 'OTHER', 'note' => '  '], 'note', 'Write what happened.'],
            'long note' => [['note' => str_repeat('a', 301)], 'note', 'Use at most 300 characters.'],
        ];
    }

    public function testStockNeverGoesBelowZero(): void
    {
        $id = $this->variant('A', ['stockOnHand' => 2]);
        $error = $this->refused('OUT_OF_STOCK', 'POST', '/crm/inventory/adjustments', ['variantId' => $id, 'quantityChange' => -3, 'reason' => 'DAMAGED'], $this->clerk);
        self::assertSame(['quantityChange' => 'Only 2 on hand.'], $error['fields']);
        self::assertSame([['variantId' => $id, 'available' => 2]], $error['items']);
        $this->assertUntouched($id, 2);
        self::assertSame(0, $this->adjust($id, -2)['stockAfter']);
        $this->refused('NOT_FOUND', 'POST', '/crm/inventory/adjustments', ['variantId' => Uuid::v7(), 'quantityChange' => 1, 'reason' => 'SAMPLE'], $this->clerk);
    }

    public function testARepeatedAdjustmentCountsOnce(): void
    {
        $id = $this->variant('A', ['stockOnHand' => 2]);
        $key = ['idempotency-key' => Uuid::v7()];
        $body = ['variantId' => $id, 'quantityChange' => -1, 'reason' => 'DAMAGED'];
        for ($i = 0; $i < 2; $i++) {
            self::assertSame(['variantId' => $id, 'stockAfter' => 1], $this->ok('POST', '/crm/inventory/adjustments', $body, $this->clerk, $key));
        }
        $this->refused('IDEMPOTENCY_KEY_REUSED', 'POST', '/crm/inventory/adjustments', ['quantityChange' => -2] + $body, $this->clerk, $key);
        self::assertSame(1, $this->db->value('SELECT stockOnHand FROM product_variants WHERE id = ?', [$id]));
        self::assertSame(1, $this->db->value('SELECT COUNT(*) FROM stock_movements WHERE variantId = ?', [$id]));
    }

    public function testReceivingAddsEveryLineOrNone(): void
    {
        $actor = new StaffActor($this->clerk['id'], Uuid::v7(), 'Test Clerk', 'Test', false, ['purchases.manage'], $this->clerk['roleId'], false);
        $purchase = $this->purchase();
        $ids = [$this->variant('A', ['stockOnHand' => 2, 'costPricePaise' => 1]), $this->variant('B')];
        $lines = array_map(fn (string $id) => ['variantId' => $id, 'quantity' => 5, 'costPricePaise' => 10_000], $ids);
        $receive = fn (array $lines) => $this->db->transaction(fn () => $this->app->stock()->receive($actor, $purchase, $lines));

        try {
            // an ID after all others, so the good line is written first
            $receive([['variantId' => 'ffffffff-ffff-7fff-8fff-ffffffffffff', 'quantity' => 1, 'costPricePaise' => 1], $lines[0]]);
            self::fail('An unknown variant was received.');
        } catch (AppError $error) {
            self::assertSame('NOT_FOUND', $error->errorCode);
        }
        $this->assertUntouched($ids[0], 2);
        self::assertSame(1, $this->db->value('SELECT costPricePaise FROM product_variants WHERE id = ?', [$ids[0]]));

        $receive(array_reverse($lines));
        foreach ([7, 5] as $i => $stock) {
            self::assertSame(
                ['stockOnHand' => $stock, 'costPricePaise' => 10_000, 'version' => 1],
                $this->db->one('SELECT stockOnHand, costPricePaise, version FROM product_variants WHERE id = ?', [$ids[$i]]),
            );
            self::assertSame(
                [['type' => 'PURCHASE_RECEIVED', 'quantityChange' => 5, 'stockAfter' => $stock, 'purchaseId' => $purchase, 'staffId' => $this->clerk['id']]],
                $this->db->all('SELECT type, quantityChange, stockAfter, purchaseId, staffId FROM stock_movements WHERE variantId = ?', [$ids[$i]]),
            );
        }
        $this->db->run('UPDATE product_variants SET stockOnHand = 1999999999 WHERE id = ?', [$ids[0]]);
        try {
            $receive($lines);
            self::fail('More was received than the stock can hold.');
        } catch (AppError $error) {
            self::assertSame('CONFLICT', $error->errorCode);
        }
        $this->expectException(\LogicException::class);
        $this->app->stock()->receive($actor, $purchase, $lines);
    }

    public function testOnlyTheStockServiceWritesStock(): void
    {
        $writers = [];
        foreach (new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator(dirname(__DIR__, 2) . '/src', \FilesystemIterator::SKIP_DOTS)) as $file) {
            $code = (string) file_get_contents($file->getPathname());
            if (str_contains($code, 'stockOnHand') && preg_match('/(UPDATE|INTO|insert\(|change\()\s*[\'"`]?product_variants\b/i', $code)) {
                $writers[] = $file->getFilename();
            }
        }
        self::assertSame(['StockService.php'], $writers);
    }

    /** @return string its ID; the SKU is the tag and this name */
    private function variant(string $name, array $fields = []): string
    {
        $id = Uuid::v7();
        $this->db->insert('product_variants', $fields + [
            'id' => $id, 'productId' => $this->product, 'sku' => strtoupper("$this->tag-$name"), 'label' => "Size $name", 'options' => '{}',
        ]);

        return $id;
    }

    /** @return array<string, mixed> the list of this test */
    private function inventory(string $filter = '', string $sort = 'sku:asc'): array
    {
        return $this->ok('GET', "/crm/inventory?q=$this->tag&sort=$sort$filter");
    }

    /** @return list<string> */
    private function names(array $inventory): array
    {
        return array_map(fn (array $item) => substr($item['sku'], strlen($this->tag) + 1), $inventory['items']);
    }

    private function adjust(string $id, int $change, array $more = []): array
    {
        return $this->ok('POST', '/crm/inventory/adjustments', $more + ['variantId' => $id, 'quantityChange' => $change, 'reason' => 'DAMAGED'], $this->clerk);
    }

    private function assertUntouched(string $id, int $stock): void
    {
        self::assertSame($stock, $this->db->value('SELECT stockOnHand FROM product_variants WHERE id = ?', [$id]));
        self::assertSame(0, $this->db->value('SELECT COUNT(*) FROM stock_movements WHERE variantId = ?', [$id]));
        self::assertSame([], $this->audit($id));
    }

    private function movement(string $variantId, string $at, array $fields): string
    {
        $id = Uuid::v7();
        $type = $fields['type'] ?? 'ADJUSTMENT';
        $this->db->insert('stock_movements', $fields + [
            'id' => $id, 'variantId' => $variantId, 'type' => $type, 'adjustmentReason' => $type === 'ADJUSTMENT' ? 'COUNT_CORRECTION' : null, 'createdAt' => $at,
        ]);

        return $id;
    }

    private function purchase(): string
    {
        [$vendor, $id] = [Uuid::v7(), Uuid::v7()];
        $this->db->insert('vendors', ['id' => $vendor, 'name' => "Vendor $this->tag"]);
        $this->db->insert('purchases', [
            'id' => $id, 'purchaseNumber' => "P-$this->tag", 'vendorId' => $vendor, 'vendorInvoiceNumber' => $this->tag,
            'vendorInvoiceDate' => Clock::now()->format('Y-m-d'), 'createdById' => $this->clerk['id'],
        ]);

        return $id;
    }
}
