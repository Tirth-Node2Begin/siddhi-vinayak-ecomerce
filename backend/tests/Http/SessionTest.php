<?php

declare(strict_types=1);

namespace Tests\Http;

use App\Support\Clock;

final class SessionTest extends ApiTestCase
{
    public function testStaffLoginEndsAfterTwoIdleHoursAndAfterTwelveInAll(): void
    {
        $start = new \DateTimeImmutable('2026-12-24 04:00:00 UTC');
        $at = fn (string $later) => Clock::fix($start->modify($later)->format('Y-m-d H:i:s'));
        $at('+0 minutes');
        $token = $this->staff(['orders.view'])['cookies']['sv_staff'];
        $find = fn (string $token) => $this->app->staffSessions()->find($token);

        $at('+119 minutes');
        self::assertSame(['orders.view'], $find($token)?->permissions);
        $at('+238 minutes'); // idle time counts from the last use
        self::assertNotNull($find($token));
        $at('+359 minutes');
        self::assertNull($find($token));

        // used all day long, it still ends
        $at('+0 minutes');
        $token = $this->staff()['cookies']['sv_staff'];
        for ($minutes = 60; $minutes < 720; $minutes += 60) {
            $at("+$minutes minutes");
            self::assertNotNull($find($token), "$minutes");
        }
        $at('+720 minutes');
        self::assertNull($find($token));
    }

    public function testChangesToStaffWorkAtOnce(): void
    {
        $staff = $this->staff(['orders.view']);
        $sessions = $this->app->staffSessions();
        $actor = $sessions->find($staff['cookies']['sv_staff']);
        self::assertTrue($actor->can('orders.view'));
        self::assertFalse($actor->can('orders.cancel'));

        $this->db->run('DELETE FROM role_permissions WHERE roleId = ?', [$staff['roleId']]);
        self::assertSame([], $sessions->find($staff['cookies']['sv_staff'])->permissions);

        $second = $sessions->start($staff['id'], new \App\Http\Context('req_test', $this->ip));
        $sessions->endAll($staff['id'], $actor->sessionId);
        self::assertNull($sessions->find($second));
        self::assertNotNull($sessions->find($staff['cookies']['sv_staff']));
        $sessions->end($actor->sessionId);
        self::assertNull($sessions->find($staff['cookies']['sv_staff']));
    }

    public function testStoreLoginMovesOnWithUseButEndsAfterNinetyDays(): void
    {
        $start = new \DateTimeImmutable('2026-12-24 04:00:00 UTC');
        $at = fn (int $days) => Clock::fix($start->modify("+$days days")->format('Y-m-d H:i:s'));
        $at(0);
        $token = $this->buyer()['cookies']['sv_session'];
        $find = fn (string $token) => $this->app->storeSessions()->find($token);
        foreach ([29, 58, 87, 89] as $day) {
            $at($day);
            self::assertNotNull($find($token), "day $day");
        }
        $at(90);
        self::assertNull($find($token));

        $at(0);
        $token = $this->buyer()['cookies']['sv_session'];
        $at(30);
        self::assertNull($find($token), 'not used for 30 days');
    }

    public function testAWaitingRetailerGetsHalfAnHourAndNoMore(): void
    {
        Clock::fix('2026-12-24 04:00:00');
        $token = $this->buyer('PENDING', full: false)['cookies']['sv_session'];
        Clock::fix('2026-12-24 04:29:00');
        self::assertFalse($this->app->storeSessions()->find($token)->isFull);
        Clock::fix('2026-12-24 04:30:00');
        self::assertNull($this->app->storeSessions()->find($token));
    }

    public function testABuyerWhoIsDisabledOrLoggedOutIsOutAtOnce(): void
    {
        $sessions = $this->app->storeSessions();
        $buyer = $this->buyer();
        $first = $buyer['cookies']['sv_session'];
        $second = $sessions->start($buyer['id'], true, new \App\Http\Context('req_test', $this->ip));
        $sessions->endAll($buyer['id'], $sessions->find($second)->id);
        self::assertNull($sessions->find($first));
        self::assertNotNull($sessions->find($second));

        $this->db->run("UPDATE users SET status = 'DISABLED' WHERE id = ?", [$buyer['id']]);
        self::assertNull($sessions->find($second));
        $this->db->run("UPDATE users SET status = 'ACTIVE' WHERE id = ?", [$buyer['id']]);
        $sessions->end($sessions->find($second)->id);
        self::assertNull($sessions->find($second));
    }

    public function testProductionNeedsHttps(): void
    {
        $this->expectException(\RuntimeException::class);
        $this->expectExceptionMessage('APP_ORIGIN');
        new \App\Config(['APP_ENV' => 'production', 'APP_ORIGIN' => 'http://store.example'] + $this->settings());
    }

    public function testPasswordsCannotBeTruncated(): void
    {
        $limit = str_repeat('x', 72);
        $hash = \App\Auth\Passwords::hash($limit);
        self::assertTrue(\App\Auth\Passwords::verify($limit, $hash));
        self::assertFalse(\App\Auth\Passwords::verify($limit . 'y', $hash));
        self::assertFalse(\App\Auth\Passwords::verify("foo\0bar", $hash));
        $this->expectException(\InvalidArgumentException::class);
        \App\Auth\Passwords::hash($limit . 'y');
    }

    public function testLoginCookies(): void
    {
        $cookie = function (string $env): string {
            return (new \App\Auth\Cookies(new \App\Config(['APP_ENV' => $env, 'APP_ORIGIN' => 'https://store.example'] + $this->settings())))->set('sv_staff', 'abc', 60);
        };
        self::assertSame('sv_staff=abc; Path=/; Max-Age=60; HttpOnly; SameSite=Lax', $cookie('local'));
        foreach (['staging', 'production'] as $env) {
            self::assertSame('__Host-sv_staff=abc; Path=/; Max-Age=60; HttpOnly; SameSite=Lax; Secure', $cookie($env));
        }
    }

    public function testOnlyTheHashOfATokenIsStored(): void
    {
        $token = $this->staff()['cookies']['sv_staff'];
        self::assertSame(43, strlen($token));
        self::assertNull($this->db->value('SELECT id FROM staff_sessions WHERE tokenHash = ?', [$token]));
        self::assertNotNull($this->db->value('SELECT id FROM staff_sessions WHERE tokenHash = ?', [hash('sha256', $token)]));
    }
}
