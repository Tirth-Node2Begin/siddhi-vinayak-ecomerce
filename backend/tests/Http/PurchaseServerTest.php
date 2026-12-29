<?php

declare(strict_types=1);

namespace Tests\Http;

use App\Support\Uuid;

/** Purchases through a real Apache (port 8082, on the test database). Needs: node scripts/local.mjs start */
final class PurchaseServerTest extends ApiTestCase
{
    private const SERVER = 'http://127.0.0.1:8082';
    private const ROUNDS = 8;

    /** @var list<array{id: string, roleId: string, cookies: array<string, string>}> */
    private array $clerks;
    private string $vendor;

    protected function setUp(): void
    {
        parent::setUp();
        foreach (['First Clerk', 'Second Clerk', 'Third Clerk', 'Fourth Clerk'] as $name) {
            $this->clerks[] = $this->staff(['purchases.view', 'purchases.manage'], ['name' => $name]);
        }
        $this->vendor = PurchaseTest::addVendor($this->db);
    }

    public function testOfTwoReceiptsAtTheSameMomentOneCounts(): void
    {
        for ($round = 0; $round < self::ROUNDS; $round++) {
            $variants = [PurchaseTest::addVariant($this->db), PurchaseTest::addVariant($this->db)];
            $id = $this->draft($variants);
            $calls = [[$id, 'receive', $this->clerks[0]], [$id, 'receive', $this->clerks[1]]];
            [$winner, $loser] = $this->oneWins($round % 2 === 0 ? $calls : array_reverse($calls));

            self::assertSame('RECEIVED', $winner['status']);
            self::assertSame('INVALID_STATUS_TRANSITION', $loser['error']['code']);
            $this->assertReceipts($id, $variants, 1);
        }
    }

    public function testReceiveAgainstCancel(): void
    {
        for ($round = 0; $round < self::ROUNDS; $round++) {
            $variants = [PurchaseTest::addVariant($this->db)];
            $id = $this->draft($variants);
            $calls = [[$id, 'receive', $this->clerks[0]], [$id, 'cancel', $this->clerks[1]]];
            [$winner, $loser] = $this->oneWins($round % 2 === 0 ? $calls : array_reverse($calls));

            self::assertSame(['INVALID_STATUS_TRANSITION', $winner['status']], [$loser['error']['code'], $loser['error']['currentStatus']]);
            self::assertSame($winner['status'], $this->db->value('SELECT status FROM purchases WHERE id = ?', [$id]));
            $received = $winner['status'] === 'RECEIVED' ? 1 : 0;
            $this->assertReceipts($id, $variants, $received);
            self::assertSame(1 - $received, $this->audits($id, 'purchase.cancelled'));
        }
    }

    public function testSeveralPurchasesOfTheSameVariantsAllArrive(): void
    {
        for ($round = 0; $round < self::ROUNDS; $round++) {
            $variants = array_map(fn () => PurchaseTest::addVariant($this->db), range(1, 5));
            $calls = [];
            foreach ($this->clerks as $i => $clerk) {
                $calls[] = [$this->draft($i % 2 === 0 ? $variants : array_reverse($variants)), 'receive', $clerk];
            }
            $answers = $this->atOnce($round % 2 === 0 ? $calls : array_reverse($calls));
            self::assertSame([200, 200, 200, 200], array_column($answers, 0), (string) json_encode($answers));
            foreach ($calls as [$id]) {
                $this->assertReceipts($id, $variants, 1, purchases: 4);
            }
        }
    }

    public function testDraftsAtTheSameMomentGetNumbersOfTheirOwnAndOneInvoiceNumberOnce(): void
    {
        $variants = [PurchaseTest::addVariant($this->db), PurchaseTest::addVariant($this->db)];
        $lines = fn (array $ids) => array_map(fn (string $id) => [$id, 1, 100], $ids);
        for ($round = 0; $round < self::ROUNDS; $round++) {
            $answers = $this->atOnce(array_map(fn (int $i) => [
                null, PurchaseTest::body($this->vendor, $lines($i % 2 ? $variants : array_reverse($variants))), $this->clerks[$i],
            ], range(0, 3)));
            self::assertSame([200, 200, 200, 200], array_column($answers, 0), (string) json_encode($answers));
            self::assertCount(4, array_unique(array_column(array_column($answers, 1), 'purchaseNumber')));

            $same = PurchaseTest::body($this->vendor, $lines($variants));
            [$winner, $loser] = $this->oneWins([[null, $same, $this->clerks[0]], [null, $same, $this->clerks[1]]]);
            self::assertSame(
                ['CONFLICT', "{$winner['purchaseNumber']} already has this invoice number."],
                [$loser['error']['code'], $loser['error']['fields']['vendorInvoiceNumber']],
            );
        }
    }

    /** @param list<string> $variantIds five of each at 100.00 */
    private function draft(array $variantIds): string
    {
        $body = PurchaseTest::body($this->vendor, array_map(fn (string $id) => [$id, 5, 10000], $variantIds));
        $answer = $this->send('POST /crm/purchases', headers: ['idempotency-key' => Uuid::v7()], cookies: $this->clerks[0]['cookies'], body: $body);
        self::assertSame(200, $answer->status, $answer->body);

        return json_decode($answer->body, true)['id'];
    }

    /** @param list<string> $variants */
    private function assertReceipts(string $id, array $variants, int $receipts, int $purchases = 1): void
    {
        self::assertSame($receipts, $this->audits($id, 'purchase.received'));
        foreach ($variants as $variant) {
            self::assertSame($receipts, $this->db->value('SELECT COUNT(*) FROM stock_movements WHERE purchaseId = ? AND variantId = ?', [$id, $variant]));
            $movements = $this->db->all('SELECT quantityChange, stockAfter FROM stock_movements WHERE variantId = ? ORDER BY createdAt, id', [$variant]);
            $balance = 0;
            foreach ($movements as $movement) {
                $balance += $movement['quantityChange'];
                self::assertSame($balance, $movement['stockAfter']);
            }
            self::assertSame(2 + 5 * $receipts * $purchases, $balance);
            self::assertSame(
                ['stockOnHand' => $balance, 'costPricePaise' => $receipts === 1 ? 10000 : null],
                $this->db->one('SELECT stockOnHand, costPricePaise FROM product_variants WHERE id = ?', [$variant]),
            );
        }
    }

    private function audits(string $id, string $action): int
    {
        return $this->db->value("SELECT COUNT(*) FROM audit_logs WHERE entityType = 'purchase' AND entityId = ? AND action = ?", [$id, $action]);
    }

    /**
     * @param list<array{?string, string|array<string, mixed>, array<string, mixed>}> $calls
     * @return array{array<string, mixed>, array<string, mixed>} the answer of the one with 200, and that of the one with 409
     */
    private function oneWins(array $calls): array
    {
        $answers = $this->atOnce($calls);
        usort($answers, fn (array $a, array $b) => $a[0] <=> $b[0]);
        self::assertSame([200, 409], array_column($answers, 0), (string) json_encode($answers));

        return array_column($answers, 1);
    }

    /**
     * Each with a key of its own.
     *
     * @param list<array{?string, string|array<string, mixed>, array<string, mixed>}> $calls purchase and step, or null and a new draft; who
     * @return list<array{int, array<string, mixed>}> status and answer
     */
    private function atOnce(array $calls): array
    {
        $multi = curl_multi_init();
        $handles = [];
        foreach ($calls as [$id, $what, $clerk]) {
            $handles[] = $curl = curl_init(self::SERVER . '/api/v1/crm/purchases' . ($id === null ? '' : "/$id/$what"));
            curl_setopt_array($curl, [
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_TIMEOUT => 30,
                CURLOPT_POSTFIELDS => json_encode($id === null ? $what : ['version' => 1]),
                CURLOPT_COOKIE => "sv_staff={$clerk['cookies']['sv_staff']}",
                CURLOPT_HTTPHEADER => ["Origin: {$this->config->get('APP_ORIGIN')}", 'Content-Type: application/json', 'Idempotency-Key: ' . Uuid::v7()],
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
