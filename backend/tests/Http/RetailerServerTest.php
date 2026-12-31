<?php

declare(strict_types=1);

namespace Tests\Http;

use App\Rbac\Permissions;
use App\Support\Clock;
use Tests\TestDatabase;

/** Decisions and documents through a real Apache (port 8082, on the test database). Needs: node scripts/local.mjs start */
final class RetailerServerTest extends ApiTestCase
{
    private const SERVER = 'http://127.0.0.1:8082';
    private const ROUNDS = 8;

    public function testOfTwoReviewersAtTheSameMomentOneDecides(): void
    {
        $staff = [$this->staff(['retailers.approve'], ['name' => 'First Reviewer']), $this->staff(['retailers.approve'], ['name' => 'Second Reviewer'])];
        for ($round = 0; $round < self::ROUNDS; $round++) {
            $retailer = RetailerTest::addRetailer($this->db);
            $seen = ['from' => 'PENDING', 'updatedAt' => Clock::toApi($this->db->value('SELECT updatedAt FROM retailer_profiles WHERE id = ?', [$retailer['id']]))];
            $calls = [
                ['approve', $seen, $staff[0]],
                ['reject', $seen + ['reason' => 'Not clear'], $staff[1]],
            ];
            $answers = $this->atOnce(array_map(fn (array $call) => $this->request(
                "/crm/retailers/{$retailer['id']}/$call[0]",
                $call[2],
                [CURLOPT_POSTFIELDS => json_encode($call[1])],
            ), $round % 2 === 0 ? $calls : array_reverse($calls)));

            usort($answers, fn (array $a, array $b) => $a[0] <=> $b[0]);
            self::assertSame([200, 409], array_column($answers, 0), (string) json_encode($answers));
            $status = json_decode($answers[0][1], true)['status'];
            $error = json_decode($answers[1][1], true)['error'];
            self::assertSame(
                ['INVALID_STATUS_TRANSITION', $status, $status === 'APPROVED' ? 'First Reviewer' : 'Second Reviewer'],
                [$error['code'], $error['currentStatus'], $error['updatedBy']],
            );

            self::assertSame($status, $this->db->value('SELECT status FROM retailer_profiles WHERE id = ?', [$retailer['id']]));
            self::assertSame([$status], array_column($this->db->all('SELECT toStatus FROM retailer_review_events WHERE retailerProfileId = ? AND staffId IS NOT NULL', [$retailer['id']]), 'toStatus'));
            $action = 'retailer.' . strtolower($status);
            self::assertSame([$action], array_column($this->db->all('SELECT action FROM audit_logs WHERE entityId = ?', [$retailer['id']]), 'action'));
            $messages = $this->db->all('SELECT channel, template FROM notifications WHERE userId = ? ORDER BY channel', [$retailer['userId']]);
            self::assertSame([['channel' => 'EMAIL', 'template' => $action], ['channel' => 'SMS', 'template' => $action]], $messages);
        }
    }

    public function testDirectAddresses(): void
    {
        $retailer = RetailerTest::addRetailer($this->db);
        $upload = $retailer['documents']['GST_CERTIFICATE'];
        $file = RetailerTest::saveFile(TestDatabase::config()->get('STORAGE_DIR'), $upload);
        try {
            foreach (Permissions::defaultRoles() as $role => $permissions) {
                $staff = $this->staff($permissions);
                $expected = $role === 'Store / Inventory' ? 403 : 200;
                foreach (["/crm/customers/{$retailer['userId']}", "/crm/retailers/{$retailer['id']}", '/crm/retailers', "/crm/files/$upload"] as $path) {
                    [$status, $body, $headers] = $this->atOnce([$this->request($path, $staff)])[0];
                    self::assertSame($expected, $status, "$role: $path");
                    self::assertStringContainsStringIgnoringCase('Cache-Control: private, no-store', $headers);
                    if (!str_contains($path, $retailer['id'])) {
                        self::assertStringNotContainsString($retailer['pan'], $body, $path);
                    }
                }
                [$status, $body] = $this->atOnce([$this->request("/crm/retailers/{$retailer['id']}/suspend", $staff, [CURLOPT_POSTFIELDS => '{"from":"APPROVED","updatedAt":"x","reason":"x"}'])])[0];
                self::assertSame(in_array($role, ['Owner', 'Manager'], true) ? 409 : 403, $status, "$role: $body");
            }
            $owner = $this->staff(array_column(Permissions::ALL, 'key'));
            [$status, $body, $headers] = $this->atOnce([$this->request("/crm/files/$upload?download=1", $owner)])[0];
            self::assertSame([200, file_get_contents($file)], [$status, $body]);
            self::assertStringContainsStringIgnoringCase('Content-Disposition: attachment;', $headers);
            foreach (["/crm/files/$upload", "/crm/retailers/{$retailer['id']}", '/crm/customers'] as $path) {
                self::assertSame(401, $this->atOnce([$this->request($path, null)])[0][0], $path);
            }
            $this->db->run('UPDATE retailer_documents SET supersededAt = NOW(6) WHERE uploadId = ?', [$upload]);
            self::assertSame(404, $this->atOnce([$this->request("/crm/files/$upload", $owner)])[0][0]);
        } finally {
            unlink($file);
            @rmdir(dirname($file));
        }
    }

    private function request(string $path, ?array $staff, array $options = []): \CurlHandle
    {
        $curl = curl_init(self::SERVER . "/api/v1$path");
        curl_setopt_array($curl, $options + [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HEADER => true,
            CURLOPT_TIMEOUT => 30,
            CURLOPT_HTTPHEADER => ["Origin: {$this->config->get('APP_ORIGIN')}", 'Content-Type: application/json'],
        ] + ($staff === null ? [] : [CURLOPT_COOKIE => "sv_staff={$staff['cookies']['sv_staff']}"]));

        return $curl;
    }

    /**
     * @param list<\CurlHandle> $handles
     * @return list<array{int, string, string}> status, body, headers
     */
    private function atOnce(array $handles): array
    {
        $multi = curl_multi_init();
        foreach ($handles as $curl) {
            curl_multi_add_handle($multi, $curl);
        }
        do {
            curl_multi_exec($multi, $running);
            curl_multi_select($multi);
        } while ($running > 0);

        return array_map(function (\CurlHandle $curl): array {
            $answer = (string) curl_multi_getcontent($curl);
            $size = curl_getinfo($curl, CURLINFO_HEADER_SIZE);

            return [curl_getinfo($curl, CURLINFO_RESPONSE_CODE), substr($answer, $size), substr($answer, 0, $size)];
        }, $handles);
    }
}
