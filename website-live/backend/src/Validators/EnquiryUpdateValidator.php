<?php

declare(strict_types=1);

namespace App\Validators;

use App\Services\EnquiryService;

/** Returns only the fields that were sent. What the visitor wrote can't be changed. */
final class EnquiryUpdateValidator implements Validator
{
    public static function read(Input $in): array
    {
        $in->only('updatedAt', 'status', 'assignedToId', 'note');
        $fields = ['updatedAt' => $in->text('updatedAt', 40)];
        if ($in->has('status')) {
            $fields['status'] = $in->oneOf('status', EnquiryService::STATUSES);
        }
        if ($in->has('assignedToId')) {
            $fields['assignedToId'] = $in->uuid('assignedToId', required: false);
        }
        if ($in->has('note')) {
            $fields['note'] = $in->multiline('note', 1000);
        }

        return $fields;
    }
}
