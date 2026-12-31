<?php

declare(strict_types=1);

namespace Tests\Http;

use App\Http\AppError;
use App\Http\Request;
use App\Support\Uuid;
use App\Validators\Input;
use App\Validators\Validator;

final class RouterTest extends ApiTestCase
{
    public function testAccessLevels(): void
    {
        $levels = [
            'public' => 'public', 'viewer' => 'viewer', 'application' => 'application', 'buyer' => 'buyer', 'retailer' => 'retailer',
            'staff-session' => 'staff-session', 'staff' => 'staff', 'orders.view' => ['staff' => 'orders.view'],
        ];
        $routes = [];
        foreach ($levels as $name => $access) {
            $routes["GET /$name"] = ['access' => $access, 'handler' => fn () => ['ok' => true]];
        }
        $login = 'UNAUTHENTICATED';
        $no = 'FORBIDDEN';
        $visitors = [
            // who => [cookies, public, viewer, application, buyer, retailer, staff-session, staff, orders.view]
            'visitor' => [[], '200', '200', $login, $login, $login, $login, $login, $login],
            'made-up login' => [['sv_staff' => 'x', 'sv_session' => 'x'], '200', '200', $login, $login, $login, $login, $login, $login],
            'customer' => [$this->buyer()['cookies'], '200', '200', $no, '200', $no, $login, $login, $login],
            'approved retailer' => [$this->buyer('APPROVED')['cookies'], '200', '200', $no, '200', '200', $login, $login, $login],
            'waiting retailer' => [$this->buyer('PENDING', full: false)['cookies'], '200', '200', '200', $no, $no, $login, $login, $login],
            'rejected retailer' => [$this->buyer('REJECTED', full: false)['cookies'], '200', '200', '200', $no, $no, $login, $login, $login],
            // these two can't normally have a full login; if one is left over, it is worth nothing
            'waiting retailer, full login' => [$this->buyer('PENDING')['cookies'], '200', '200', $login, $login, $login, $login, $login, $login],
            'suspended retailer' => [$this->buyer('SUSPENDED')['cookies'], '200', '200', $login, $login, $login, $login, $login, $login],
            'SUSPENDED application session' => [$this->buyer('SUSPENDED', full: false)['cookies'], '200', '200', $login, $login, $login, $login, $login, $login],
            'APPROVED application session' => [$this->buyer('APPROVED', full: false)['cookies'], '200', '200', $login, $login, $login, $login, $login, $login],
            'customer application session' => [$this->buyer(full: false)['cookies'], '200', '200', $login, $login, $login, $login, $login, $login],
            'staff with the permission' => [$this->staff(['orders.view'])['cookies'], '200', '200', $login, $login, $login, '200', '200', '200'],
            'staff without it' => [$this->staff(['catalog.view'])['cookies'], '200', '200', $login, $login, $login, '200', '200', $no],
            'staff with a temporary password' => [
                $this->staff(['orders.view'], ['mustChangePassword' => true])['cookies'],
                '200', '200', $login, $login, $login, '200', 'PASSWORD_CHANGE_REQUIRED', 'PASSWORD_CHANGE_REQUIRED',
            ],
            'staff who left' => [
                $this->staff(['orders.view'], ['status' => 'DEACTIVATED'])['cookies'],
                '200', '200', $login, $login, $login, $login, $login, $login,
            ],
        ];
        foreach ($visitors as $who => $expected) {
            $cookies = array_shift($expected);
            $got = array_map(fn (string $name) => self::code($this->send("GET /$name", $routes, cookies: $cookies)), array_keys($levels));
            self::assertSame($expected, $got, $who);
        }
    }

    public function testOnlyOurOwnPagesMayChangeSomething(): void
    {
        $routes = [
            'GET /x' => ['access' => 'public', 'handler' => fn () => []],
            'DELETE /x' => ['access' => 'public', 'handler' => fn () => []],
            'POST /hook' => ['access' => 'signature', 'handler' => fn () => []],
        ];
        $foreign = ['origin' => 'https://evil.example'];
        self::assertSame('200', self::code($this->send('GET /x', $routes, $foreign)));
        self::assertSame('FORBIDDEN', self::code($this->send('DELETE /x', $routes, $foreign)));
        self::assertSame('FORBIDDEN', self::code($this->send('DELETE /x', $routes, ['origin' => 'null'])));
        self::assertSame('FORBIDDEN', self::code($this->send('DELETE /x', $routes, $foreign + ['host' => 'localhost:3000'])));
        self::assertSame('200', self::code($this->send('DELETE /x', $routes)));
        self::assertSame('200', self::code($this->send('DELETE /x', $routes, $foreign + ['sec-fetch-site' => 'same-origin'])));
        // a phone on the same Wi-Fi, only in development
        $phone = ['origin' => 'http://192.168.1.5:3000', 'x-forwarded-host' => '192.168.1.5:3000'];
        self::assertSame('200', self::code($this->send('DELETE /x', $routes, $phone)));
        foreach (['staging', 'production'] as $env) {
            $live = new \App\App(new \App\Config(['APP_ENV' => $env, 'APP_ORIGIN' => 'https://store.example'] + $this->settings()), $this->db);
            foreach ([[$phone, 'FORBIDDEN'], [['origin' => 'https://store.example'], '200']] as [$headers, $expected]) {
                $request = new Request('DELETE', '/x', new \App\Http\Context('req_test', $this->ip), $headers, [], '', '', [], null);
                self::assertSame($expected, self::code((new \App\Http\Router($live, $routes))->handle($request)), $env);
            }
        }
        // Razorpay has no page; its signature is checked instead
        self::assertSame('200', self::code($this->send('POST /hook', $routes, $foreign)));
    }

    public function testAddressesAndTheirParts(): void
    {
        $id = Uuid::v7();
        $routes = ['GET /orders/{id}/items/{n}' => ['access' => 'public', 'params' => ['id' => 'uuid'], 'handler' => fn (Request $r) => $r->params]];
        self::assertSame(['id' => $id, 'n' => '7'], json_decode($this->send("GET /orders/$id/items/7", $routes)->body, true));
        foreach (["GET /orders/7/items/7", "GET /orders/$id", "GET /orders/$id/items/7/8", "POST /orders/$id/items/7", 'GET /'] as $wrong) {
            self::assertSame('NOT_FOUND', self::code($this->send($wrong, $routes)), $wrong);
        }
    }

    public function testOnlyCheckedValuesReachTheHandler(): void
    {
        $rules = new class implements Validator {
            public static function read(Input $in): array
            {
                return ['name' => $in->text('name', 5), 'tag' => $in->text('opt.Wattage', 9, required: false)];
            }
        };
        $routes = ['PATCH /x' => ['access' => 'public', 'body' => $rules::class, 'query' => $rules::class, 'handler' => fn (Request $r) => [$r->body, $r->query]]];

        $ok = $this->send('PATCH /x?name=a%20b&opt.Wattage=9W', $routes, body: ['name' => ' Lamp ', 'isAdmin' => true]);
        self::assertSame([['name' => 'Lamp', 'tag' => null], ['name' => 'a b', 'tag' => '9W']], json_decode($ok->body, true));

        $wrong = $this->send('PATCH /x?name=a', $routes, body: ['name' => 'too long']);
        self::assertSame(422, $wrong->status);
        self::assertSame([
            'code' => 'VALIDATION_FAILED',
            'message' => 'Please fix the highlighted fields.',
            'fields' => ['name' => 'Use at most 5 characters.'],
            'requestId' => 'req_test',
        ], json_decode($wrong->body, true)['error']);

        self::assertSame(422, $this->send('PATCH /x?name=a', $routes, body: '{broken')->status);
        self::assertSame(200, $this->send('PATCH /x?name=a', $routes, headers: ['content-type' => 'Application/JSON'], body: ['name' => 'a'])->status);
        // sending nothing is like sending {}
        $nothing = $this->send('PATCH /x?name=a', $routes, headers: ['content-type' => ''], body: '');
        self::assertSame(['name' => 'Fill in this field.'], json_decode($nothing->body, true)['error']['fields']);
        self::assertSame(200, $this->send('DELETE /x', ['DELETE /x' => ['access' => 'public', 'handler' => fn (Request $r) => $r->jsonValues()]], body: '')->status);
        self::assertSame(422, $this->send('PATCH /x?name=a', $routes, headers: ['content-type' => 'text/plain'])->status);
        self::assertSame(413, $this->send('PATCH /x?name=a', $routes, body: '"' . str_repeat('x', 1024 * 1024) . '"')->status);
    }

    public function testUnexpectedErrorsAreLoggedAndNotShown(): void
    {
        $response = $this->send('GET /x', ['GET /x' => ['access' => 'public', 'handler' => fn () => throw new \RuntimeException('secret detail')]]);
        self::assertSame(500, $response->status);
        self::assertStringNotContainsString('secret', $response->body);
        $log = (string) file_get_contents(glob("$this->folder/storage/logs/*.log")[0]);
        self::assertStringNotContainsString('secret detail', $log);
        self::assertStringContainsString('RuntimeException', $log);
        self::assertStringContainsString('req_test', $log);
    }

    public function testSomethingThatExistsAlreadyIsAConflictAndItsValueStaysOutOfTheLog(): void
    {
        $email = $this->db->value('SELECT email FROM users WHERE id = ?', [$this->buyer()['id']]);
        $add = fn () => $this->db->insert('users', [
            'id' => Uuid::v7(), 'type' => 'CUSTOMER', 'name' => 'Second', 'email' => $email, 'passwordHash' => 'x',
        ]);
        $response = $this->send('POST /x', ['POST /x' => ['access' => 'public', 'handler' => $add]]);
        self::assertSame([409, 'CONFLICT'], [$response->status, self::code($response)], $response->body);
        self::assertStringNotContainsString($email, $response->body);

        try {
            $add();
            self::fail('The email should be refused.');
        } catch (\PDOException $error) {
            $this->app->log->error($error, 'test');
        }
        $log = (string) file_get_contents(glob("$this->folder/storage/logs/*.log")[0]);
        self::assertStringNotContainsString($email, $log);
        self::assertStringContainsString('MySQL error 1062', $log);
    }

    public function testHealthSaysWhenTheDatabaseIsDown(): void
    {
        $down = new \App\Config(['DB_PORT' => 1] + $this->settings());
        $this->app = new \App\App($down);
        self::assertSame(503, $this->send('GET /health')->status);
    }

    public function testCallsAreLimitedPerLoginAndMadeUpLoginsDoNotHelp(): void
    {
        $routes = ['GET /x' => ['access' => 'viewer', 'handler' => fn () => []]];
        self::assertSame(200, $this->send('GET /x', $routes)->status);
        $this->db->run('UPDATE rate_limits SET points = 300 WHERE `key` = ?', ["ip:$this->ip"]);

        $refused = $this->send('GET /x', $routes, cookies: ['sv_session' => 'made-up']);
        self::assertSame(429, $refused->status);
        self::assertGreaterThan(0, (int) $refused->headers['Retry-After']);
        self::assertSame(200, $this->send('GET /x', $routes, cookies: $this->buyer()['cookies'])->status);

        // a minute later the count starts again
        \App\Support\Clock::fix('+61 seconds');
        self::assertSame(200, $this->send('GET /x', $routes)->status);
        self::assertSame(1, $this->db->value('SELECT points FROM rate_limits WHERE `key` = ?', ["ip:$this->ip"]));
    }

    public function testTheSameActionRunsOnce(): void
    {
        $runs = 0;
        $routes = ['POST /pay/{id}' => [
            'access' => ['staff' => 'payments.record'],
            'idempotent' => true,
            'handler' => function (Request $r) use (&$runs) {
                $runs++;
                if ($r->jsonValues() === ['amount' => 0]) {
                    throw new AppError('CONFLICT', 'No.');
                }

                return ['run' => $runs, 'empty' => new \stdClass(), 'list' => []];
            },
        ]];
        $anna = $this->staff(['payments.record'])['cookies'];
        $ben = $this->staff(['payments.record'])['cookies'];
        $key = ['idempotency-key' => Uuid::v7()];
        $pay = fn (array $headers, array $body, array $cookies, string $id = '1') => $this->send("POST /pay/$id", $routes, $headers, $cookies, $body);

        self::assertSame('VALIDATION_FAILED', self::code($pay([], ['amount' => 5], $anna)));
        self::assertSame('CONFLICT', self::code($pay($key, ['amount' => 0], $anna))); // refused, so nothing is kept
        $first = $pay($key, ['amount' => 5], $anna);
        self::assertSame('{"run":2,"empty":{},"list":[]}', $first->body);
        // the same content; MySQL 8 sorts the keys of what it stores as JSON
        self::assertEquals(json_decode($first->body), json_decode($pay($key, ['amount' => 5], $anna)->body));
        self::assertSame('IDEMPOTENCY_KEY_REUSED', self::code($pay($key, ['amount' => 6], $anna)));
        self::assertSame(2, $runs);

        // another person, or another order, is another action
        self::assertSame(200, $pay($key, ['amount' => 5], $ben)->status);
        self::assertSame(200, $pay($key, ['amount' => 5], $anna, '2')->status);
        self::assertSame(4, $runs);
        // someone may type an address of any length
        self::assertSame(200, $pay($key, ['amount' => 5], $anna, str_repeat('9', 300))->status);
        self::assertSame(200, $pay($key, ['amount' => 5], $anna, str_repeat('9', 300))->status);
        self::assertSame(5, $runs);
    }

    public function testASecondClickDuringTheFirstOneIsToldToWait(): void
    {
        $staff = $this->staff();
        $key = Uuid::v7();
        $other = \App\Support\Db::connect($this->config);
        $this->db->run('SET SESSION innodb_lock_wait_timeout = 1'); // 5 seconds normally
        $routes = ['POST /x' => ['access' => 'staff', 'idempotent' => true, 'handler' => fn () => []]];
        $second = $other->transaction(function ($first) use ($staff, $key, $routes) {
            $first->insert('idempotency_keys', [
                'scope' => "staff:{$staff['id']}:POST /x", 'key' => $key, 'requestHash' => hash('sha256', '{}'), 'expiresAt' => new \DateTimeImmutable('+1 day'),
            ]);

            return $this->send('POST /x', $routes, ['idempotency-key' => $key], $staff['cookies']);
        });
        $this->db->run('SET SESSION innodb_lock_wait_timeout = 5');
        self::assertSame('REQUEST_IN_PROGRESS', self::code($second));
    }
}
