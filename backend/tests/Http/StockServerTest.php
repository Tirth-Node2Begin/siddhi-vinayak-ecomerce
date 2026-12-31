<?php

declare(strict_types=1);

namespace Tests\Http;

use App\Support\Uuid;

/** Adjustments at the same moment, through a real Apache (port 8082, on the test database). Needs: node scripts/local.mjs start */
final class StockServerTest extends CatalogueTestCase
{
    private const ROUNDS = 8;

    /** @var list<array{id: string, roleId: string, cookies: array<string, string>}> */
    private array $clerks;
    private string $product;

    protected function setUp(): void
    {
        parent::setUp();
        $this->clerks = [$this->staff(['stock.adjust']), $this->staff(['stock.adjust'])];
        $category = $this->ok('POST', '/crm/categories', ['name' => "Lights $this->tag", 'slug' => "lights-$this->tag", 'parentId' => null])['id'];
        $this->product = $this->product($category);
    }

    public function testOfTwoWhoTakeTheLastOneOnlyOneGetsIt(): void
    {
        for ($round = 0; $round < self::ROUNDS; $round++) {
            $id = $this->variantWithOne($round);
            $answers = $this->adjustAtOnce($id, [Uuid::v7(), Uuid::v7()], $this->clerks);
            usort($answers, fn (array $a, array $b) => $a[0] <=> $b[0]);
            self::assertSame([200, 409], array_column($answers, 0), (string) json_encode($answers));
            self::assertSame(['variantId' => $id, 'stockAfter' => 0], $answers[0][1]);
            self::assertSame(['OUT_OF_STOCK', 'Only 0 on hand.'], [$answers[1][1]['error']['code'], $answers[1][1]['error']['fields']['quantityChange']]);
            $this->assertLedger($id, [1, -1]);
        }
    }

    public function testTheSameKeyTwiceAtOnceCountsOnce(): void
    {
        for ($round = 0; $round < self::ROUNDS; $round++) {
            $id = $this->variantWithOne($round);
            $key = Uuid::v7();
            $answers = $this->adjustAtOnce($id, [$key, $key], [$this->clerks[0], $this->clerks[0]]);
            self::assertSame([[200, ['variantId' => $id, 'stockAfter' => 0]], [200, ['variantId' => $id, 'stockAfter' => 0]]], $answers);
            $this->assertLedger($id, [1, -1]);
        }
    }

    /** One on hand, and the movement that brought it */
    private function variantWithOne(int $round): string
    {
        $id = Uuid::v7();
        $this->db->insert('product_variants', ['id' => $id, 'productId' => $this->product, 'sku' => strtoupper("$this->tag-$round"), 'label' => "Size $round", 'options' => '{}']);
        $this->ok('POST', '/crm/inventory/adjustments', ['variantId' => $id, 'quantityChange' => 1, 'reason' => 'COUNT_CORRECTION'], $this->clerks[0]);

        return $id;
    }

    /** @param list<int> $changes the first one first */
    private function assertLedger(string $id, array $changes): void
    {
        $rows = $this->db->all('SELECT quantityChange, stockAfter FROM stock_movements WHERE variantId = ? ORDER BY createdAt, id', [$id]);
        $stock = $this->db->value('SELECT stockOnHand FROM product_variants WHERE id = ?', [$id]);
        self::assertSame($changes, array_column($rows, 'quantityChange'));
        self::assertSame([$stock, $stock], [array_sum($changes), $rows[count($rows) - 1]['stockAfter']]);
        self::assertCount(count($changes), $this->audit($id));
    }

    /**
     * Each takes one away.
     *
     * @param list<string> $keys
     * @param list<array{cookies: array<string, string>}> $staff
     * @return list<array{int, array<string, mixed>}> status and answer
     */
    private function adjustAtOnce(string $id, array $keys, array $staff): array
    {
        $multi = curl_multi_init();
        $handles = [];
        foreach ($keys as $i => $key) {
            $handles[] = $curl = curl_init('http://127.0.0.1:8082/api/v1/crm/inventory/adjustments');
            curl_setopt_array($curl, [
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_TIMEOUT => 30,
                CURLOPT_POSTFIELDS => json_encode(['variantId' => $id, 'quantityChange' => -1, 'reason' => 'DAMAGED']),
                CURLOPT_COOKIE => "sv_staff={$staff[$i]['cookies']['sv_staff']}",
                CURLOPT_HTTPHEADER => ["Origin: {$this->config->get('APP_ORIGIN')}", 'Content-Type: application/json', "Idempotency-Key: $key"],
            ]);
            curl_multi_add_handle($multi, $curl);
        }
        do {
            curl_multi_exec($multi, $running);
            curl_multi_select($multi);
        } while ($running > 0);

        return array_map(
            fn (\CurlHandle $curl) => [curl_getinfo($curl, CURLINFO_RESPONSE_CODE), json_decode((string) curl_multi_getcontent($curl), true) ?? []],
            $handles,
        );
    }
}
