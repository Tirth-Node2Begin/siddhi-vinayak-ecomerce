<?php

declare(strict_types=1);

namespace Tests\Http;

use App\Auth\Passwords;

/** What only shows when requests overlap, through a real Apache (port 8082, on the test database). Needs: node scripts/local.mjs start */
final class StaffServerTest extends ApiTestCase
{
    private const SERVER = 'http://127.0.0.1:8082';
    private const PASSWORD = 'synthetic test password';

    public function testTwoOwnersWhoDeactivateEachOtherLeaveOne(): void
    {
        for ($round = 0; $round < 8; $round++) {
            $owners = [$this->owner(), $this->owner()];
            $statuses = $this->atOnce([
                $this->request("/crm/staff/{$owners[1]['id']}/deactivate", $owners[0]),
                $this->request("/crm/staff/{$owners[0]['id']}/deactivate", $owners[1]),
            ]);
            sort($statuses);
            self::assertSame([200, 401], $statuses);
            self::assertSame(1, $this->db->value("SELECT COUNT(*) FROM staff WHERE id IN (?, ?) AND status = 'ACTIVE'", array_column($owners, 'id')));
            $this->db->run("UPDATE staff SET status = 'DEACTIVATED' WHERE id IN (?, ?)", array_column($owners, 'id'));
        }
    }

    public function testWrongPasswordsAtTheSameMomentLockOnce(): void
    {
        $name = 'Locked ' . bin2hex(random_bytes(6));
        $staff = $this->staff(staff: ['name' => $name, 'failedLoginCount' => 1, 'passwordHash' => Passwords::hash(self::PASSWORD)]);
        $this->atOnce(array_map(fn () => $this->logIn($staff['id'], 'wrong'), range(1, 9)));
        self::assertNotNull($this->db->value('SELECT lockedUntil FROM staff WHERE id = ?', [$staff['id']]));
        $perAddress = $this->db->all("SELECT COUNT(*) AS n FROM notifications WHERE template = 'account.locked' AND payload LIKE ? GROUP BY `to`", ["%$name%"]);
        self::assertSame([1], array_values(array_unique(array_column($perAddress, 'n'))));
    }

    public function testALoginDuringAResetIsNotLeftOpen(): void
    {
        $owner = $this->owner();
        $hash = Passwords::hash(self::PASSWORD);
        for ($round = 0; $round < 8; $round++) {
            $staff = $this->staff(staff: ['passwordHash' => $hash]);
            $statuses = $this->atOnce([
                $this->request("/crm/staff/{$staff['id']}/reset-password", $owner),
                $this->logIn($staff['id'], self::PASSWORD),
            ]);
            self::assertSame(200, $statuses[0]);
            self::assertSame(0, $this->db->value('SELECT COUNT(*) FROM staff_sessions WHERE staffId = ? AND revokedAt IS NULL', [$staff['id']]));
        }
        $this->db->run("UPDATE staff SET status = 'DEACTIVATED' WHERE id = ?", [$owner['id']]);
    }

    private function owner(): array
    {
        return $this->staff(staff: ['roleId' => $this->db->value('SELECT id FROM roles WHERE isSystem = 1')]);
    }

    private function logIn(string $id, #[\SensitiveParameter] string $password): \CurlHandle
    {
        return $this->request('/crm/auth/login', null, ['email' => "$id@example.com", 'password' => $password]);
    }

    private function request(string $path, ?array $staff, #[\SensitiveParameter] array $body = []): \CurlHandle
    {
        $curl = curl_init(self::SERVER . "/api/v1$path");
        curl_setopt_array($curl, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => 30,
            CURLOPT_POSTFIELDS => json_encode((object) $body),
            CURLOPT_HTTPHEADER => ["Origin: {$this->config->get('APP_ORIGIN')}", 'Content-Type: application/json'],
        ] + ($staff === null ? [] : [CURLOPT_COOKIE => "sv_staff={$staff['cookies']['sv_staff']}"]));

        return $curl;
    }

    /**
     * @param list<\CurlHandle> $handles
     * @return list<int> only the statuses: an answer may hold a temporary password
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

        return array_map(fn (\CurlHandle $curl) => curl_getinfo($curl, CURLINFO_RESPONSE_CODE), $handles);
    }
}
