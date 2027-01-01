<?php

declare(strict_types=1);

namespace App\Validators;

use App\Services\ActivityQueryService;

final class ActivityQueryValidator implements Validator
{
    public static function read(Input $in): array
    {
        $action = $in->text('action', 60, required: false);
        if ($action !== null && !preg_match('/^[a-z_]+\.[a-z_]+$/D', $action)) {
            $in->fail('action', 'Choose one from the list.');
        }

        return [
            'q' => $in->text('q', 200, required: false),
            'staffId' => $in->uuid('staffId', required: false),
            'entityType' => $in->oneOf('entityType', array_keys(ActivityQueryService::RECORDS), required: false),
            'entityId' => $in->text('entityId', 40, required: false), // a setting has a word, everything else a UUID
            'action' => $action,
            'from' => $in->date('from', required: false),
            'to' => $in->date('to', required: false),
            'page' => $in->int('page', 1, 1_000_000, required: false) ?? 1,
            'pageSize' => $in->int('pageSize', 1, 100, required: false) ?? 25,
        ];
    }
}
