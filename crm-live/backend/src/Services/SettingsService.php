<?php

declare(strict_types=1);

namespace App\Services;

use App\Auth\StaffActor;
use App\Auth\StaffSessions;
use App\Http\AppError;
use App\Http\Context;
use App\Support\Clock;
use App\Support\Db;
use App\Validators\Input;
use App\Validators\SettingRules;

/** The shop's settings (backend.md §7.14). */
final class SettingsService
{
    /** Also the starting values that seed.php saves. */
    public const DEFAULTS = [
        'company' => [
            'legalName' => 'Siddhi Vinayak Power Solutions Pvt. Ltd.',
            'gstin' => null, // from the client; no order can be dispatched before it is filled in
            'pan' => null,
            'stateCode' => '24',
            'address' => [
                'line1' => 'Shop No. 7, First Floor, Shreeji Aastha Complex',
                'line2' => 'Palsana–Bardoli Road, Palsana',
                'city' => 'Surat',
                'pincode' => '394315',
            ],
            'phone' => '+919998320254',
            'whatsapp' => '+919998320254',
            'email' => 'info@siddhivinayak.cloud',
            'bank' => null,
            'logoUploadId' => null,
        ],
        'invoice' => ['prefix' => 'SV', 'footerNote' => '', 'terms' => ''],
        'pricing' => ['customerDisplay' => 'INCL_GST', 'retailerDisplay' => 'PLUS_GST', 'allowedGstRatesBp' => [0, 500, 1800, 4000]],
        'delivery' => ['flatChargePaise' => 0, 'freeAboveTaxablePaise' => 0, 'gstRateBp' => 1800, 'serviceablePincodePrefixes' => []],
        'payments' => ['onlineEnabled' => true, 'codEnabled' => false, 'codPincodePrefixes' => ['394', '395'], 'paymentWindowMinutes' => 30],
        'orders' => [
            'buyerCanCancelUntil' => 'CONFIRMED',
            'buyerCancelReasons' => ['Ordered by mistake', 'Found a better price', 'Delivery takes too long', 'Other'],
            'staffCancelReasons' => ['Item not available', 'Buyer asked to cancel', "Can't deliver to this address", 'Other'],
            'roundTotalToRupee' => true,
        ],
        'retailers' => [
            'rejectReasons' => [
                'GST certificate is not clear',
                'PAN does not match GSTIN',
                'Shop photo is not clear',
                'Business address does not match the GST certificate',
            ],
        ],
        'notifications' => ['smsEnabled' => true, 'whatsappEnabled' => false, 'staffAlertEmails' => []],
        'website' => ['heroProduct' => 'NEWEST'],
    ];

    /** company.bank once it is filled in */
    public const BANK = ['name' => '', 'accountNumber' => '', 'ifsc' => '', 'branch' => ''];

    private readonly CatalogueRecords $records;

    public function __construct(private readonly Db $db, private readonly StaffSessions $sessions, private readonly AuditService $audit)
    {
        $this->records = new CatalogueRecords($db);
    }

    /** @return array<string, mixed> every key with its value, when and by whom it was saved, and logoUrl */
    public function all(StaffActor $actor): array
    {
        $actor->assertCan('settings.manage');
        $rows = array_column($this->db->all(
            'SELECT s.`key`, s.value, s.updatedAt, st.name AS updatedBy FROM settings s LEFT JOIN staff st ON st.id = s.updatedById',
        ), null, 'key');
        $settings = [];
        foreach (array_keys(self::DEFAULTS) as $key) {
            $settings[$key] = [
                'value' => self::value($key, $rows[$key]['value'] ?? null),
                'updatedAt' => Clock::toApi($rows[$key]['updatedAt'] ?? null),
                'updatedBy' => $rows[$key]['updatedBy'] ?? null,
            ];
        }

        return $settings + ['logoUrl' => $this->logoUrl($settings['company']['value']['logoUploadId'])];
    }

    /**
     * @param array{updatedAt: string|null, value: Input} $body from SettingValidator
     * @return array<string, mixed> the key as in all(), and logoUrl
     */
    public function save(StaffActor $actor, Context $ctx, string $key, array $body): array
    {
        $actor->assertCan('settings.manage');
        if (!isset(self::DEFAULTS[$key])) {
            throw AppError::notFound();
        }
        $value = SettingRules::read($key, $body['value']);
        $body['value']->check();

        return $this->db->transaction(function () use ($actor, $ctx, $key, $value, $body): array {
            $row = $this->db->one('SELECT value, updatedAt FROM settings WHERE `key` = ? FOR UPDATE', [$key]);
            $savedAt = Clock::toApi($row['updatedAt'] ?? null);
            if ($body['updatedAt'] !== $savedAt) {
                throw new AppError('VERSION_CONFLICT', 'These settings have changed since you opened them. Load the latest version and try again.', ['updatedAt' => $savedAt]);
            }
            $before = self::value($key, $row['value'] ?? null);
            if ($key === 'company' && $value['logoUploadId'] !== $before['logoUploadId']) {
                if ($value['logoUploadId'] !== null && !$this->records->attach($actor, $value['logoUploadId'], 'COMPANY_LOGO')) {
                    throw AppError::fields(['value.logoUploadId' => 'This file is no longer available. Upload it again.']);
                }
                $this->records->release(array_filter([$before['logoUploadId']]));
            }

            $updatedAt = $row === null ? Clock::now() : CatalogueRecords::nextUpdatedAt($row['updatedAt']);
            $json = json_encode($value, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
            if ($row === null) {
                $this->db->insert('settings', ['key' => $key, 'value' => $json, 'updatedById' => $actor->id, 'updatedAt' => $updatedAt]);
            } else {
                $this->db->run('UPDATE settings SET value = ?, updatedById = ?, updatedAt = ? WHERE `key` = ?', [$json, $actor->id, $updatedAt, $key]);
            }
            // after the write, which waits for a change to this staff member that is being saved: bank details are in here
            ($this->sessions->reload($actor) ?? throw new AppError('UNAUTHENTICATED', 'Please log in.'))->assertCan('settings.manage');
            $this->audit->write($actor, $ctx, 'settings.updated', 'settings', $key, $before, $value);

            return [
                'value' => $value,
                'updatedAt' => Clock::toApi(Clock::forDb($updatedAt)),
                'updatedBy' => $actor->name,
                'logoUrl' => $this->logoUrl($key === 'company' ? $value['logoUploadId'] : self::read($this->db, 'company')['logoUploadId']),
            ];
        });
    }

    /**
     * The saved value laid over the defaults, field by field: a field that a later version adds isn't in it yet.
     *
     * @param key-of<self::DEFAULTS> $key
     * @return array<string, mixed>
     */
    public static function read(Db $db, string $key): array
    {
        return self::value($key, $db->value('SELECT value FROM settings WHERE `key` = ?', [$key]));
    }

    /** @return array<string, mixed> */
    private static function value(string $key, ?string $json): array
    {
        $saved = json_decode((string) $json, true);
        $value = self::over(self::DEFAULTS[$key], is_array($saved) ? $saved : []);
        if (is_array($value['bank'] ?? null)) {
            $value['bank'] = self::over(self::BANK, $value['bank']);
        }

        return $value;
    }

    /**
     * Fields that no longer exist are left out. The order is that of the defaults: MySQL sorts the fields its own way,
     * and the activity log would take that for a change.
     *
     * @param array<string, mixed> $defaults
     * @param array<string, mixed> $saved
     * @return array<string, mixed>
     */
    private static function over(array $defaults, array $saved): array
    {
        foreach ($defaults as $field => $default) {
            if (!array_key_exists($field, $saved)) {
                continue;
            }
            if (is_array($default) && !array_is_list($default)) {
                $defaults[$field] = self::over($default, is_array($saved[$field]) ? $saved[$field] : []);
            } else {
                $defaults[$field] = $saved[$field];
            }
        }

        return $defaults;
    }

    private function logoUrl(?string $uploadId): ?string
    {
        $storageKey = $uploadId === null ? null : $this->db->value('SELECT storageKey FROM uploads WHERE id = ?', [$uploadId]);

        return $storageKey === null ? null : "/media/$storageKey";
    }
}
