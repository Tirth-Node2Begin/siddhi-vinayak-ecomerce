<?php

declare(strict_types=1);

namespace App\Validators;

final class StockAdjustValidator implements Validator
{
    public static function read(Input $in): array
    {
        $body = [
            'variantId' => $in->uuid('variantId'),
            'quantityChange' => $in->int('quantityChange', -1_000_000, 1_000_000),
            'reason' => $in->oneOf('reason', ['DAMAGED', 'COUNT_CORRECTION', 'SAMPLE', 'OTHER']),
            'note' => $in->multiline('note', 300, required: false),
        ];
        if ($body['quantityChange'] === 0) {
            $in->fail('quantityChange', 'Enter a number other than 0.');
        }
        if ($body['reason'] === 'OTHER' && $body['note'] === null) {
            $in->fail('note', 'Write what happened.');
        }

        return $body;
    }
}
