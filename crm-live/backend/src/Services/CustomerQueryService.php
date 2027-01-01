<?php

declare(strict_types=1);

namespace App\Services;

use App\Auth\StaffActor;
use App\Http\AppError;
use App\Support\Clock;
use App\Support\Db;

/** What the CRM reads about buyers (backend.md §8.11). The ID is always users.id. */
final class CustomerQueryService
{
    private const ORDERS_PER_PAGE = 25;
    private const SORTS = [
        'createdAt:desc' => 'u.createdAt DESC, u.id DESC',
        'createdAt:asc' => 'u.createdAt, u.id',
        'name:asc' => 'u.name, u.id',
        'name:desc' => 'u.name DESC, u.id DESC',
        'orderCount:desc' => 'orderCount DESC, u.id DESC',
        'orderCount:asc' => 'orderCount, u.id',
    ];

    public function __construct(private readonly Db $db)
    {
    }

    /**
     * @param array{q: ?string, type: ?string, city: ?string, from: ?string, to: ?string, minOrders: ?int, maxOrders: ?int, sort: string, page: int, pageSize: int} $query
     * @return array{items: list<array<string, mixed>>, cities: list<string>, maxOrderCount: int, page: int, pageSize: int, total: int}
     */
    public function list(StaffActor $actor, array $query): array
    {
        $actor->assertCan('customers.view');
        [$where, $params] = self::search($query['q']);
        if ($query['type'] !== null) {
            $where .= ' AND u.type = ?';
            $params[] = $query['type'];
        }
        $buyers = 'FROM users u LEFT JOIN retailer_profiles p ON p.userId = u.id
                   LEFT JOIN addresses a ON a.userId = u.id AND a.defaultFlag = 1';
        $city = 'COALESCE(a.city, p.city)';
        if ($query['city'] !== null) {
            $where .= " AND $city = ?";
            $params[] = $query['city'];
        }
        if ($query['from'] !== null) {
            $where .= ' AND u.createdAt >= ?';
            $params[] = Clock::istDay($query['from']);
        }
        if ($query['to'] !== null) {
            $where .= ' AND u.createdAt < ?';
            $params[] = Clock::istDay($query['to'])->modify('+1 day');
        }
        $orderCount = '(SELECT COUNT(*) FROM orders o WHERE o.userId = u.id)';
        if ($query['minOrders'] !== null) {
            $where .= " AND $orderCount >= ?";
            $params[] = $query['minOrders'];
        }
        if ($query['maxOrders'] !== null) {
            $where .= " AND $orderCount <= ?";
            $params[] = $query['maxOrders'];
        }
        $from = "$buyers WHERE $where";

        $rows = $this->db->all(
            "SELECT u.id, u.type, u.name, p.businessName, u.mobile, u.email,
                $city AS city,
                u.status AS accountStatus, p.status AS retailerStatus, u.createdAt,
                $orderCount AS orderCount
             $from ORDER BY " . self::SORTS[$query['sort']] . ' LIMIT ? OFFSET ?',
            [...$params, $query['pageSize'], ($query['page'] - 1) * $query['pageSize']],
        );

        return [
            'items' => array_map(fn (array $row) => ['createdAt' => Clock::toApi($row['createdAt'])] + $row, $rows),
            'cities' => array_column($this->db->all("SELECT DISTINCT $city AS city $buyers WHERE $city <> '' ORDER BY city"), 'city'),
            'maxOrderCount' => (int) $this->db->value('SELECT MAX(n) FROM (SELECT COUNT(*) AS n FROM orders GROUP BY userId) counts'),
            'page' => $query['page'],
            'pageSize' => $query['pageSize'],
            'total' => $this->db->value("SELECT COUNT(*) $from", $params),
        ];
    }

    /** @return array<string, mixed> */
    public function detail(StaffActor $actor, string $id, int $ordersPage): array
    {
        $actor->assertCan('customers.view');
        $user = $this->db->one(
            'SELECT u.id, u.type, u.name, u.email, u.emailVerifiedAt, u.mobile, u.mobileVerifiedAt, u.status, u.createdAt,
                p.id AS profileId, p.businessName, p.status AS retailerStatus, p.submittedAt
             FROM users u LEFT JOIN retailer_profiles p ON p.userId = u.id WHERE u.id = ?',
            [$id],
        ) ?? throw AppError::notFound();
        $addresses = $this->db->all(
            'SELECT id, label, contactName, mobile, line1, line2, landmark, city, stateCode, pincode, isDefault
             FROM addresses WHERE userId = ? ORDER BY isDefault DESC, createdAt, id',
            [$id],
        );
        $orderCount = $this->db->value('SELECT COUNT(*) FROM orders WHERE userId = ?', [$id]);

        return [
            'id' => $user['id'],
            'type' => $user['type'],
            'name' => $user['name'],
            'email' => $user['email'],
            'emailVerifiedAt' => Clock::toApi($user['emailVerifiedAt']),
            'mobile' => $user['mobile'],
            'mobileVerifiedAt' => Clock::toApi($user['mobileVerifiedAt']),
            'accountStatus' => $user['status'],
            'createdAt' => Clock::toApi($user['createdAt']),
            'retailer' => $user['profileId'] === null ? null : [
                'profileId' => $user['profileId'],
                'businessName' => $user['businessName'],
                'status' => $user['retailerStatus'],
                'submittedAt' => Clock::toApi($user['submittedAt']),
            ],
            'addresses' => array_map(fn (array $row) => ['isDefault' => (bool) $row['isDefault']] + $row, $addresses),
            'orderCount' => $orderCount,
            ...($actor->can('orders.view') ? ['orders' => $this->orders($id, $ordersPage, $orderCount)] : []),
        ];
    }

    /** @return array{items: list<array<string, mixed>>, page: int, pageSize: int, total: int} */
    private function orders(string $userId, int $page, int $total): array
    {
        $rows = $this->db->all(
            'SELECT id, orderNumber, createdAt, status, paymentStatus, totalPaise
             FROM orders WHERE userId = ? ORDER BY createdAt DESC, id DESC LIMIT ? OFFSET ?',
            [$userId, self::ORDERS_PER_PAGE, ($page - 1) * self::ORDERS_PER_PAGE],
        );

        return [
            'items' => array_map(fn (array $row) => ['createdAt' => Clock::toApi($row['createdAt'])] + $row, $rows),
            'page' => $page,
            'pageSize' => self::ORDERS_PER_PAGE,
            'total' => $total,
        ];
    }

    /**
     * The search of both lists: every word in the name, business name or email, or the whole text as a mobile number.
     *
     * @return array{string, list<string>} a condition on users u and retailer_profiles p, and its values
     */
    public static function search(?string $q): array
    {
        $words = preg_split('/\s+/u', $q ?? '', flags: PREG_SPLIT_NO_EMPTY) ?: [];
        if ($words === []) {
            return ['1 = 1', []];
        }
        $where = implode(' AND ', array_fill(0, count($words), "CONCAT_WS(' ', u.name, p.businessName, u.email) LIKE ?"));
        $params = array_map(fn (string $word) => '%' . addcslashes($word, '%_\\') . '%', $words);

        // 99983 20254, 099983-20254, +91 99983 20254, or only a part of it
        if (preg_match('/^\+?[0-9\s().-]+$/u', (string) $q)) {
            $digits = preg_replace('/^(\+91|0*91(?=[0-9]{10}$)|0+)/', '', (string) preg_replace('/[^0-9+]/', '', (string) $q));
            if ($digits !== '') {
                // without its +91, or "91" would find everyone
                $where = "($where) OR SUBSTRING(u.mobile, 4) LIKE ?";
                $params[] = "%$digits%";
            }
        }

        return ["($where)", $params];
    }
}
