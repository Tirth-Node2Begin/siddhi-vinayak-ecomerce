<?php

declare(strict_types=1);

// Front door of the website API. As with public/api/index.php, the code is outside the public folder.
$site = dirname(__DIR__);

require (is_dir("$site-app") ? "$site-app" : dirname($site)) . '/src/website.php';
