<?php

declare(strict_types=1);

// The website's product pages. .htaccess sends /product/<slug> here. The other pages are plain files.
use App\App;
use App\Services\StorePageService;

// where the code is: see api/index.php
$code = is_dir(__DIR__ . '/backend') ? __DIR__ . '/backend' : dirname(__DIR__);
$page = (string) file_get_contents(__DIR__ . '/product.html');

ini_set('display_errors', '0');
header_remove('X-Powered-By');
header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-cache');
try {
    $configFile = 'config.website.php';
    $config = require "$code/src/bootstrap.php";
    $slug = mb_scrub(rawurldecode(explode('/', (string) parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH))[2] ?? ''));
    $filled = (new StorePageService($config->get('APP_ORIGIN')))->product($page, $slug, (new App($config))->storeCatalogue()->read());
    if ($filled === null) {
        http_response_code(404);
        $filled = (string) file_get_contents(__DIR__ . '/404.html');
    }
    echo $filled;
} catch (Throwable $error) {
    // The built page still opens, and says itself that the shop can't be loaded.
    error_log('page.php ' . $error::class . " at {$error->getFile()}:{$error->getLine()}");
    http_response_code(503);
    echo $page;
}
