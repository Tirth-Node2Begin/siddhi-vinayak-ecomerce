<?php

declare(strict_types=1);

namespace App\Services;

use App\Auth\StaffActor;
use App\Http\Context;
use App\Support\Clock;
use App\Support\Db;
use App\Support\Uuid;

/** Writes the activity log (backend.md §7.13). Rows can never be changed or removed: the database refuses it. */
final class AuditService
{
    public const HIDDEN = 'hidden';

    public function __construct(private readonly Db $db)
    {
    }

    /** Strip credential fields before comparing snapshots or writing the append-only log. Reading strips them again. */
    public static function withoutCredentials(?array $values): ?array
    {
        if ($values === null) {
            return null;
        }
        foreach ($values as $key => $value) {
            if (preg_match('/password|secret|token|^otp(_?(hash|code))?$|api_?key|^db_?pass$|^authorization$|^cookie$/i', (string) $key)) {
                unset($values[$key]);
            } elseif (is_array($value)) {
                $values[$key] = self::withoutCredentials($value);
            }
        }

        return $values;
    }

    /**
     * Call it inside the transaction of the change, so the change and its record are saved together.
     *
     * @param StaffActor|null $actor null = the system
     * @param Context|null $ctx null = not from a web request
     * @param array<string, mixed>|null $before
     * @param array<string, mixed>|null $after
     */
    public function write(
        ?StaffActor $actor,
        ?Context $ctx,
        string $action,
        string $entityType,
        string $entityId,
        ?array $before = null,
        ?array $after = null,
    ): void {
        if (!$this->db->inTransaction()) {
            throw new \LogicException("$action must be logged in the transaction that makes the change.");
        }
        $before = self::withoutCredentials($before);
        $after = self::withoutCredentials($after);
        if ($before !== null && $after !== null) {
            [$before, $after] = self::changed($before, $after);
        }
        // the log can never be cleaned up, so of bank details it keeps only that they were there
        foreach ([&$before, &$after] as &$values) {
            if (isset($values['bank'])) {
                $values['bank'] = self::HIDDEN;
            }
        }
        unset($values);
        $json = fn (?array $values) => $values === null ? null : json_encode($values, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
        $this->db->insert('audit_logs', [
            'id' => Uuid::v7(),
            'actorType' => $actor === null ? 'SYSTEM' : 'STAFF',
            'staffId' => $actor?->id,
            'action' => $action,
            'entityType' => $entityType,
            'entityId' => $entityId,
            'before' => $json($before),
            'after' => $json($after),
            'ip' => $ctx?->ip,
            'userAgent' => $ctx?->userAgent,
            'requestId' => $ctx?->requestId,
            'createdAt' => Clock::now(),
        ]);
    }

    /**
     * Keeps only the fields that differ, so the log shows what changed and nothing else.
     *
     * @param array<string, mixed> $before
     * @param array<string, mixed> $after
     * @return array{array<string, mixed>, array<string, mixed>}
     */
    public static function changed(array $before, array $after): array
    {
        $keys = array_filter(array_keys($after), fn (string $key) => ($before[$key] ?? null) !== $after[$key]);
        $pick = fn (array $values) => array_combine($keys, array_map(fn (string $key) => $values[$key] ?? null, $keys));

        return [$pick($before), $pick($after)];
    }
}
