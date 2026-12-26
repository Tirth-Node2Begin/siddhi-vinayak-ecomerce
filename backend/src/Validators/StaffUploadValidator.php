<?php

declare(strict_types=1);

namespace App\Validators;

use App\Services\UploadService;

final class StaffUploadValidator implements Validator
{
    public static function read(Input $in): array
    {
        return ['purpose' => $in->oneOf('purpose', UploadService::STAFF_PURPOSES)];
    }
}
