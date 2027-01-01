<?php

declare(strict_types=1);

namespace App\Validators;

use App\Rbac\Permissions;

/** A whole role. The same rules are in frontend/src/shared/schemas/role.ts */
final class RoleValidator implements Validator
{
    public const FIELDS = ['name', 'description', 'permissionKeys'];

    public static function read(Input $in): array
    {
        $in->only(...self::FIELDS);

        return array_combine(self::FIELDS, array_map(fn (string $key) => self::field($in, $key), self::FIELDS));
    }

    /** @return string|list<string>|null */
    public static function field(Input $in, string $key): string|array|null
    {
        return match ($key) {
            'name' => $in->text($key, 60),
            'description' => $in->text($key, 200, required: false),
            'permissionKeys' => self::permissionKeys($in),
        };
    }

    /** @return list<string> in the order of Permissions::ALL */
    private static function permissionKeys(Input $in): array
    {
        $known = array_column(Permissions::ALL, 'key');
        $keys = $in->values('permissionKeys', fn (Input $list, string $i) => $list->oneOf($i, $known), max: count($known));
        if ($keys === []) {
            $in->fail('permissionKeys', 'Choose at least one permission.');
        }
        $keys = array_filter($keys, is_string(...));
        if (array_unique($keys) !== $keys) {
            $in->fail('permissionKeys', 'Choose each permission only once.');
        }

        return Permissions::sorted($keys);
    }
}
