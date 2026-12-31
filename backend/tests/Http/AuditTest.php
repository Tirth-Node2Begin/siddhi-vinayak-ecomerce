<?php

declare(strict_types=1);

namespace Tests\Http;

use App\Http\Context;
use App\Support\Uuid;

final class AuditTest extends ApiTestCase
{
    public function testAuditExcludesCredentialsInsideSnapshots(): void
    {
        $id = Uuid::v7();
        $this->db->transaction(fn () => $this->app->audit()->write(null, null, 'test', 'test', $id, null, [
            'passwordHash' => 'synthetic',
            'settings' => ['OTP_SECRET' => 'synthetic', 'tokenHash' => 'synthetic', 'enabled' => true],
        ]));
        $json = $this->db->value('SELECT `after` FROM audit_logs WHERE entityId = ?', [$id]);
        self::assertSame(['settings' => ['enabled' => true]], json_decode($json, true));
    }

    public function testTheLogKeepsWhoDidWhatAndOnlyWhatChanged(): void
    {
        $staff = $this->staff(['prices.edit']);
        $actor = $this->app->staffSessions()->find($staff['cookies']['sv_staff']);
        $id = Uuid::v7();
        $before = ['pricePaise' => 100000, 'label' => '1 m', 'isActive' => true];
        $this->db->transaction(fn () => $this->app->audit()->write(
            $actor, new Context('req_1', '10.1.2.3', 'Firefox'), 'price.changed', 'product_variant', $id, $before, ['pricePaise' => 90000, 'label' => '1 m', 'isActive' => true],
        ));

        $row = $this->db->one('SELECT * FROM audit_logs WHERE entityId = ?', [$id]);
        self::assertSame(
            ['STAFF', $staff['id'], 'price.changed', '10.1.2.3', 'Firefox', 'req_1'],
            [$row['actorType'], $row['staffId'], $row['action'], $row['ip'], $row['userAgent'], $row['requestId']],
        );
        self::assertSame([['pricePaise' => 100000], ['pricePaise' => 90000]], [json_decode($row['before'], true), json_decode($row['after'], true)]);
    }

    public function testTheLogIsWrittenWithTheChangeOrNotAtAll(): void
    {
        $id = Uuid::v7();
        $write = fn () => $this->app->audit()->write(null, null, 'test', 'test', $id, null, ['x' => 1]);
        try {
            $this->db->transaction(function () use ($write) {
                $write();
                throw new \DomainException('the change failed');
            });
        } catch (\DomainException) {
        }
        self::assertNull($this->db->value('SELECT id FROM audit_logs WHERE entityId = ?', [$id]));

        $this->expectException(\LogicException::class);
        $write(); // outside a transaction
    }
}
