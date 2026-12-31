<?php

declare(strict_types=1);

namespace App\Services;

use App\Auth\StaffActor;
use App\Http\AppError;
use App\Support\Clock;
use App\Support\Db;

/** What the CRM reads about vendors (backend.md §8.9). */
final class VendorQueryService
{
    private const RECENT_PURCHASES = 10;
    private const COLUMNS = 'id, name, contactPerson, mobile, email, gstin, addressLine1, city, stateCode, pincode, notes, isActive, updatedAt';

    public function __construct(private readonly Db $db)
    {
    }

    /**
     * @param array{q: ?string, active: ?bool, page: int, pageSize: int} $query
     * @return array{items: list<array<string, mixed>>, page: int, pageSize: int, total: int}
     */
    public function list(StaffActor $actor, array $query): array
    {
        $actor->assertCan('purchases.view');
        [$where, $params] = self::search($query['q']);
        if ($query['active'] !== null) {
            $where .= ' AND isActive = ?';
            $params[] = $query['active'];
        }

        $rows = $this->db->all(
            'SELECT ' . self::COLUMNS . " FROM vendors WHERE $where ORDER BY name, id LIMIT ? OFFSET ?",
            [...$params, $query['pageSize'], ($query['page'] - 1) * $query['pageSize']],
        );

        return [
            'items' => array_map(self::vendor(...), $rows),
            'page' => $query['page'],
            'pageSize' => $query['pageSize'],
            'total' => $this->db->value("SELECT COUNT(*) FROM vendors WHERE $where", $params),
        ];
    }

    /** @return array<string, mixed> */
    public function detail(StaffActor $actor, string $id): array
    {
        $actor->assertCan('purchases.view');
        $vendor = $this->db->one('SELECT ' . self::COLUMNS . ', createdAt FROM vendors WHERE id = ?', [$id]) ?? throw AppError::notFound();
        $purchases = $this->db->all(
            'SELECT id, purchaseNumber, vendorInvoiceNumber, vendorInvoiceDate, status, totalPaise, receivedAt
             FROM purchases WHERE vendorId = ? ORDER BY createdAt DESC, id DESC LIMIT ' . self::RECENT_PURCHASES,
            [$id],
        );

        return self::vendor($vendor) + [
            'purchaseCount' => $this->db->value('SELECT COUNT(*) FROM purchases WHERE vendorId = ?', [$id]),
            'recentPurchases' => array_map(fn (array $row) => ['receivedAt' => Clock::toApi($row['receivedAt'])] + $row, $purchases),
        ];
    }

    /**
     * @param array<string, mixed> $row
     * @return array<string, mixed>
     */
    private static function vendor(array $row): array
    {
        $times = array_map(Clock::toApi(...), array_intersect_key($row, ['createdAt' => 0, 'updatedAt' => 0]));

        return $times + ['isActive' => (bool) $row['isActive']] + $row;
    }

    /**
     * Every word somewhere in the vendor, or the whole text as a mobile number (like CustomerQueryService).
     *
     * @return array{string, list<string>} a condition and its values
     */
    private static function search(?string $q): array
    {
        $words = preg_split('/\s+/u', $q ?? '', flags: PREG_SPLIT_NO_EMPTY) ?: [];
        if ($words === []) {
            return ['1 = 1', []];
        }
        // the number without its +91, or "91" would find everyone
        $where = implode(' AND ', array_fill(0, count($words), "CONCAT_WS(' ', name, contactPerson, SUBSTRING(mobile, 4), email, gstin, city) LIKE ?"));
        $params = array_map(fn (string $word) => '%' . addcslashes($word, '%_\\') . '%', $words);

        // 99983 20254, 099983-20254, +91 99983 20254, or only a part of it
        if (preg_match('/^\+?[0-9\s().-]+$/u', (string) $q)) {
            $digits = preg_replace('/^(\+91|0*91(?=[0-9]{10}$)|0+)/', '', (string) preg_replace('/[^0-9+]/', '', (string) $q));
            if ($digits !== '') {
                $where = "($where) OR SUBSTRING(mobile, 4) LIKE ?";
                $params[] = "%$digits%";
            }
        }

        return ["($where)", $params];
    }
}
