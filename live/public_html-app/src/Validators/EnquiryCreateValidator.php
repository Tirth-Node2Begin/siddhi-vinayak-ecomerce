<?php

declare(strict_types=1);

namespace App\Validators;

/** The contact form, or with a productId a request for a quote. */
final class EnquiryCreateValidator implements Validator
{
    public static function read(Input $in): array
    {
        $in->only('name', 'mobile', 'email', 'message', 'productId', 'variantId', 'quantity');
        $productId = $in->uuid('productId', required: false);
        if ($productId === null) {
            foreach (['variantId', 'quantity'] as $key) {
                if ($in->has($key)) {
                    $in->fail($key, 'Choose a product first.');
                }
            }
        }

        return [
            'name' => $in->text('name', 120),
            'mobile' => $in->mobile('mobile'),
            'email' => $in->email('email', required: false),
            'message' => $in->multiline('message', 2000),
            'productId' => $productId,
            'variantId' => $in->uuid('variantId', required: false),
            'quantity' => $in->int('quantity', 1, 1_000_000, required: false),
        ];
    }
}
