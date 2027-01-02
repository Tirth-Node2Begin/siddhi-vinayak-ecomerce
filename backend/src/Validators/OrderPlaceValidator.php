<?php

declare(strict_types=1);

namespace App\Validators;

final class OrderPlaceValidator implements Validator
{
    public static function read(Input $in): array
    {
        $in->only('addressId', 'items', 'invoiceBusinessName', 'invoiceGstin', 'customerNote');
        $fields = [
            'addressId' => $in->uuid('addressId'),
            'items' => $in->list('items', function (Input $item): array {
                $item->only('variantId', 'quantity', 'note');

                return [
                    'variantId' => $item->uuid('variantId'),
                    'quantity' => $item->int('quantity', 1, 9999),
                    'note' => $item->text('note', 200, required: false),
                ];
            }, min: 1, max: 50),
            'invoiceBusinessName' => $in->text('invoiceBusinessName', 120, required: false),
            'invoiceGstin' => $in->gstin('invoiceGstin', required: false),
            'customerNote' => $in->multiline('customerNote', 500, required: false),
        ];
        if ($fields['invoiceGstin'] !== null && $fields['invoiceBusinessName'] === null) {
            $in->fail('invoiceBusinessName', 'Enter the business name for the bill.');
        }

        return $fields;
    }
}
