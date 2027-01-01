<?php

declare(strict_types=1);

namespace App\Auth;

use App\Config;
use App\Http\Request;

/** The two login cookies. A store login never opens the CRM, and the other way round (backend.md §5.1). */
final class Cookies
{
    public const STAFF = 'sv_staff';
    public const STORE = 'sv_session';

    public function __construct(private readonly Config $config)
    {
    }

    public function read(Request $request, string $cookie): ?string
    {
        return $request->cookies[$this->name($cookie)] ?? null;
    }

    /** The Set-Cookie header that logs in. */
    public function set(string $cookie, #[\SensitiveParameter] string $token, int $seconds): string
    {
        return "{$this->name($cookie)}=$token; Path=/; Max-Age=$seconds; HttpOnly; SameSite=Lax" . ($this->config->isLocal() ? '' : '; Secure');
    }

    /** The Set-Cookie header that logs out. */
    public function clear(string $cookie): string
    {
        return $this->set($cookie, '', 0);
    }

    /** Browsers accept the __Host- prefix only over HTTPS, and a phone opens this PC at http://<LAN-IP>. */
    private function name(string $cookie): string
    {
        return ($this->config->isLocal() ? '' : '__Host-') . $cookie;
    }
}
