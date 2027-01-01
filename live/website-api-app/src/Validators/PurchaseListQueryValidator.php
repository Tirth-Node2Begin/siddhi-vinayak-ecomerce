<?php

declare(strict_types=1);

namespace App\Validators;

final class PurchaseListQueryValidator implements Validator
{
    public static function read(Input $in): array
    {
        return [
            'q' => $in->text('q', 200, required: false),
            'status' => $in->oneOf('status', ['DRAFT', 'RECEIVED', 'CANCELLED'], required: false),
            'vendor' => $in->uuid('vendor', required: false),
            'from' => $in->date('from', required: false),
            'to' => $in->date('to', required: false),
            'sort' => $in->oneOf('sort', [
                'purchaseNumber:desc', 'purchaseNumber:asc', 'vendorInvoiceDate:desc', 'vendorInvoiceDate:asc', 'totalPaise:desc', 'totalPaise:asc',
            ], required: false) ?? 'purchaseNumber:desc',
            'page' => $in->int('page', 1, 1_000_000, required: false) ?? 1,
            'pageSize' => $in->int('pageSize', 1, 100, required: false) ?? 25,
        ];
    }
}
