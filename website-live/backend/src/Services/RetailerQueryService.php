<?php

declare(strict_types=1);

namespace App\Services;

use App\Auth\StaffActor;
use App\Http\AppError;
use App\Support\Clock;
use App\Support\Db;
use App\Support\Gstin;

/** What the CRM reads about retailer applications (backend.md §8.11). The ID is always retailer_profiles.id. */
final class RetailerQueryService
{
    private const REQUIRED_DOCUMENTS = ['GST_CERTIFICATE', 'PAN_CARD', 'SHOP_PHOTO'];

    public function __construct(private readonly Db $db)
    {
    }

    /**
     * Who waits longest comes first; after the waiting ones the latest application first.
     *
     * @param array{q: ?string, status: ?string, city: ?string, from: ?string, to: ?string, page: int, pageSize: int} $query
     * @return array{items: list<array<string, mixed>>, cities: list<string>, page: int, pageSize: int, total: int}
     */
    public function list(StaffActor $actor, array $query): array
    {
        $actor->assertCan('customers.view');
        [$where, $params] = CustomerQueryService::search($query['q']);
        if ($query['status'] !== null) {
            $where .= ' AND p.status = ?';
            $params[] = $query['status'];
        }
        if ($query['city'] !== null) {
            $where .= ' AND p.city = ?';
            $params[] = $query['city'];
        }
        if ($query['from'] !== null) {
            $where .= ' AND p.submittedAt >= ?';
            $params[] = Clock::istDay($query['from']);
        }
        if ($query['to'] !== null) {
            $where .= ' AND p.submittedAt < ?';
            $params[] = Clock::istDay($query['to'])->modify('+1 day');
        }
        $from = "FROM retailer_profiles p JOIN users u ON u.id = p.userId WHERE $where";

        $rows = $this->db->all(
            "SELECT p.id, p.userId, p.businessName, u.name AS contactName, u.mobile, p.city, p.stateCode, p.pan, p.status, p.submittedAt
             $from ORDER BY p.status <> 'PENDING', IF(p.status = 'PENDING', p.submittedAt, NULL), p.submittedAt DESC, p.id
             LIMIT ? OFFSET ?",
            [...$params, $query['pageSize'], ($query['page'] - 1) * $query['pageSize']],
        );

        return [
            'items' => array_map(fn (array $row) => [
                'id' => $row['id'],
                'userId' => $row['userId'],
                'businessName' => $row['businessName'],
                'contactName' => $row['contactName'],
                'mobile' => $row['mobile'],
                'city' => $row['city'],
                'stateCode' => $row['stateCode'],
                'panMasked' => substr($row['pan'], 0, 5) . '****' . substr($row['pan'], -1),
                'status' => $row['status'],
                'submittedAt' => Clock::toApi($row['submittedAt']),
            ], $rows),
            'cities' => array_column($this->db->all("SELECT DISTINCT city FROM retailer_profiles WHERE city <> '' ORDER BY city"), 'city'),
            'page' => $query['page'],
            'pageSize' => $query['pageSize'],
            'total' => $this->db->value("SELECT COUNT(*) $from", $params),
        ];
    }

    /** @return array<string, mixed> */
    public function detail(StaffActor $actor, string $id): array
    {
        $actor->assertCan('customers.view');
        $row = $this->db->one(
            'SELECT p.*, u.name, u.mobile, u.mobileVerifiedAt, u.email, u.status AS accountStatus
             FROM retailer_profiles p JOIN users u ON u.id = p.userId WHERE p.id = ?',
            [$id],
        ) ?? throw AppError::notFound();
        $documents = self::documents($this->db, $id);
        $history = $this->db->all(
            'SELECT e.id, e.fromStatus, e.toStatus, e.reason, s.name AS actorName, e.createdAt
             FROM retailer_review_events e LEFT JOIN staff s ON s.id = e.staffId
             WHERE e.retailerProfileId = ? ORDER BY e.createdAt, e.id',
            [$id],
        );

        return [
            'id' => $row['id'],
            'userId' => $row['userId'],
            'businessName' => $row['businessName'],
            'businessType' => $row['businessType'],
            'contactName' => $row['name'],
            'mobile' => $row['mobile'],
            'mobileVerifiedAt' => Clock::toApi($row['mobileVerifiedAt']),
            'email' => $row['email'],
            'accountStatus' => $row['accountStatus'],
            'gstin' => $row['gstin'],
            'pan' => $row['pan'],
            'address' => [
                'line1' => $row['addressLine1'], 'line2' => $row['addressLine2'], 'city' => $row['city'],
                'stateCode' => $row['stateCode'], 'pincode' => $row['pincode'],
            ],
            'status' => $row['status'],
            'submittedAt' => Clock::toApi($row['submittedAt']),
            'submissionCount' => $row['submissionCount'],
            'updatedAt' => Clock::toApi($row['updatedAt']),
            'checks' => self::checks($row['gstin'], $row['pan'], $row['stateCode']),
            'documents' => array_map(fn (array $document) => ['uploadedAt' => Clock::toApi($document['uploadedAt'])] + $document, $documents),
            'missingDocuments' => self::missing($documents),
            'history' => array_map(fn (array $event) => ['createdAt' => Clock::toApi($event['createdAt'])] + $event, $history),
            ...($actor->can('retailers.approve') ? ['rejectReasons' => $this->rejectReasons()] : []),
        ];
    }

    /** @return list<array<string, mixed>> the ones in use, at most one of each kind */
    public static function documents(Db $db, string $profileId): array
    {
        return $db->all(
            "SELECT d.uploadId, d.kind, u.originalName AS name, u.mimeType, u.sizeBytes, u.createdAt AS uploadedAt
             FROM retailer_documents d JOIN uploads u ON u.id = d.uploadId
             WHERE d.retailerProfileId = ? AND d.supersededAt IS NULL AND u.status = 'ATTACHED' AND (u.expiresAt IS NULL OR u.expiresAt > ?)
             ORDER BY d.kind",
            [$profileId, Clock::now()],
        );
    }

    /**
     * @param list<array<string, mixed>> $documents from documents()
     * @return list<string> the required kinds that aren't there
     */
    public static function missing(array $documents): array
    {
        return array_values(array_diff(self::REQUIRED_DOCUMENTS, array_column($documents, 'kind')));
    }

    /** @return array<string, bool|string> */
    private static function checks(string $gstin, string $pan, string $stateCode): array
    {
        $first14 = substr($gstin, 0, 14);
        $checkDigit = Gstin::checkDigit($first14);

        return [
            // with the right check digit put in, only the format and the state code can be wrong
            'gstinFormat' => Gstin::isValid($first14 . $checkDigit),
            'gstinCheckDigit' => substr($gstin, 14) === $checkDigit,
            'panMatches' => Gstin::pan($gstin) === $pan,
            'stateMatches' => substr($gstin, 0, 2) === $stateCode,
            'gstinStateCode' => substr($gstin, 0, 2),
        ];
    }

    /** @return list<string> */
    private function rejectReasons(): array
    {
        return SettingsService::read($this->db, 'retailers')['rejectReasons'];
    }
}
