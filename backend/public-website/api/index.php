<?php

declare(strict_types=1);

// Front door of the website API. On the server the code is in website-live/backend/, which .htaccess closes to the web.
// On a PC it is one folder up.
$site = dirname(__DIR__);

require (is_dir("$site/backend") ? "$site/backend" : dirname($site)) . '/src/website.php';
