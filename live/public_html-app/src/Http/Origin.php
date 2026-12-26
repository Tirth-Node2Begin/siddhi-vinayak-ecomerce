<?php

declare(strict_types=1);

namespace App\Http;

use App\Config;

/** CSRF protection: only our own pages may send requests that change something (backend.md §4.8). */
final class Origin
{
    public static function check(Request $request, Config $config): void
    {
        if (in_array($request->method, ['GET', 'HEAD'], true)) {
            return;
        }
        $origin = $request->header('origin');
        if ($origin === $config->get('APP_ORIGIN') || $request->header('sec-fetch-site') === 'same-origin') {
            return;
        }
        // On a PC a phone opens the site at http://<LAN-IP>:3030, and `next dev` passes that name on.
        $host = $request->header('x-forwarded-host') ?? $request->header('host');
        if ($config->isLocal() && $origin !== null && $origin === "http://$host") {
            return;
        }
        throw new AppError('FORBIDDEN', 'This request did not come from our website.');
    }
}
