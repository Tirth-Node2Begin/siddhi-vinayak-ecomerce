<?php

declare(strict_types=1);

// Front door of the API. On the server the code is in crm-live/backend/, which .htaccess closes to the web, so a
// staging site can never run on the live one's database. On a PC it is one folder up, or next to the built site.
$site = dirname(__DIR__);
$code = array_filter(["$site/backend", "$site-app"], is_dir(...));

require (reset($code) ?: dirname($site)) . '/src/api.php';
