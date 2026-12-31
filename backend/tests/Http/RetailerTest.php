<?php

declare(strict_types=1);

namespace Tests\Http;

use App\Http\Response;
use App\Rbac\Permissions;
use App\Support\Clock;
use App\Support\Db;
use App\Support\Gstin;
use App\Support\Uuid;

/** Retailer applications, decisions and private documents (backend.md §7.10, §7.11, §8.11). */
final class RetailerTest extends ApiTestCase
{
    private const REQUIRED = ['GST_CERTIFICATE', 'PAN_CARD', 'SHOP_PHOTO'];
    private const PDF = "%PDF-1.4\n%%EOF";

    /** Makes every name of a test its own */
    private string $tag;
    /** @var array{id: string, roleId: string, cookies: array<string, string>} */
    private array $manager;

    protected function setUp(): void
    {
        parent::setUp();
        $this->tag = bin2hex(random_bytes(5));
        $this->manager = $this->staff(['customers.view', 'retailers.approve'], ['name' => 'Test Manager']);
    }

    // ---- fixtures, also for CustomerTest and RetailerServerTest ----

    public static function mobile(): string
    {
        return '+919' . random_int(100_000_000, 999_999_999);
    }

    /** @param array<string, mixed> $user */
    public static function addUser(Db $db, array $user = []): string
    {
        $id = Uuid::v7();
        $db->insert('users', $user + [
            'id' => $id, 'type' => 'RETAILER', 'name' => 'Ravi Demo', 'email' => "$id@example.com", 'mobile' => self::mobile(), 'passwordHash' => 'x',
        ]);

        return $id;
    }

    /**
     * An application as sign-up leaves it.
     *
     * @param array<string, mixed> $profile
     * @param array<string, mixed> $user
     * @param list<string> $kinds of documents
     * @return array{id: string, userId: string, pan: string, gstin: string, documents: array<string, string>} documents: kind => uploadId
     */
    public static function addRetailer(Db $db, array $profile = [], array $user = [], array $kinds = self::REQUIRED): array
    {
        $letters = implode('', array_map(fn () => chr(random_int(65, 90)), range(1, 5)));
        $first14 = '24' . $letters . random_int(1000, 9999) . 'H1Z';
        $gstin = $profile['gstin'] ?? $first14 . Gstin::checkDigit($first14);
        $row = $profile + [
            'id' => Uuid::v7(), 'userId' => self::addUser($db, $user), 'businessName' => 'Demo Switch House', 'businessType' => 'OTHER',
            'gstin' => $gstin, 'pan' => Gstin::pan($gstin), 'addressLine1' => '27 Sample Street', 'addressLine2' => 'Varachha', 'city' => 'Surat',
            'stateCode' => '24', 'pincode' => '395006', 'submittedAt' => '2026-12-24 10:05:00',
        ];
        $db->insert('retailer_profiles', $row);
        $db->insert('retailer_review_events', [
            'id' => Uuid::v7(), 'retailerProfileId' => $row['id'], 'toStatus' => 'PENDING', 'createdAt' => $row['submittedAt'],
        ]);
        $documents = [];
        foreach ($kinds as $kind) {
            $documents[$kind] = self::addDocument($db, $row['id'], $row['userId'], $kind);
        }

        return ['id' => $row['id'], 'userId' => $row['userId'], 'pan' => $row['pan'], 'gstin' => $gstin, 'documents' => $documents];
    }

    public static function addDocument(Db $db, string $profileId, string $userId, string $kind): string
    {
        $id = Uuid::v7();
        $db->insert('uploads', [
            'id' => $id, 'purpose' => 'RETAILER_DOCUMENT', 'status' => 'ATTACHED', 'isPrivate' => true, 'storageKey' => "retailer-document/test/$id.pdf",
            'originalName' => strtolower($kind) . '.pdf', 'mimeType' => 'application/pdf', 'sizeBytes' => strlen(self::PDF),
            'sha256' => hash('sha256', self::PDF), 'uploadedByUserId' => $userId,
        ]);
        $db->insert('retailer_documents', ['id' => Uuid::v7(), 'retailerProfileId' => $profileId, 'kind' => $kind, 'uploadId' => $id]);

        return $id;
    }

    /** Saves the file of a document, which addDocument() leaves out. */
    public static function saveFile(string $storage, string $uploadId): string
    {
        $file = "$storage/private/retailer-document/test/$uploadId.pdf";
        if (!is_dir(dirname($file))) {
            mkdir(dirname($file), 0700, true);
        }
        file_put_contents($file, self::PDF);

        return $file;
    }

    // ---- reading ----

    public function testTheQueue(): void
    {
        $add = fn (string $status, string $day) => self::addRetailer($this->db, [
            'businessName' => "Shop $this->tag", 'status' => $status, 'submittedAt' => "2026-12-$day 00:00:00",
            'rejectionReason' => $status === 'REJECTED' ? 'Test' : null,
        ]);
        $approved = $add('APPROVED', '05');
        $new = $add('PENDING', '04');
        $rejected = $add('REJECTED', '06');
        $old = $add('PENDING', '01');
        $suspended = $add('SUSPENDED', '02');
        $twin = $add('PENDING', '04');

        $answer = $this->call('GET', "/crm/retailers?q=$this->tag");
        $list = json_decode($answer->body, true);
        $order = [$old, $new, $twin, $rejected, $approved, $suspended];
        self::assertSame(array_column($order, 'id'), array_column($list['items'], 'id'));
        self::assertSame(array_column($order, 'userId'), array_column($list['items'], 'userId'));
        self::assertSame(substr($old['pan'], 0, 5) . '****' . substr($old['pan'], -1), $list['items'][0]['panMasked']);
        self::assertSame('2026-12-01T00:00:00.000Z', $list['items'][0]['submittedAt']);
        foreach ($order as $retailer) {
            self::assertStringNotContainsString($retailer['pan'], $answer->body); // the GSTIN contains it too
        }

        self::assertSame([$old['id'], $new['id'], $twin['id']], $this->ids("q=$this->tag&status=PENDING"));
        self::assertSame([$suspended['id']], $this->ids("q=$this->tag&status=SUSPENDED"));
        self::assertSame([$approved['id'], $suspended['id']], $this->ids("q=$this->tag&page=2&pageSize=4"));
        self::assertSame(6, $this->ok('GET', "/crm/retailers?q=$this->tag&pageSize=4")['total']);
        self::assertSame([], $this->ids("q={$old['pan']}"));
        foreach (['status=WAITING', 'city=' . str_repeat('a', 81), 'pageSize=101'] as $query) {
            $this->refused('VALIDATION_FAILED', 'GET', "/crm/retailers?$query");
        }
    }

    public function testSubmissionDaysIncludeTheWholeIndianDay(): void
    {
        $shop = ['businessName' => "Shop $this->tag"];
        self::addRetailer($this->db, $shop + ['submittedAt' => '2026-12-01 18:29:59.999999']);
        $first = self::addRetailer($this->db, $shop + ['submittedAt' => '2026-12-01 18:30:00']);
        $last = self::addRetailer($this->db, $shop + ['submittedAt' => '2026-12-02 18:29:59.999999']);
        self::addRetailer($this->db, $shop + ['submittedAt' => '2026-12-02 18:30:00']);
        $query = "q=$this->tag&status=PENDING&from=2026-12-02&to=2026-12-02";
        self::assertSame([$first['id'], $last['id']], $this->ids($query));
        self::assertSame(2, $this->ok('GET', "/crm/retailers?$query&pageSize=1")['total']);
        $this->refused('VALIDATION_FAILED', 'GET', '/crm/retailers?to=2026-02-30');
    }

    public function testCityFiltersTheWholeQueueAndKeepsOtherCitiesAvailable(): void
    {
        $shop = ['businessName' => "Shop $this->tag", 'city' => 'New Delhi'];
        $pending = self::addRetailer($this->db, $shop);
        self::addRetailer($this->db, $shop + ['status' => 'APPROVED']);
        self::addRetailer($this->db, ['businessName' => "Other $this->tag", 'city' => 'Surat']);

        $path = "/crm/retailers?q=$this->tag&city=New%20Delhi";
        $page = $this->ok('GET', "$path&pageSize=1");
        self::assertSame(2, $page['total']);
        self::assertSame([$pending['id']], array_column($page['items'], 'id'));
        self::assertContains('Surat', $page['cities']);
        self::assertSame(1, count(array_keys($page['cities'], 'New Delhi', true)));
        self::assertSame([$pending['id']], $this->ids("q=$this->tag&status=PENDING&city=New%20Delhi"));
        self::assertSame([], $this->ids("q=$this->tag&city=Delhi"));
    }

    public function testSearchFindsBusinessContactAndMobile(): void
    {
        $mobile = self::mobile();
        $id = self::addRetailer($this->db, ['businessName' => "50% Volt_House $this->tag"], ['name' => "Ravi $this->tag", 'mobile' => $mobile])['id'];
        self::addRetailer($this->db, ['businessName' => "500 VoltxHouse $this->tag"], ['name' => "Mina $this->tag"]);
        $digits = substr($mobile, 3);
        foreach (["50% $this->tag", "volt_ $this->tag", "RAVI $this->tag", $digits, "+91 $digits", '0' . substr($digits, 0, 5) . ' ' . substr($digits, 5)] as $q) {
            self::assertSame([$id], $this->ids('q=' . rawurlencode($q)), $q);
        }
    }

    public function testTheReview(): void
    {
        $retailer = self::addRetailer($this->db, ['businessName' => "Demo $this->tag"], ['mobileVerifiedAt' => '2026-12-24 10:05:00']);
        $detail = $this->detail($retailer['id']);
        self::assertSame([$retailer['id'], $retailer['userId']], [$detail['id'], $detail['userId']]);
        self::assertSame([$retailer['gstin'], $retailer['pan']], [$detail['gstin'], $detail['pan']]);
        self::assertSame(['line1' => '27 Sample Street', 'line2' => 'Varachha', 'city' => 'Surat', 'stateCode' => '24', 'pincode' => '395006'], $detail['address']);
        self::assertSame(
            ['gstinFormat' => true, 'gstinCheckDigit' => true, 'panMatches' => true, 'stateMatches' => true, 'gstinStateCode' => '24'],
            $detail['checks'],
        );
        self::assertSame($retailer['documents'], array_column($detail['documents'], 'uploadId', 'kind'));
        self::assertSame([], $detail['missingDocuments']);
        self::assertSame([null, 'PENDING', null, null], array_map(fn (string $key) => $detail['history'][0][$key], ['fromStatus', 'toStatus', 'reason', 'actorName']));
        self::assertContains('GST certificate is not clear', $detail['rejectReasons']);

        $reader = $this->staff(['customers.view']);
        self::assertArrayNotHasKey('rejectReasons', $this->ok('GET', "/crm/retailers/{$retailer['id']}", staff: $reader));
        foreach ([$retailer['userId'], Uuid::v7(), 'x'] as $id) {
            $this->refused('NOT_FOUND', 'GET', "/crm/retailers/$id");
        }
    }

    public function testTheChecks(): void
    {
        $first14 = '24' . substr(self::gstinPart(), 0, 12);
        $digit = Gstin::checkDigit($first14);
        $wrong = self::addRetailer($this->db, ['gstin' => $first14 . ($digit === '0' ? '1' : '0')]);
        $checks = $this->detail($wrong['id'])['checks'];
        self::assertSame([true, false], [$checks['gstinFormat'], $checks['gstinCheckDigit']]);

        $first14 = '99' . substr(self::gstinPart(), 0, 12); // no such state
        $checks = $this->detail(self::addRetailer($this->db, ['gstin' => $first14 . Gstin::checkDigit($first14)])['id'])['checks'];
        self::assertSame([false, true, true, false, '99'], array_values($checks));

        // another state is only a warning
        $elsewhere = self::addRetailer($this->db, ['stateCode' => '27']);
        self::assertFalse($this->detail($elsewhere['id'])['checks']['stateMatches']);
        $this->ok('POST', "/crm/retailers/{$elsewhere['id']}/approve", ['from' => 'PENDING']);
    }

    // ---- decisions ----

    public function testFromRejectionToReactivation(): void
    {
        $mobile = self::mobile();
        $retailer = self::addRetailer($this->db, ['businessName' => "Demo $this->tag"], ['mobile' => $mobile]);
        $id = $retailer['id'];
        $email = $this->db->value('SELECT email FROM users WHERE id = ?', [$retailer['userId']]);
        $application = $this->login($retailer['userId'], false);

        $answer = $this->ok('POST', "/crm/retailers/$id/reject", ['from' => 'PENDING', 'reason' => "  Not clear.\r\nSend it again.  "]);
        self::assertSame(['id' => $id, 'status' => 'REJECTED', 'updatedAt' => Clock::toApi($this->profile($id)['updatedAt'])], $answer);
        $why = ['reason' => "Not clear.\nSend it again."];
        self::assertSame($why['reason'], $this->profile($id)['rejectionReason']);
        $this->assertRecorded($retailer, 1, 'retailer.rejected', 'PENDING', 'REJECTED', $why, [$email, $mobile]);
        self::assertNotNull($this->app->storeSessions()->find($application)); // needed to apply again

        $replaced = $retailer['documents']['GST_CERTIFICATE'];
        $current = $this->resubmit($retailer);
        $detail = $this->detail($id);
        self::assertSame([2, 'PENDING'], [$detail['submissionCount'], $detail['status']]);
        self::assertSame($current, array_column($detail['documents'], 'uploadId', 'kind')['GST_CERTIFICATE']);
        self::saveFile("$this->folder/storage", $replaced);
        self::saveFile("$this->folder/storage", $current);
        $this->refused('NOT_FOUND', 'GET', "/crm/files/$replaced");
        self::assertSame(200, $this->call('GET', "/crm/files/$current")->status);

        $this->ok('POST', "/crm/retailers/$id/approve", ['from' => 'PENDING']);
        $profile = $this->profile($id);
        self::assertSame(['APPROVED', null, $this->manager['id']], [$profile['status'], $profile['rejectionReason'], $profile['reviewedById']]);
        self::assertNotNull($profile['reviewedAt']);
        $this->assertRecorded($retailer, 2, 'retailer.approved', 'PENDING', 'APPROVED', [], [$email, $mobile]);
        self::assertNull($this->app->storeSessions()->find($application));
        self::assertNotNull($this->db->value('SELECT revokedAt FROM user_sessions WHERE userId = ?', [$retailer['userId']]));

        $devices = [$this->login($retailer['userId'], true), $this->login($retailer['userId'], true)];
        $trade = ['GET /trade' => ['access' => 'retailer', 'handler' => fn () => ['ok' => true]]];
        $visit = fn () => self::code($this->send('GET /trade', $trade, cookies: ['sv_session' => $devices[0]]));
        self::assertSame('200', $visit());
        $this->ok('POST', "/crm/retailers/$id/suspend", ['from' => 'APPROVED', 'reason' => 'Unpaid bills']);
        self::assertSame('UNAUTHENTICATED', $visit());
        $this->assertRecorded($retailer, 3, 'retailer.suspended', 'APPROVED', 'SUSPENDED', ['reason' => 'Unpaid bills'], []);
        self::assertSame(0, $this->db->value('SELECT COUNT(*) FROM user_sessions WHERE userId = ? AND revokedAt IS NULL', [$retailer['userId']]));

        $this->ok('POST', "/crm/retailers/$id/reactivate", ['from' => 'SUSPENDED']);
        $this->assertRecorded($retailer, 4, 'retailer.reactivated', 'SUSPENDED', 'APPROVED', [], [$email, $mobile]);
        self::assertSame('UNAUTHENTICATED', $visit()); // they log in again

        $history = $this->detail($id)['history'];
        self::assertSame(['PENDING', 'REJECTED', 'PENDING', 'APPROVED', 'SUSPENDED', 'APPROVED'], array_column($history, 'toStatus'));
        self::assertSame([null, 'Test Manager', null, 'Test Manager', 'Test Manager', 'Test Manager'], array_column($history, 'actorName'));
    }

    public function testSmsOnlyWhenItIsOnAndThereIsAMobile(): void
    {
        $channels = function (?string $mobile): array {
            $retailer = self::addRetailer($this->db, [], ['mobile' => $mobile]);
            $this->ok('POST', "/crm/retailers/{$retailer['id']}/approve", ['from' => 'PENDING']);

            return array_column($this->notifications($retailer['userId']), 'channel');
        };
        self::assertSame(['EMAIL'], $channels(null));
        $saved = $this->db->value("SELECT value FROM settings WHERE `key` = 'notifications'");
        $this->db->run("UPDATE settings SET value = ? WHERE `key` = 'notifications'", [json_encode(['smsEnabled' => false] + json_decode($saved, true))]);
        try {
            self::assertSame(['EMAIL'], $channels(self::mobile()));
        } finally {
            $this->db->run("UPDATE settings SET value = ? WHERE `key` = 'notifications'", [$saved]);
        }

        $this->expectException(\LogicException::class); // never outside the transaction of the change
        $this->app->notifications()->queueForBuyer('retailer.approved', ['id' => Uuid::v7(), 'email' => 'x@example.com', 'mobile' => null], []);
    }

    public function testApprovalNeedsTheThreeDocuments(): void
    {
        $retailer = self::addRetailer($this->db, kinds: ['PAN_CARD', 'UDYAM_OR_LICENCE']);
        $id = $retailer['id'];
        $error = $this->refused('VALIDATION_FAILED', 'POST', "/crm/retailers/$id/approve", ['from' => 'PENDING']);
        self::assertSame(['GST_CERTIFICATE', 'SHOP_PHOTO'], $error['missing']);
        self::assertStringContainsString('GST certificate, shop photo', $error['message']);
        self::assertArrayNotHasKey('fields', $error);
        self::assertSame($error['missing'], $this->detail($id)['missingDocuments']);
        $this->assertNothingHappened($retailer);

        self::addDocument($this->db, $id, $retailer['userId'], 'SHOP_PHOTO');
        $certificate = self::addDocument($this->db, $id, $retailer['userId'], 'GST_CERTIFICATE');
        foreach (["status = 'DELETED'", "status = 'TEMP'", "status = 'ATTACHED', expiresAt = '2020-01-01'"] as $change) {
            $this->db->run("UPDATE uploads SET $change WHERE id = ?", [$certificate]);
            self::assertSame(['GST_CERTIFICATE'], $this->refused('VALIDATION_FAILED', 'POST', "/crm/retailers/$id/approve", ['from' => 'PENDING'])['missing'], $change);
        }
        $this->db->run('UPDATE uploads SET expiresAt = NULL WHERE id = ?', [$certificate]);
        $this->db->run('UPDATE retailer_documents SET supersededAt = ? WHERE uploadId = ?', [Clock::now(), $certificate]);
        $this->refused('VALIDATION_FAILED', 'POST', "/crm/retailers/$id/approve", ['from' => 'PENDING']);
        $this->assertNothingHappened($retailer);
    }

    public function testTheReason(): void
    {
        foreach (['reject' => 'PENDING', 'suspend' => 'APPROVED'] as $step => $from) {
            $retailer = self::addRetailer($this->db, ['status' => $from]);
            $path = "/crm/retailers/{$retailer['id']}/$step";
            foreach ([[], ['reason' => ''], ['reason' => " \n\t "], ['reason' => 5], ['reason' => str_repeat('é', 501)]] as $body) {
                $error = $this->refused('VALIDATION_FAILED', 'POST', $path, ['from' => $from] + $body);
                self::assertSame(['reason'], array_keys($error['fields']));
            }
            $this->assertNothingHappened($retailer, $from);
            $this->ok('POST', $path, ['from' => $from, 'reason' => ' ' . str_repeat('é', 500) . ' ']);
            self::assertSame(str_repeat('é', 500), $this->detail($retailer['id'])['history'][1]['reason']);
        }
        self::assertSame(['from'], array_keys($this->refused('VALIDATION_FAILED', 'POST', $path, ['reason' => 'x'])['fields']));
        self::assertSame(['from'], array_keys($this->refused('VALIDATION_FAILED', 'POST', $path, ['from' => 'NEW', 'reason' => 'x'])['fields']));
    }

    public function testOnlyTheStepsThatExist(): void
    {
        $steps = ['approve' => 'PENDING', 'reject' => 'PENDING', 'suspend' => 'APPROVED', 'reactivate' => 'SUSPENDED'];
        foreach (['PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED'] as $status) {
            $retailer = self::addRetailer($this->db, ['status' => $status, 'rejectionReason' => $status === 'REJECTED' ? 'Test' : null]);
            foreach ($steps as $step => $from) {
                // the status on the screen may be right or old: it helps in neither case
                foreach ($status === $from ? [] : [$status, $from] as $seen) {
                    $error = $this->refused('INVALID_STATUS_TRANSITION', 'POST', "/crm/retailers/{$retailer['id']}/$step", ['from' => $seen, 'reason' => 'x']);
                    self::assertSame($status, $error['currentStatus'], "$step from $status");
                }
            }
            $this->assertNothingHappened($retailer, $status);
        }
        $this->refused('NOT_FOUND', 'POST', '/crm/retailers/' . Uuid::v7() . '/approve', ['from' => 'PENDING']);
    }

    public function testAnOldScreenIsToldWhoWasFaster(): void
    {
        $retailer = self::addRetailer($this->db);
        $path = "/crm/retailers/{$retailer['id']}";
        $this->ok('POST', "$path/reject", ['from' => 'PENDING', 'reason' => 'Not clear']);
        $error = $this->refused('INVALID_STATUS_TRANSITION', 'POST', "$path/approve", ['from' => 'PENDING'], $this->staff(['retailers.approve']));
        self::assertSame(['REJECTED', 'Test Manager'], [$error['currentStatus'], $error['updatedBy']]);
        self::assertSame(Clock::toApi($this->profile($retailer['id'])['updatedAt']), $error['updatedAt']);

        $this->resubmit($retailer);
        $error = $this->refused('INVALID_STATUS_TRANSITION', 'POST', "$path/approve", ['from' => 'REJECTED']);
        self::assertSame(['PENDING', null], [$error['currentStatus'], $error['updatedBy']]); // the retailer
    }

    public function testNobodyDecidesAboutASubmissionTheyHaveNotSeen(): void
    {
        $retailer = self::addRetailer($this->db);
        $path = "/crm/retailers/{$retailer['id']}";
        $seen = $this->detail($retailer['id'])['updatedAt'];
        $answer = $this->ok('POST', "$path/reject", ['from' => 'PENDING', 'updatedAt' => $seen, 'reason' => 'Not clear']);
        self::assertSame($this->detail($retailer['id'])['updatedAt'], $answer['updatedAt']);
        $this->resubmit($retailer);
        foreach (['approve', 'reject'] as $step) {
            $error = $this->refused('INVALID_STATUS_TRANSITION', 'POST', "$path/$step", ['from' => 'PENDING', 'updatedAt' => $seen, 'reason' => 'x']);
            self::assertSame('PENDING', $error['currentStatus']);
        }
        self::assertCount(3, $this->detail($retailer['id'])['history']); // applied, rejected, applied again
        $this->ok('POST', "$path/approve", ['from' => 'PENDING', 'updatedAt' => $this->detail($retailer['id'])['updatedAt']]);
    }

    public function testADecisionWaitsForTheOneBeforeIt(): void
    {
        $retailer = self::addRetailer($this->db);
        $this->db->run('SET SESSION innodb_lock_wait_timeout = 1'); // 5 seconds normally
        $status = \App\Support\Db::connect($this->config)->transaction(function ($first) use ($retailer): int {
            $first->one('SELECT id FROM retailer_profiles WHERE id = ? FOR UPDATE', [$retailer['id']]);

            // without FOR UPDATE it wouldn't wait here, and answer 409
            return $this->call('POST', "/crm/retailers/{$retailer['id']}/approve", ['from' => 'APPROVED'])->status;
        });
        $this->db->run('SET SESSION innodb_lock_wait_timeout = 5');
        self::assertNotSame(409, $status);
        $this->assertNothingHappened($retailer, 'PENDING');
    }

    // ---- rights and documents ----

    public function testWhatEachRoleMayDo(): void
    {
        $retailer = self::addRetailer($this->db);
        $upload = $retailer['documents']['PAN_CARD'];
        self::saveFile("$this->folder/storage", $upload);
        $decides = ['Owner', 'Manager'];
        $reads = [...$decides, 'Sales / Orders', 'Accounts'];
        foreach (Permissions::defaultRoles() as $role => $permissions) {
            $staff = $this->staff($permissions);
            foreach (['/crm/customers', "/crm/customers/{$retailer['userId']}", '/crm/retailers', "/crm/retailers/{$retailer['id']}", "/crm/files/$upload", "/crm/files/$upload?download=1"] as $path) {
                self::assertSame(in_array($role, $reads, true) ? '200' : 'FORBIDDEN', self::code($this->call('GET', $path, staff: $staff)), "$role: $path");
            }
            // an old status, so nobody changes anything
            $code = self::code($this->call('POST', "/crm/retailers/{$retailer['id']}/reactivate", ['from' => 'SUSPENDED'], $staff));
            self::assertSame(in_array($role, $decides, true) ? 'INVALID_STATUS_TRANSITION' : 'FORBIDDEN', $code, $role);
        }
        foreach ([[], $this->buyer('APPROVED')['cookies']] as $cookies) {
            self::assertSame('UNAUTHENTICATED', self::code($this->send("GET /crm/files/$upload", cookies: $cookies)));
            self::assertSame('UNAUTHENTICATED', self::code($this->send("POST /crm/retailers/{$retailer['id']}/approve", cookies: $cookies, body: ['from' => 'PENDING'])));
        }
        $this->assertNothingHappened($retailer);
    }

    public function testADocumentOpensOnlyWhileTheApplicationUsesIt(): void
    {
        $retailer = self::addRetailer($this->db);
        $upload = $retailer['documents']['GST_CERTIFICATE'];
        self::saveFile("$this->folder/storage", $upload);
        $open = fn () => self::code($this->call('GET', "/crm/files/$upload"));

        $file = $this->call('GET', "/crm/files/$upload");
        self::assertSame(self::PDF, file_get_contents((string) $file->file));
        self::assertSame(['application/pdf', 'private, no-store', 'nosniff'], [$file->headers['Content-Type'], $file->headers['Cache-Control'], $file->headers['X-Content-Type-Options']]);
        self::assertStringStartsWith('inline;', $file->headers['Content-Disposition']);
        self::assertStringStartsWith('attachment;', $this->call('GET', "/crm/files/$upload?download=1")->headers['Content-Disposition']);

        foreach (["status = 'DELETED'", "status = 'TEMP', expiresAt = '2099-01-01'", "status = 'ATTACHED', expiresAt = '2020-01-01'"] as $change) {
            $this->db->run("UPDATE uploads SET $change WHERE id = ?", [$upload]);
            self::assertSame('NOT_FOUND', $open(), $change);
        }
        $this->db->run('UPDATE uploads SET expiresAt = NULL WHERE id = ?', [$upload]);
        self::assertSame('200', $open());
        $this->db->run('UPDATE retailer_documents SET supersededAt = ? WHERE uploadId = ?', [Clock::now(), $upload]);
        self::assertSame('NOT_FOUND', $open());
        $this->db->run('UPDATE retailer_documents SET supersededAt = NULL WHERE uploadId = ?', [$upload]);
        self::assertSame('200', $open());
        $this->db->run('DELETE FROM retailer_documents WHERE uploadId = ?', [$upload]);
        self::assertSame('NOT_FOUND', $open());
    }

    // ---- helpers ----

    /** Characters 3 to 14 of a GSTIN */
    private static function gstinPart(): string
    {
        return implode('', array_map(fn () => chr(random_int(65, 90)), range(1, 5))) . random_int(1000, 9999) . 'H1Z';
    }

    /**
     * What the store will write when a rejected retailer sends a new GST certificate.
     *
     * @return string the new upload
     */
    private function resubmit(array $retailer): string
    {
        return $this->db->transaction(function () use ($retailer): string {
            $now = Clock::now();
            $this->db->run(
                "UPDATE retailer_documents SET supersededAt = ? WHERE retailerProfileId = ? AND kind = 'GST_CERTIFICATE' AND supersededAt IS NULL",
                [$now, $retailer['id']],
            );
            $upload = self::addDocument($this->db, $retailer['id'], $retailer['userId'], 'GST_CERTIFICATE');
            $this->db->run(
                "UPDATE retailer_profiles SET status = 'PENDING', submittedAt = ?, submissionCount = submissionCount + 1, updatedAt = ? WHERE id = ?",
                [$now, $now, $retailer['id']],
            );
            $this->db->insert('retailer_review_events', [
                'id' => Uuid::v7(), 'retailerProfileId' => $retailer['id'], 'fromStatus' => 'REJECTED', 'toStatus' => 'PENDING', 'createdAt' => $now,
            ]);

            return $upload;
        });
    }

    private function login(string $userId, bool $full): string
    {
        return $this->app->storeSessions()->start($userId, $full, new \App\Http\Context('req_test', $this->ip));
    }

    /** @return array<string, mixed> */
    private function profile(string $id): ?array
    {
        return $this->db->one('SELECT * FROM retailer_profiles WHERE id = ?', [$id]);
    }

    /** @return list<array<string, mixed>> */
    private function notifications(string $userId): array
    {
        return $this->db->all('SELECT * FROM notifications WHERE userId = ? ORDER BY id', [$userId]);
    }

    /**
     * One event, one line in the activity log and one message per address for the latest decision, and no others.
     *
     * @param array{reason?: string} $why
     * @param list<string> $to
     */
    private function assertRecorded(array $retailer, int $decisions, string $action, string $from, string $status, array $why, array $to): void
    {
        $events = $this->db->all('SELECT * FROM retailer_review_events WHERE retailerProfileId = ? AND staffId IS NOT NULL ORDER BY id', [$retailer['id']]);
        self::assertCount($decisions, $events);
        $event = end($events);
        self::assertSame([$from, $status, $why['reason'] ?? null, $this->manager['id']], [$event['fromStatus'], $event['toStatus'], $event['reason'], $event['staffId']]);

        $logs = $this->db->all("SELECT * FROM audit_logs WHERE entityType = 'retailer_profile' AND entityId = ? ORDER BY id", [$retailer['id']]);
        self::assertCount($decisions, $logs);
        $log = end($logs);
        self::assertSame([$action, $this->manager['id']], [$log['action'], $log['staffId']]);
        self::assertSame($from, json_decode($log['before'], true)['status']);
        self::assertEquals(['status' => $status] + $why, json_decode($log['after'], true));

        $messages = array_filter($this->notifications($retailer['userId']), fn (array $row) => $row['template'] === $action);
        self::assertEqualsCanonicalizing($to, array_column($messages, 'to'));
        foreach ($messages as $message) {
            self::assertSame(['QUEUED', 0], [$message['status'], $message['attempts']]);
            self::assertEquals(['businessName' => "Demo $this->tag"] + $why, json_decode($message['payload'], true));
        }
    }

    private function assertNothingHappened(array $retailer, string $status = 'PENDING'): void
    {
        self::assertSame($status, $this->profile($retailer['id'])['status']);
        self::assertSame(1, $this->db->value('SELECT COUNT(*) FROM retailer_review_events WHERE retailerProfileId = ?', [$retailer['id']]));
        self::assertSame(0, $this->db->value('SELECT COUNT(*) FROM audit_logs WHERE entityId = ?', [$retailer['id']]));
        self::assertSame([], $this->notifications($retailer['userId']));
    }

    private function call(string $method, string $path, array $body = [], ?array $staff = null): Response
    {
        // a decision is about what is saved now, unless the test says otherwise
        if (preg_match('#^/crm/retailers/([^/]+)/[a-z]+$#', $path, $match)) {
            $body += ['updatedAt' => Clock::toApi($this->profile($match[1])['updatedAt'] ?? '2026-12-24 10:05:00')];
        }

        return $this->send("$method $path", cookies: ($staff ?? $this->manager)['cookies'], body: $body);
    }

    /** @return array<string, mixed> */
    private function ok(string $method, string $path, array $body = [], ?array $staff = null): array
    {
        $answer = $this->call($method, $path, $body, $staff);
        self::assertSame(200, $answer->status, "$method $path: $answer->body");

        return json_decode($answer->body, true);
    }

    /** @return array<string, mixed> the error */
    private function refused(string $code, string $method, string $path, array $body = [], ?array $staff = null): array
    {
        $answer = $this->call($method, $path, $body, $staff);
        self::assertSame($code, self::code($answer), "$method $path: $answer->body");

        return json_decode($answer->body, true)['error'];
    }

    /** @return array<string, mixed> */
    private function detail(string $id): array
    {
        return $this->ok('GET', "/crm/retailers/$id");
    }

    /** @return list<string> */
    private function ids(string $query): array
    {
        return array_column($this->ok('GET', "/crm/retailers?$query")['items'], 'id');
    }
}
