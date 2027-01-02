<?php

declare(strict_types=1);

namespace Tests\Http;

use App\Http\AppError;
use App\Http\Context;
use App\Services\SettingsService;
use App\Validators\Input;
use PHPUnit\Framework\Attributes\DataProvider;

/** The shop's settings (backend.md §7.14). Every test shares these rows, so they are put back afterwards. */
final class SettingsTest extends CatalogueTestCase
{
    /** @var list<array<string, mixed>> */
    private array $saved;

    protected function setUp(): void
    {
        parent::setUp();
        $this->saved = $this->db->all('SELECT * FROM settings');
        $this->manager = $this->staff(['settings.manage', 'catalog.view', 'catalog.edit']);
    }

    protected function tearDown(): void
    {
        $this->db->run('DELETE FROM settings');
        foreach ($this->saved as $row) {
            $this->db->insert('settings', $row);
        }
        parent::tearDown();
    }

    /** @return array<string, array<string, mixed>> a full value of every key, none of it a default */
    private static function values(): array
    {
        return [
            'company' => [
                'legalName' => 'Test Power Pvt. Ltd.', 'gstin' => '27AAPFU0939F1ZV', 'pan' => 'AAPFU0939F', 'stateCode' => '27',
                'address' => ['line1' => '1 Test Road', 'line2' => null, 'city' => 'Pune', 'pincode' => '411001'],
                'phone' => '+919000000301', 'whatsapp' => '+919000000302', 'email' => 'company@example.com',
                'bank' => ['name' => 'Test Bank', 'accountNumber' => '000000000001', 'ifsc' => 'TEST0000001', 'branch' => 'Pune'],
                'logoUploadId' => null,
            ],
            'invoice' => ['prefix' => 'TX', 'footerNote' => "Thank you.\nCome again.", 'terms' => 'Goods once sold…'],
            'pricing' => ['customerDisplay' => 'PLUS_GST', 'retailerDisplay' => 'INCL_GST', 'allowedGstRatesBp' => [0, 250, 1800]],
            'delivery' => ['flatChargePaise' => 15050, 'freeAboveTaxablePaise' => 210_000_000, 'gstRateBp' => 500, 'serviceablePincodePrefixes' => ['39', '411001']],
            'payments' => ['onlineEnabled' => false, 'codEnabled' => true, 'codPincodePrefixes' => ['4'], 'paymentWindowMinutes' => 10],
            'orders' => [
                'buyerCanCancelUntil' => 'PLACED', 'buyerCancelReasons' => ['Second', 'First'], 'staffCancelReasons' => ['Broken'], 'roundTotalToRupee' => false,
            ],
            'retailers' => ['rejectReasons' => ['Shop is closed', 'Not clear']],
            'notifications' => ['smsEnabled' => false, 'whatsappEnabled' => true, 'staffAlertEmails' => ['a@example.com', 'b@example.com']],
            'website' => ['heroProduct' => 'BEST_SELLER_WEEK'],
        ];
    }

    public function testEveryKeyIsSavedAloneAndReadBack(): void
    {
        self::assertSame(array_keys(SettingsService::DEFAULTS), array_keys(self::values()));
        foreach (self::values() as $key => $value) {
            $others = $this->all();
            $answer = $this->change($key, $value);
            self::assertSame([$value, 'Test Staff'], [$answer['value'], $answer['updatedBy']], $key);
            self::assertGreaterThan($others[$key]['updatedAt'], $answer['updatedAt']);
            self::assertSame(array_replace($others, [$key => array_diff_key($answer, ['logoUrl' => 0])]), $this->all(), $key);

            $log = $this->log($key);
            self::assertSame(['settings.updated', 'settings', $this->manager['id']], [$log['action'], $log['entityType'], $log['staffId']]);
            $changed = array_filter($value, fn (mixed $new, string $field) => $new !== $others[$key]['value'][$field], ARRAY_FILTER_USE_BOTH);
            if ($key === 'company') {
                $changed['bank'] = 'hidden'; // the log says only that it changed
            }
            self::assertEquals($changed, $log['after'], $key);
        }
    }

    public function testASaveThatChangesOneFieldLogsOnlyThat(): void
    {
        $this->change('company', self::values()['company']);
        $this->change('company', ['phone' => '99983 20254'] + self::values()['company']); // MySQL has sorted address and bank by now
        $log = $this->log('company');
        self::assertSame([['phone' => '+919000000301'], ['phone' => '+919998320254']], [$log['before'], $log['after']]);
    }

    public function testOlderRecordsGetTheDefaults(): void
    {
        $this->store('company', ['legalName' => 'Old Name', 'address' => ['city' => 'Baroda'], 'bank' => ['name' => 'Old Bank'], 'fax' => '1']);
        $this->store('orders', []);
        $this->db->run("DELETE FROM settings WHERE `key` = 'delivery'");
        $defaults = SettingsService::DEFAULTS;
        $all = $this->all();
        self::assertSame(array_replace($defaults['company'], [
            'legalName' => 'Old Name',
            'address' => array_replace($defaults['company']['address'], ['city' => 'Baroda']),
            'bank' => ['name' => 'Old Bank', 'accountNumber' => '', 'ifsc' => '', 'branch' => ''],
        ]), $all['company']['value']);
        self::assertSame($defaults['orders'], $all['orders']['value']);
        self::assertSame(['value' => $defaults['delivery'], 'updatedAt' => null, 'updatedBy' => null], $all['delivery']);

        self::assertSame($all['delivery']['value'], $this->change('delivery', $all['delivery']['value'])['value']); // the first save adds the row
    }

    #[DataProvider('wrongValues')]
    public function testRefusesWrongValues(string $key, array $changes, array $fields): void
    {
        $before = $this->all();
        $error = $this->refused('VALIDATION_FAILED', 'PUT', "/crm/settings/$key", ['updatedAt' => $before[$key]['updatedAt'], 'value' => $changes + self::values()[$key]]);
        self::assertSame(array_map(fn (string $field) => "value.$field", $fields), array_keys($error['fields']));
        self::assertSame($before, $this->all());
    }

    public static function wrongValues(): array
    {
        $company = self::values()['company'];
        $bank = $company['bank'];

        return [
            'GSTIN with a wrong check digit' => ['company', ['gstin' => '27AAPFU0939F1ZW'], ['gstin']],
            'PAN of someone else' => ['company', ['pan' => 'AAPFU0938F'], ['pan']],
            'GSTIN of another state' => ['company', ['stateCode' => '24'], ['stateCode']],
            'address' => ['company', ['address' => ['city' => '', 'pincode' => '1'] + $company['address']], ['address.city', 'address.pincode']],
            'part of an address' => ['company', ['address' => ['line1' => 'x', 'city' => 'x', 'pincode' => '411001']], ['address.line2']],
            'half a bank' => ['company', ['bank' => ['ifsc' => 'X', 'accountNumber' => '12-34'] + $bank], ['bank.accountNumber', 'bank.ifsc']],
            'unknown fields' => ['company', ['fax' => '1', 'bank' => $bank + ['upi' => 'x']], ['fax', 'bank.upi']],
            'long prefix' => ['invoice', ['prefix' => 'ABCDE'], ['prefix']],
            'display and rates' => ['pricing', ['customerDisplay' => 'NONE', 'allowedGstRatesBp' => [0, 4001, 0]], ['customerDisplay', 'allowedGstRatesBp.1', 'allowedGstRatesBp.2']],
            'no rate' => ['pricing', ['allowedGstRatesBp' => []], ['allowedGstRatesBp']],
            'negative and part of a paisa' => ['delivery', ['flatChargePaise' => -1, 'freeAboveTaxablePaise' => 1.5], ['flatChargePaise', 'freeAboveTaxablePaise']],
            'too much money, wrong pincodes' => [
                'delivery',
                ['flatChargePaise' => 210_000_001, 'serviceablePincodePrefixes' => ['0', '39', '39']],
                ['flatChargePaise', 'serviceablePincodePrefixes.0', 'serviceablePincodePrefixes.2'],
            ],
            'cash on delivery nowhere' => ['payments', ['codPincodePrefixes' => []], ['codPincodePrefixes']],
            'short window, no switch' => ['payments', ['onlineEnabled' => 'yes', 'paymentWindowMinutes' => 9], ['onlineEnabled', 'paymentWindowMinutes']],
            'status and doubles' => [
                'orders',
                ['buyerCanCancelUntil' => 'PACKED', 'buyerCancelReasons' => ['Other', 'Late', ' OTHER '], 'staffCancelReasons' => []],
                ['buyerCanCancelUntil', 'buyerCancelReasons.2', 'staffCancelReasons'],
            ],
            'empty reason' => ['retailers', ['rejectReasons' => ['Fine', ' ']], ['rejectReasons.1']],
            'hero product' => ['website', ['heroProduct' => 'MOST_EXPENSIVE'], ['heroProduct']],
            'emails' => ['notifications', ['staffAlertEmails' => ['A@example.com', 'a@example.com', 'x']], ['staffAlertEmails.2', 'staffAlertEmails.1']],
        ];
    }

    public function testAMissingFieldIsNotTakenAsEmpty(): void
    {
        $value = array_diff_key(self::values()['delivery'], ['serviceablePincodePrefixes' => 0]);
        $error = $this->refused('VALIDATION_FAILED', 'PUT', '/crm/settings/delivery', ['updatedAt' => $this->all()['delivery']['updatedAt'], 'value' => $value]);
        self::assertSame(['value.serviceablePincodePrefixes'], array_keys($error['fields']));
    }

    public function testUnknownKeyWrongEnvelopeAndNoRight(): void
    {
        $this->refused('NOT_FOUND', 'PUT', '/crm/settings/razorpay', ['updatedAt' => null, 'value' => []]);
        self::assertSame(['extra'], array_keys($this->refused('VALIDATION_FAILED', 'PUT', '/crm/settings/invoice', ['updatedAt' => null, 'value' => [], 'extra' => 1])['fields']));
        $clerk = $this->staff(['catalog.view']);
        $this->refused('FORBIDDEN', 'GET', '/crm/settings', staff: $clerk);
        $this->refused('FORBIDDEN', 'PUT', '/crm/settings/invoice', ['updatedAt' => null, 'value' => self::values()['invoice']], $clerk);
    }

    public function testARightThatWasTakenAwayMeanwhileStopsTheSave(): void
    {
        $before = $this->all()['retailers'];
        $actor = $this->app->staffSessions()->find($this->manager['cookies']['sv_staff']); // as the router read it
        $save = fn () => $this->app->settings()->save($actor, new Context('req_test', $this->ip), 'retailers', [
            'updatedAt' => $before['updatedAt'], 'value' => new Input(['rejectReasons' => ['Too late']]),
        ]);
        $right = ['roleId' => $this->manager['roleId'], 'permissionKey' => 'settings.manage'];
        $this->db->run('DELETE FROM role_permissions WHERE roleId = ? AND permissionKey = ?', array_values($right));
        try {
            $save();
            self::fail('saved without the right');
        } catch (AppError $error) {
            self::assertSame('FORBIDDEN', $error->errorCode);
        }
        $this->db->insert('role_permissions', $right);
        self::assertSame($before, $this->all()['retailers']);

        $this->app->staffSessions()->endAll($actor->id);
        $this->expectExceptionMessage('Please log in.');
        $save();
    }

    public function testAnOldVersionIsRefused(): void
    {
        $old = $this->all()['invoice']['updatedAt'];
        $now = $this->change('invoice', self::values()['invoice'])['updatedAt'];
        foreach ([$old, null] as $updatedAt) {
            $error = $this->refused('VERSION_CONFLICT', 'PUT', '/crm/settings/invoice', ['updatedAt' => $updatedAt, 'value' => ['prefix' => 'OLD'] + self::values()['invoice']]);
            self::assertSame($now, $error['updatedAt']);
        }
        self::assertSame('TX', $this->all()['invoice']['value']['prefix']);
    }

    public function testTheLogoIsReplacedSafely(): void
    {
        $company = self::values()['company'];
        $first = $this->file('COMPANY_LOGO');
        self::assertSame("/media/test/$first.webp", $this->change('company', ['logoUploadId' => $first] + $company)['logoUrl']);
        $saved = $this->all();
        $entries = $this->logCount();
        foreach ($this->unusableFiles('COMPANY_LOGO', 'CATEGORY_IMAGE') as $which => $upload) {
            $error = $this->refused('VALIDATION_FAILED', 'PUT', '/crm/settings/company', [
                'updatedAt' => $saved['company']['updatedAt'], 'value' => ['legalName' => 'Other', 'logoUploadId' => $upload] + $company,
            ]);
            self::assertSame(['value.logoUploadId' => 'This file is no longer available. Upload it again.'], $error['fields'], $which);
        }
        $second = $this->file('COMPANY_LOGO');
        $this->refused('VERSION_CONFLICT', 'PUT', '/crm/settings/company', ['updatedAt' => null, 'value' => ['logoUploadId' => $second] + $company]);
        self::assertSame([$saved, $entries, 'ATTACHED', 'TEMP'], [$this->all(), $this->logCount(), $this->uploadStatus($first), $this->uploadStatus($second)]);

        // another key doesn't touch it, and says where it is
        self::assertSame("/media/test/$first.webp", $this->change('invoice', self::values()['invoice'])['logoUrl']);
        $this->change('company', ['logoUploadId' => $first] + $company);
        self::assertSame('ATTACHED', $this->uploadStatus($first));

        self::assertSame("/media/test/$second.webp", $this->change('company', ['logoUploadId' => $second] + $company)['logoUrl']);
        self::assertSame(['TEMP', 'ATTACHED'], [$this->uploadStatus($first), $this->uploadStatus($second)]);
        self::assertNull($this->change('company', $company)['logoUrl']);
        self::assertSame('TEMP', $this->uploadStatus($second));
    }

    public function testANewGstRateReachesProducts(): void
    {
        $category = $this->db->value("SELECT id FROM categories WHERE slug = 'street-lights'");
        $body = $this->productBody($category, fields: ['gstRateBp' => 1200]);
        self::assertSame(['gstRateBp'], array_keys($this->refused('VALIDATION_FAILED', 'POST', '/crm/products', $body)['fields']));

        self::assertSame([500, 1200], $this->change('pricing', ['allowedGstRatesBp' => [1200, 500]] + self::values()['pricing'])['value']['allowedGstRatesBp']);
        self::assertSame(['items' => [500, 1200]], $this->ok('GET', '/crm/gst-rates'));
        $this->ok('POST', '/crm/products', $body);
    }

    public function testNewRejectReasonsReachTheRetailerReview(): void
    {
        $this->change('retailers', self::values()['retailers']);
        $retailer = RetailerTest::addRetailer($this->db);
        $detail = $this->ok('GET', "/crm/retailers/{$retailer['id']}", staff: $this->staff(['customers.view', 'retailers.approve']));
        self::assertSame(['Shop is closed', 'Not clear'], $detail['rejectReasons']);
    }

    /** @return array<string, mixed> */
    private function all(): array
    {
        return $this->ok('GET', '/crm/settings');
    }

    /** @return array<string, mixed> */
    private function change(string $key, array $value): array
    {
        return $this->ok('PUT', "/crm/settings/$key", ['updatedAt' => $this->all()[$key]['updatedAt'], 'value' => $value]);
    }

    private function store(string $key, array $value): void
    {
        $this->db->run('UPDATE settings SET value = ? WHERE `key` = ?', [json_encode((object) $value), $key]);
    }

    /** @return array<string, mixed> the newest entry of a key */
    private function log(string $key): array
    {
        $entries = $this->audit($key);

        return end($entries);
    }

    private function logCount(): int
    {
        return $this->db->value("SELECT COUNT(*) FROM audit_logs WHERE entityType = 'settings'");
    }
}
