<?php

declare(strict_types=1);

namespace App\Validators;

use App\Services\EnquiryService;

final class EnquiryListQueryValidator implements Validator
{
    public static function read(Input $in): array
    {
        return [
            'q' => $in->text('q', 200, required: false),
            'status' => $in->oneOf('status', EnquiryService::STATUSES, required: false),
            'kind' => $in->oneOf('kind', EnquiryService::KINDS, required: false),
            'page' => $in->int('page', 1, 1_000_000, required: false) ?? 1,
            'pageSize' => $in->int('pageSize', 1, 100, required: false) ?? 25,
        ];
    }
}
