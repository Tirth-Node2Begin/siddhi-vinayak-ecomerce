<?php

declare(strict_types=1);

namespace App\Validators;

use App\Support\Clock;
use App\Support\PriceRules;

/** What the two validators of purchases share. A draft is always sent whole. */
final class PurchaseFields
{
    /**
     * @return array{vendorId: ?string, vendorInvoiceNumber: ?string, vendorInvoiceDate: ?string, invoiceUploadId: ?string, notes: ?string,
     *     items: list<array{variantId: ?string, quantity: ?int, costPricePaise: ?int}>}
     */
    public static function read(Input $in): array
    {
        $fields = [
            'vendorId' => $in->uuid('vendorId'),
            'vendorInvoiceNumber' => $in->text('vendorInvoiceNumber', 40),
            'vendorInvoiceDate' => $in->date('vendorInvoiceDate'),
            'invoiceUploadId' => $in->uuid('invoiceUploadId', required: false),
            'notes' => $in->multiline('notes', 500, required: false),
            'items' => $in->list('items', fn (Input $item): array => [
                'variantId' => $item->uuid('variantId'),
                'quantity' => $item->int('quantity', 1, 1_000_000),
                'costPricePaise' => $item->int('costPricePaise', 0, PriceRules::MAX_PAISE),
            ], min: 1),
        ];
        if ($fields['vendorInvoiceDate'] > Clock::toIst(Clock::now())->format('Y-m-d')) {
            $in->fail('vendorInvoiceDate', 'This date is in the future.');
        }
        $lines = [];
        foreach ($fields['items'] as $i => ['variantId' => $variantId]) {
            if ($variantId !== null && isset($lines[$variantId])) {
                $in->fail("items.$i.variantId", "This SKU is already on line $lines[$variantId].");
            }
            $lines[$variantId ?? ''] ??= $i + 1;
        }

        return $fields;
    }
}
