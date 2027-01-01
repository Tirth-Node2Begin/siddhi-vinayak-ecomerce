<?php

declare(strict_types=1);

namespace App\Validators;

use App\Http\AppError;
use App\Support\Gstin;
use App\Support\Uuid;

/**
 * Reads values with the field rules of frontend.md §10. It collects every mistake, so the form can show all of them
 * at once; the values count only after check(). The browser has the same rules, and shared-tests/ runs against both.
 *
 * With $required = false an empty or missing value becomes null.
 */
final class Input
{
    /** The same pattern as Zod's email() in the browser */
    private const EMAIL = "/^(?!\.)(?!.*\.\.)([A-Za-z0-9_'+\-.]*)[A-Za-z0-9_+-]@([A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$/D";

    /** @var \ArrayObject<string, string> field path => first mistake; shared with the parts of lists and objects */
    private readonly \ArrayObject $errors;

    /** @param array<array-key, mixed> $values */
    public function __construct(private readonly array $values, private readonly string $path = '', ?\ArrayObject $errors = null)
    {
        $this->errors = $errors ?? new \ArrayObject();
    }

    public function check(): void
    {
        if (count($this->errors) > 0) {
            throw AppError::fields($this->errors->getArrayCopy());
        }
    }

    /** For rules about more than one field. */
    public function fail(string $key, string $message): null
    {
        $path = $this->path . $key;
        if (!isset($this->errors[$path])) {
            $this->errors[$path] = $message;
        }

        return null;
    }

    /** Was it sent at all? An edit changes only what was sent. */
    public function has(string $key): bool
    {
        return array_key_exists($key, $this->values);
    }

    public function text(string $key, int $max, bool $required = true): ?string
    {
        $value = $this->string($key, $required);

        return $value !== null && mb_strlen($value) > $max ? $this->fail($key, "Use at most $max characters.") : $value;
    }

    public function email(string $key, bool $required = true): ?string
    {
        $value = $this->string($key, $required);
        if ($value === null) {
            return null;
        }
        $value = strtolower($value);

        return strlen($value) <= 254 && preg_match(self::EMAIL, $value) ? $value : $this->fail($key, 'Enter a valid email address.');
    }

    /** Exactly as typed: spaces belong to it. */
    public function password(string $key): ?string
    {
        $value = $this->values[$key] ?? null;

        return is_string($value) && $value !== '' ? $value : $this->fail($key, 'Fill in this field.');
    }

    /** Accepts 99983 20254, 099983 20254 or +91 99983 20254. Stored as +919998320254. */
    public function mobile(string $key, bool $required = true): ?string
    {
        $value = $this->string($key, $required);
        if ($value === null) {
            return null;
        }
        $digits = preg_replace('/^(\+91|0)/', '', preg_replace('/[\s-]/u', '', $value) ?? '') ?? '';

        return preg_match('/^[6-9][0-9]{9}$/D', $digits) ? "+91$digits" : $this->fail($key, 'Enter a 10-digit mobile number.');
    }

    public function pincode(string $key, bool $required = true): ?string
    {
        $value = $this->string($key, $required);
        if ($value === null) {
            return null;
        }
        $digits = (string) preg_replace('/\s/', '', $value); // 390 001

        return preg_match('/^[1-9][0-9]{5}$/D', $digits) ? $digits : $this->fail($key, 'Enter a 6-digit pincode.');
    }

    public function pan(string $key, bool $required = true): ?string
    {
        return $this->pattern($key, '/^[A-Z]{5}[0-9]{4}[A-Z]$/D', 'Enter a PAN like ABCDE1234F.', $required, upper: true);
    }

    public function gstin(string $key, bool $required = true): ?string
    {
        $value = $this->string($key, $required);
        if ($value === null) {
            return null;
        }
        $value = strtoupper($value);

        return match (true) {
            mb_strlen($value) !== 15 => $this->fail($key, 'GSTIN must be 15 characters.'),
            !Gstin::isValid($value) => $this->fail($key, 'This GSTIN is not valid. Check it against the GST certificate.'),
            default => $value,
        };
    }

    public function hsn(string $key, bool $required = true): ?string
    {
        return $this->pattern($key, '/^[0-9]{4}([0-9]{2}){0,2}$/D', 'Enter an HSN code of 4, 6 or 8 digits.', $required);
    }

    public function sku(string $key, bool $required = true): ?string
    {
        return $this->pattern(
            $key,
            '~^[A-Z0-9][A-Z0-9._/-]{0,39}$~D',
            'Use up to 40 letters, digits and - . _ / without spaces.',
            $required,
            upper: true,
        );
    }

    /** The last part of a public address: led-street-light */
    public function slug(string $key, bool $required = true, int $max = 220): ?string
    {
        $slug = $this->text($key, $max, $required);

        return $slug === null || preg_match('/^[a-z0-9]+(-[a-z0-9]+)*$/D', $slug)
            ? $slug
            : $this->fail($key, 'Use small letters, digits and single hyphens, like led-street-light.');
    }

    /** A GST state code: "24" */
    public function state(string $key, bool $required = true): ?string
    {
        $value = $this->string($key, $required);

        return $value === null || isset(Gstin::STATES[$value]) ? $value : $this->fail($key, 'Choose a state.');
    }

    public function uuid(string $key, bool $required = true): ?string
    {
        $value = $this->string($key, $required);

        return $value === null || Uuid::isValid($value) ? $value : $this->fail($key, 'Choose one from the list.');
    }

    /** @param list<string> $options */
    public function oneOf(string $key, array $options, bool $required = true): ?string
    {
        $value = $this->string($key, $required);

        return $value === null || in_array($value, $options, true) ? $value : $this->fail($key, 'Choose one from the list.');
    }

    /** A whole number: quantities, and money in paise. From a query it arrives as text. */
    public function int(string $key, int $min, int $max, bool $required = true): ?int
    {
        $value = $this->values[$key] ?? null;
        if ($value === null || $value === '') {
            return $required ? $this->fail($key, 'Fill in this field.') : null;
        }
        if (is_string($value) && preg_match('/^-?[0-9]{1,15}$/D', $value)) {
            $value = (int) $value;
        }
        if (!is_int($value)) {
            return $this->fail($key, 'Enter a whole number.');
        }

        return match (true) {
            $value < $min => $this->fail($key, "Enter $min or more."),
            $value > $max => $this->fail($key, "Enter $max or less."),
            default => $value,
        };
    }

    /** A day without a time: "2026-12-24" */
    public function date(string $key, bool $required = true): ?string
    {
        $value = $this->string($key, $required);

        return $value === null || (preg_match('/^([12][0-9]{3})-([0-9]{2})-([0-9]{2})$/D', $value, $part) && checkdate((int) $part[2], (int) $part[3], (int) $part[1]))
            ? $value
            : $this->fail($key, 'Enter a date.');
    }

    public function bool(string $key, bool $required = true): ?bool
    {
        $value = $this->values[$key] ?? null;

        return match (true) {
            is_bool($value) => $value,
            $value === null && !$required => null,
            default => $this->fail($key, 'Choose yes or no.'),
        };
    }

    /**
     * A list of objects, such as order lines. Mistakes are reported as items.0.quantity.
     *
     * @template T
     * @param callable(self): T $read
     * @return list<T>
     */
    public function list(string $key, callable $read, int $min = 0, int $max = 200): array
    {
        $rows = $this->values[$key] ?? [];
        if (!is_array($rows) || !array_is_list($rows) || count($rows) < $min || count($rows) > $max) {
            $this->fail($key, $min > 0 ? "Add $min to $max." : "Add at most $max.");

            return [];
        }
        $result = [];
        foreach ($rows as $i => $row) {
            $result[] = $read(new self(is_array($row) ? $row : [], "$this->path$key.$i.", $this->errors));
        }

        return $result;
    }

    /**
     * A list of plain values, such as permission keys. Mistakes are reported as permissionKeys.0.
     *
     * @template T
     * @param callable(self, string): T $read is called with each place in the list: fn (Input $in, string $i) => $in->text($i, 60)
     * @return list<T>
     */
    public function values(string $key, callable $read, int $min = 0, int $max = 200): array
    {
        $values = $this->values[$key] ?? [];
        if (!is_array($values) || !array_is_list($values) || count($values) < $min || count($values) > $max) {
            $this->fail($key, $min > 0 ? "Add $min to $max." : "Add at most $max.");

            return [];
        }
        $list = new self($values, "$this->path$key.", $this->errors);

        return array_map(fn (int $i) => $read($list, (string) $i), array_keys($values));
    }

    /** Refuses fields that don't exist, instead of leaving them out without a word. */
    public function only(string ...$keys): void
    {
        foreach (array_diff(array_map(strval(...), array_keys($this->values)), $keys) as $key) {
            $this->fail($key, 'There is no such field.');
        }
    }

    /**
     * An object inside the body, such as the delivery details.
     *
     * @template T
     * @param callable(self): T $read
     * @return T|null
     */
    public function object(string $key, callable $read, bool $required = true): mixed
    {
        $value = $this->values[$key] ?? null;
        if ($value === null && !$required) {
            return null;
        }

        return $read(new self(is_array($value) ? $value : [], "$this->path$key.", $this->errors));
    }

    private function pattern(string $key, string $pattern, string $message, bool $required, bool $upper = false): ?string
    {
        $value = $this->string($key, $required);
        if ($value !== null && $upper) {
            $value = strtoupper($value);
        }

        return $value === null || preg_match($pattern, $value) ? $value : $this->fail($key, $message);
    }

    /** Text that may have several lines, such as a description. Line breaks are saved as "\n". */
    public function multiline(string $key, int $max, bool $required = true): ?string
    {
        $value = $this->string($key, $required, lines: true);

        return $value !== null && mb_strlen($value) > $max ? $this->fail($key, "Use at most $max characters.") : $value;
    }

    /** Trimmed text; null when it is missing or empty. */
    private function string(string $key, bool $required, bool $lines = false): ?string
    {
        $value = $this->values[$key] ?? null;
        if ($value !== null && !is_string($value)) {
            return $this->fail($key, 'Fill in this field.');
        }
        // the same characters as trim() in JavaScript
        $value = $value === null ? '' : (preg_replace('/^[\s\p{Z}\x{FEFF}]+|[\s\p{Z}\x{FEFF}]+$/u', '', $value) ?? '');
        if ($value === '') {
            return $required ? $this->fail($key, 'Fill in this field.') : null;
        }

        if ($lines) {
            $value = str_replace(["\r\n", "\r"], "\n", $value);
        }

        // these would reach invoices and SMS; only multiline() lets line breaks and tabs through
        return preg_match($lines ? '/[\x00-\x08\x0B-\x1F\x7F]/' : '/[\x00-\x1F\x7F]/', $value) ? $this->fail($key, 'Remove line breaks and hidden characters.') : $value;
    }
}
