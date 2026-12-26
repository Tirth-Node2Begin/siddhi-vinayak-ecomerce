<?php

declare(strict_types=1);

// Front door of the API. The code is outside the public folder: on the server next to it and with its name
// (public_html → public_html-app), so a staging site can never run on the live one's database. On a PC: backend/.
$site = dirname(__DIR__);

require (is_dir("$site-app") ? "$site-app" : dirname($site)) . '/src/api.php';
