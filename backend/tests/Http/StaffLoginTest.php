<?php

declare(strict_types=1);

namespace Tests\Http;

use App\Auth\Passwords;
use App\Http\Response;
use App\Support\Clock;

final class StaffLoginTest extends ApiTestCase
{
    private const PASSWORD = 'synthetic test password ';

    public function testLoginGivesACookieThatOpensMeUntilLogout(): void
    {
        $staff = $this->account(['orders.view', 'catalog.view']);
        $response = $this->login($staff['id'], self::PASSWORD);
        self::assertSame(200, $response->status, $response->body);
        self::assertMatchesRegularExpression('/^sv_staff=[\w-]{43}; Path=\/; Max-Age=43200; HttpOnly; SameSite=Lax$/', $response->cookies[0]);
        $cookies = ['sv_staff' => explode(';', substr($response->cookies[0], 9))[0]];

        $me = $this->send('GET /crm/auth/me', cookies: $cookies);
        self::assertSame($response->body, $me->body);
        $data = json_decode($me->body, true);
        self::assertSame(['id', 'name', 'role', 'permissions', 'mustChangePassword'], array_keys($data));
        self::assertSame([$staff['id'], false], [$data['id'], $data['mustChangePassword']]);
        self::assertEqualsCanonicalizing(['orders.view', 'catalog.view'], $data['permissions']);
        self::assertSame(1, $this->audited('staff.login', $staff['id']));

        $response = $this->send('POST /crm/auth/logout', cookies: $cookies);
        self::assertSame(200, $response->status);
        self::assertStringStartsWith('sv_staff=; Path=/; Max-Age=0', $response->cookies[0]);
        self::assertSame('UNAUTHENTICATED', self::code($this->send('GET /crm/auth/me', cookies: $cookies)));
    }

    public function testSomebodyElseLoggingInEndsTheSessionOfThisBrowser(): void
    {
        $first = $this->account();
        self::assertSame(200, $this->login($this->account()['id'], self::PASSWORD, $first['cookies'])->status);
        self::assertSame('UNAUTHENTICATED', self::code($this->send('GET /crm/auth/me', cookies: $first['cookies'])));
        // a wrong password doesn't
        $second = $this->account();
        $this->login($first['id'], 'wrong', $second['cookies']);
        self::assertSame(200, $this->send('GET /crm/auth/me', cookies: $second['cookies'])->status);
    }

    public function testAWrongPasswordAndAnUnknownEmailLookTheSame(): void
    {
        $staff = $this->account();
        $wrong = $this->login($staff['id'], trim(self::PASSWORD));
        $unknown = $this->login('nobody', self::PASSWORD);
        self::assertSame([401, $wrong->body], [$wrong->status, $unknown->body]);
        self::assertSame([], $wrong->cookies);
        self::assertSame(1, $this->audited('staff.login_failed', $staff['id']));
    }

    public function testFiveWrongPasswordsLockTheAccountForAQuarterOfAnHour(): void
    {
        Clock::fix('2026-12-24 04:00:00');
        $staff = $this->account();
        for ($i = 0; $i < 5; $i++) {
            self::assertSame('UNAUTHENTICATED', self::code($this->login($staff['id'], 'wrong')));
        }
        $locked = $this->login($staff['id'], self::PASSWORD);
        self::assertSame(['ACCOUNT_LOCKED', '900'], [self::code($locked), $locked->headers['Retry-After']]);
        Clock::fix('2026-12-24 04:15:01');
        self::assertSame(200, $this->login($staff['id'], self::PASSWORD)->status);
    }

    public function testLoginsLeaveTheVersionOfTheEditFormAlone(): void
    {
        $staff = $this->account();
        $updatedAt = fn () => $this->db->value('SELECT updatedAt FROM staff WHERE id = ?', [$staff['id']]);
        $before = $updatedAt();
        $this->login($staff['id'], 'wrong');
        self::assertSame(200, $this->login($staff['id'], self::PASSWORD)->status);
        self::assertSame($before, $updatedAt());
        for ($i = 0; $i < 5; $i++) {
            $this->login($staff['id'], 'wrong');
        }
        self::assertSame('ACCOUNT_LOCKED', self::code($this->login($staff['id'], self::PASSWORD)));
        self::assertSame($before, $updatedAt());
    }

    public function testEachLockIsToldOnce(): void
    {
        $this->rolledBack(function (): void {
            // the seeded Owner too: only made-up addresses may be in this test
            $this->db->run("UPDATE staff SET status = 'DEACTIVATED'");
            $ownerRole = $this->db->value('SELECT id FROM roles WHERE isSystem = 1');
            $owners = [$this->staff(staff: ['roleId' => $ownerRole])['id'], $this->staff(staff: ['roleId' => $ownerRole])['id']];
            $this->staff(staff: ['roleId' => $ownerRole, 'status' => 'DEACTIVATED']);
            $this->alertEmails([]);
            Clock::fix('2026-11-24 04:00:00');
            $staff = $this->account();
            $this->lock($staff['id']);
            $this->login($staff['id'], 'wrong');
            $alert = ['channel' => 'EMAIL', 'userId' => null, 'payload' => ['staffName' => 'Test Staff', 'lockedUntil' => '2026-11-24T04:15:00.000Z']];
            self::assertEqualsCanonicalizing(array_map(fn (string $id) => ['to' => "$id@example.com"] + $alert, $owners), $this->alerts());

            // the next lock is another one, now with addresses in the settings
            Clock::fix('2026-11-24 04:15:01');
            $this->alertEmails(['alerts@example.com']);
            $this->lock($staff['id']);
            $alert['payload']['lockedUntil'] = '2026-11-24T04:30:01.000Z';
            self::assertEquals([['to' => 'alerts@example.com'] + $alert], array_slice($this->alerts(), 2));
        });
    }

    public function testADeactivatedAccountIsToldSoOnlyWithTheRightPassword(): void
    {
        $staff = $this->account([], ['status' => 'DEACTIVATED']);
        self::assertSame('UNAUTHENTICATED', self::code($this->login($staff['id'], 'wrong')));
        self::assertSame('ACCOUNT_DISABLED', self::code($this->login($staff['id'], self::PASSWORD)));
    }

    public function testWhoMustChangeThePasswordSeesOnlyTheirOwnAccount(): void
    {
        $staff = $this->account(['catalog.edit'], ['mustChangePassword' => true]);
        self::assertTrue(json_decode($this->send('GET /crm/auth/me', cookies: $staff['cookies'])->body, true)['mustChangePassword']);
        $upload = $this->send('POST /crm/uploads', cookies: $staff['cookies'], form: ['purpose' => 'PRODUCT_IMAGE']);
        self::assertSame('PASSWORD_CHANGE_REQUIRED', self::code($upload));
    }

    private function lock(string $id): void
    {
        for ($i = 0; $i < 5; $i++) {
            self::assertSame('UNAUTHENTICATED', self::code($this->login($id, 'wrong')));
        }
    }

    /** @param list<string> $emails */
    private function alertEmails(array $emails): void
    {
        $this->db->run("UPDATE settings SET value = JSON_SET(value, '$.staffAlertEmails', JSON_EXTRACT(?, '$')) WHERE `key` = 'notifications'", [json_encode($emails)]);
    }

    /** @return list<array<string, mixed>> those of this test, in the order they were queued */
    private function alerts(): array
    {
        return array_map(
            fn (array $row) => ['payload' => json_decode($row['payload'], true)] + $row,
            $this->db->all("SELECT `to`, channel, userId, payload FROM notifications WHERE template = 'account.locked' AND createdAt < '2026-11-25' AND `to` LIKE '%@example.com' ORDER BY createdAt"),
        );
    }

    /** For a test that changes what others need. Everything inside joins this transaction. */
    private function rolledBack(callable $test): void
    {
        $done = new \RuntimeException();
        try {
            $this->db->transaction(function () use ($test, $done): never {
                $test();
                throw $done;
            });
        } catch (\RuntimeException $error) {
            $error === $done || throw $error;
        }
    }

    /** @param list<string> $permissions */
    private function account(array $permissions = [], array $staff = []): array
    {
        return $this->staff($permissions, $staff + ['passwordHash' => Passwords::hash(self::PASSWORD)]);
    }

    private function login(string $id, string $password, array $cookies = []): Response
    {
        return $this->send('POST /crm/auth/login', cookies: $cookies, body: ['email' => "$id@example.com", 'password' => $password]);
    }

    private function audited(string $action, string $staffId): int
    {
        return (int) $this->db->value('SELECT COUNT(*) FROM audit_logs WHERE action = ? AND entityId = ?', [$action, $staffId]);
    }
}
