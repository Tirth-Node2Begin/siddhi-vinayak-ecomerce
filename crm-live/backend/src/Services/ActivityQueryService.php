<?php

declare(strict_types=1);

namespace App\Services;

use App\Auth\StaffActor;
use App\Support\Clock;
use App\Support\Db;

/** The activity log as the CRM shows it (backend.md §7.13). There is no way to change or remove an entry. */
final class ActivityQueryService
{
    /**
     * Type of record => table, its name for people, the right to open it, and whether its name and what
     * changed are only for people with that right.
     */
    public const RECORDS = [
        'product' => ['products', 'name', 'catalog.view', false],
        'product_variant' => ['product_variants', 'sku', 'catalog.view', false],
        'category' => ['categories', 'name', 'catalog.view', false],
        'brand' => ['brands', 'name', 'catalog.view', false],
        'vendor' => ['vendors', 'name', 'purchases.view', true],
        'purchase' => ['purchases', 'purchaseNumber', 'purchases.view', true],
        'order' => ['orders', 'orderNumber', 'orders.view', true],
        'enquiry' => ['enquiries', 'enquiryNumber', 'enquiries.view', true],
        'retailer_profile' => ['retailer_profiles', 'businessName', 'customers.view', true],
        'staff' => ['staff', 'name', 'staff.manage', false],
        'role' => ['roles', 'name', 'staff.manage', false],
        'settings' => [null, null, 'settings.manage', false],
    ];

    /** Bank details and tax numbers: that they changed is enough, the record itself has them. */
    private const NEVER = ['bank', 'accountNumber', 'ifsc', 'gstin', 'pan'];
    /** Fields with a right of their own, whatever the record is */
    private const NEEDS = [
        'costPricePaise' => 'cost_price.view',
        'staffAlertEmails' => 'settings.manage',
    ];
    /** What staff have in their account */
    private const CONTACT = ['email', 'mobile'];

    /** Fields that hold an ID, and where its name is */
    private const NAMES = [
        'brandId' => ['brands', 'name'],
        'categoryId' => ['categories', 'name'],
        'parentId' => ['categories', 'name'],
        'vendorId' => ['vendors', 'name'],
        'variantId' => ['product_variants', 'sku'],
        'assignedToId' => ['staff', 'name'],
    ];

    public function __construct(private readonly Db $db)
    {
    }

    /**
     * @param array{q: ?string, staffId: ?string, entityType: ?string, entityId: ?string, action: ?string, from: ?string, to: ?string, page: int, pageSize: int} $query
     * @return array<string, mixed>
     */
    public function list(StaffActor $actor, array $query): array
    {
        $actor->assertCan('activity.view');
        [$where, $params] = self::search($actor, $query['q']);
        foreach (['staffId', 'entityType', 'entityId', 'action'] as $column) {
            if ($query[$column] !== null) {
                $where .= " AND a.$column = ?";
                $params[] = $query[$column];
            }
        }
        if ($query['from'] !== null) {
            $where .= ' AND a.createdAt >= ?';
            $params[] = Clock::istDay($query['from']);
        }
        if ($query['to'] !== null) {
            $where .= ' AND a.createdAt < ?';
            $params[] = Clock::istDay($query['to'])->modify('+1 day');
        }

        $rows = $this->db->all(
            // IDs grow with the time, so entries of the same moment keep their order from page to page
            "SELECT a.id, a.actorType, a.staffId, a.userId, a.action, a.entityType, a.entityId, a.`before`, a.`after`, a.createdAt,
                    s.name AS staffName, u.name AS userName
               FROM audit_logs a LEFT JOIN staff s ON s.id = a.staffId LEFT JOIN users u ON u.id = a.userId
              WHERE $where ORDER BY a.createdAt DESC, a.id DESC LIMIT ? OFFSET ?",
            [...$params, $query['pageSize'], ($query['page'] - 1) * $query['pageSize']],
        );
        foreach ($rows as &$row) {
            $row['before'] = self::values($row['before']);
            $row['after'] = self::values($row['after']);
        }
        unset($row);
        $records = $this->records($rows);
        $names = $this->names($rows);

        return [
            'items' => array_map(fn (array $row) => [
                'id' => $row['id'],
                'createdAt' => Clock::toApi($row['createdAt']),
                'actor' => match ($row['actorType']) {
                    'STAFF' => ['type' => 'STAFF', 'id' => $row['staffId'], 'name' => $row['staffName']],
                    'USER' => ['type' => 'USER', 'id' => null, 'name' => $actor->can('customers.view') ? $row['userName'] : null],
                    default => ['type' => 'SYSTEM', 'id' => null, 'name' => null],
                },
                'action' => $row['action'],
                'record' => self::record($actor, $row, $records),
                'changes' => self::changes($actor, $row, $names),
            ], $rows),
            'page' => $query['page'],
            'pageSize' => $query['pageSize'],
            'total' => $this->db->value("SELECT COUNT(*) FROM audit_logs a LEFT JOIN staff s ON s.id = a.staffId WHERE $where", $params),
            // for the filter: this role may not be allowed to ask for the staff themselves
            'staff' => $this->db->all('SELECT id, name FROM staff ORDER BY name, id'),
        ];
    }

    /**
     * Every word in the action, the name of who did it, or the name of the record, as far as this person may see that name.
     *
     * @return array{string, list<string>}
     */
    private static function search(StaffActor $actor, ?string $q): array
    {
        $options = ['s.name LIKE ?', "REPLACE(REPLACE(a.action, '.', ' '), '_', ' ') LIKE ?"];
        foreach (self::RECORDS as $type => [$table, $name, $permission, $private]) {
            if ($table !== null && (!$private || $actor->can($permission))) {
                $options[] = "(a.entityType = '$type' AND a.entityId IN (SELECT id FROM $table WHERE $name LIKE ?))";
            }
        }
        $where = '1 = 1';
        $params = [];
        foreach (preg_split('/\s+/u', $q ?? '', flags: PREG_SPLIT_NO_EMPTY) ?: [] as $word) {
            $where .= ' AND (' . implode(' OR ', $options) . ')';
            array_push($params, ...array_fill(0, count($options), '%' . addcslashes($word, '%_\\') . '%'));
        }

        return [$where, $params];
    }

    /** @return array<string, mixed>|null */
    private static function values(?string $json): ?array
    {
        $values = $json === null ? null : json_decode($json, true);

        return is_array($values) ? AuditService::withoutCredentials($values) : null;
    }

    /**
     * The names of the records as they are now.
     *
     * @param list<array<string, mixed>> $rows
     * @return array<string, array<string, array{label: string, openId: string}>> type => ID => record
     */
    private function records(array $rows): array
    {
        $ids = [];
        foreach ($rows as $row) {
            $ids[$row['entityType']][$row['entityId']] = true;
        }
        $records = [];
        foreach ($ids as $type => $some) {
            [$table, $name] = self::RECORDS[$type] ?? [null, null];
            if ($table !== null) {
                $open = $type === 'product_variant' ? 'productId' : 'id';
                $found = $this->byId("id, $name AS label, $open AS openId", $table, array_keys($some));
                $records[$type] = array_column($found, null, 'id');
            }
        }

        return $records;
    }

    /**
     * @param array<string, mixed> $row
     * @param array<string, array<string, array{label: string, openId: string}>> $records
     * @return array{type: string, id: string, label: string|null, openId: string|null}
     */
    private static function record(StaffActor $actor, array $row, array $records): array
    {
        ['entityType' => $type, 'entityId' => $id] = $row;
        [$table, $name, $permission, $private] = self::RECORDS[$type] ?? [null, null, null, true];
        $may = $permission !== null && $actor->can($permission);
        if ($type === 'settings') {
            return ['type' => $type, 'id' => $id, 'label' => $id, 'openId' => $may ? $id : null];
        }
        $record = $records[$type][$id] ?? null;
        // a deleted one had its name in this entry at best
        $label = $record['label'] ?? $row['after'][$name ?? ''] ?? $row['before'][$name ?? ''] ?? null;

        return [
            'type' => $type,
            'id' => $id,
            'label' => ($may || !$private) && is_string($label) ? $label : null,
            'openId' => $may && $record !== null ? $record['openId'] : null,
        ];
    }

    /**
     * @param array<string, mixed> $row
     * @param array<string, array<string, string>> $names
     * @return list<array{field: string, before: mixed, after: mixed, hidden: bool}>
     */
    private static function changes(StaffActor $actor, array $row, array $names): array
    {
        [, , $permission, $private] = self::RECORDS[$row['entityType']] ?? [null, null, null, true];
        $may = $permission !== null && $actor->can($permission);
        // an address is shown line by line
        $before = self::flat($row['before'] ?? []);
        $after = self::flat($row['after'] ?? []);

        $changes = [];
        foreach (array_keys($before + $after) as $field) {
            $old = $before[$field] ?? null;
            $new = $after[$field] ?? null;
            // the same: empty in a new record, or another line of an address. AuditService writes changed bank details like this
            if ($old === $new && $new !== AuditService::HIDDEN) {
                continue;
            }
            $path = explode('.', $field);
            $needs = self::NEEDS[end($path)] ?? null;
            $hidden = array_intersect($path, self::NEVER) !== []
                || ($private && !$may)
                || ($needs !== null && !$actor->can($needs))
                || ($row['entityType'] === 'staff' && !$may && in_array($field, self::CONTACT, true));
            $changes[] = [
                'field' => $field,
                'before' => $hidden ? null : self::shown($field, $old, $names),
                'after' => $hidden ? null : self::shown($field, $new, $names),
                'hidden' => $hidden,
            ];
        }

        return $changes;
    }

    /**
     * ['address' => ['city' => 'Surat']] becomes ['address.city' => 'Surat']. Lists stay lists.
     *
     * @param array<string, mixed> $values
     * @return array<string, mixed>
     */
    private static function flat(array $values, string $path = ''): array
    {
        $flat = [];
        foreach ($values as $key => $value) {
            $flat += is_array($value) && !array_is_list($value) ? self::flat($value, "$path$key.") : ["$path$key" => $value];
        }

        return $flat;
    }

    /**
     * Names in place of IDs, and one line of text for each part of a list.
     *
     * @param array<string, array<string, string>> $names
     */
    private static function shown(string $field, mixed $value, array $names): mixed
    {
        if ($value === null) {
            return null;
        }
        if (isset(self::NAMES[$field]) && is_string($value)) {
            return $names[$field][$value] ?? 'Removed';
        }
        if (!is_array($value)) {
            return $value;
        }

        // photos have nothing to read, and a cost is never in here: the purchase shows it
        return $field === 'images' ? count($value) : array_map(fn (mixed $part) => match (true) {
            !is_array($part) => $part,
            isset($part['variantId']) => ($names['variantId'][$part['variantId']] ?? 'Removed') . ' × ' . ($part['quantity'] ?? '?'),
            isset($part['name']) => $part['name'] . ': ' . ($part['value'] ?? ''),
            default => '…',
        }, $value);
    }

    /**
     * @param list<array<string, mixed>> $rows
     * @return array<string, array<string, string>> field => ID => name
     */
    private function names(array $rows): array
    {
        $ids = [];
        foreach ($rows as $row) {
            foreach ([$row['before'] ?? [], $row['after'] ?? []] as $values) {
                foreach (self::NAMES as $field => $_) {
                    $found = $field === 'variantId' ? array_column(is_array($values['items'] ?? null) ? $values['items'] : [], 'variantId') : [$values[$field] ?? null];
                    foreach (array_filter($found, is_string(...)) as $id) {
                        $ids[$field][$id] = true;
                    }
                }
            }
        }

        return array_map(
            fn (string $field) => array_column($this->byId('id, ' . self::NAMES[$field][1] . ' AS label', self::NAMES[$field][0], array_keys($ids[$field])), 'label', 'id'),
            array_combine(array_keys($ids), array_keys($ids)),
        );
    }

    /**
     * @param non-empty-list<string> $ids
     * @return list<array<string, mixed>>
     */
    private function byId(string $columns, string $table, array $ids): array
    {
        return $this->db->all("SELECT $columns FROM $table WHERE id IN (" . implode(', ', array_fill(0, count($ids), '?')) . ')', $ids);
    }
}
