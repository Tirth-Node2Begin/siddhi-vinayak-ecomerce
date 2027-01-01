<?php

declare(strict_types=1);

namespace App\Validators;

use App\Support\PriceRules;

/** What the validators of products and variants share. */
final class ProductFields
{
    public const PRICES = ['mrpPaise', 'customerPricePaise', 'retailerPricePaise'];
    /** Purchases set the cost, Inventory moves the stock */
    public const NEVER = ['costPricePaise', 'stockOnHand'];
    /** Changed only by publish, unpublish, archive and restore */
    private const STATE = ['isPublished', 'publishedAt', 'archivedAt'];
    private const REQUIRED = ['name', 'slug', 'categoryId', 'hsnCode', 'gstRateBp', 'unit'];

    /**
     * Says so instead of dropping it: otherwise the form would report a price as saved that never was.
     *
     * @param list<string> $keys
     */
    public static function refuse(Input $in, array $keys): void
    {
        foreach ($keys as $key) {
            if ($in->has($key)) {
                $in->fail($key, "This can't be changed here.");
            }
        }
    }

    public static function refuseOnProduct(Input $in): void
    {
        self::refuse($in, [...self::PRICES, ...self::NEVER, ...self::STATE]);
    }

    /** @return mixed the clean value of one field of a product */
    public static function read(Input $in, string $key): mixed
    {
        $required = in_array($key, self::REQUIRED, true);

        return match ($key) {
            'name' => $in->text($key, 200),
            'slug' => $in->slug($key),
            'brandId', 'categoryId', 'datasheetUploadId' => $in->uuid($key, $required),
            'modelNumber' => $in->text($key, 80, required: false),
            'shortDescription' => $in->text($key, 300, required: false),
            'description' => $in->multiline($key, 10_000, required: false),
            'hsnCode' => $in->hsn($key),
            'gstRateBp' => $in->int($key, 0, 4000),
            'unit' => $in->oneOf($key, ['PIECE', 'METRE', 'COIL', 'SET']),
            'sellingMode' => $in->oneOf($key, ['BUY_ONLINE', 'REQUEST_QUOTE']),
            'leadTime' => $in->text($key, 80, required: false),
        };
    }

    /**
     * Rows of a name and a value; a name can be there only once.
     *
     * @return list<array{name: string|null, value: string|null}>
     */
    public static function pairs(Input $in, string $key, int $max, int $nameMax, int $valueMax): array
    {
        $seen = [];

        return $in->list($key, function (Input $row) use (&$seen, $nameMax, $valueMax): array {
            $name = $row->text('name', $nameMax);
            $same = mb_strtolower($name ?? '');
            if ($name !== null && isset($seen[$same])) {
                $row->fail('name', 'This name is already in the list.');
            }
            $seen[$same] = true;

            return ['name' => $name, 'value' => $row->text('value', $valueMax)];
        }, max: $max);
    }

    /** @return array<string, int|null> */
    public static function prices(Input $in): array
    {
        $prices = [];
        foreach (self::PRICES as $key) {
            // PriceRules has the real limits and says them in rupees
            $prices[$key] = $in->int($key, PHP_INT_MIN, PHP_INT_MAX, required: false);
        }
        foreach (PriceRules::errors(...array_values($prices)) as $key => $message) {
            $in->fail($key, $message);
        }

        return $prices;
    }
}
