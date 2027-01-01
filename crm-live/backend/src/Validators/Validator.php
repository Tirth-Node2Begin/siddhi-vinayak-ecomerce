<?php

declare(strict_types=1);

namespace App\Validators;

/** Checks the body or query of one endpoint. */
interface Validator
{
    /**
     * Reads each value it knows with a rule of Input. Anything else that was sent is dropped.
     *
     * @return array<string, mixed>
     */
    public static function read(Input $in): array;
}
