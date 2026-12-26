<?php

declare(strict_types=1);

// Product, category and brand pages. .htaccess sends their addresses here.
use App\Services\PublicPageService;
use App\Support\Db;
use App\Support\Log;

// where the code is: see api/index.php
$config = require (is_dir(__DIR__ . '-app') ? __DIR__ . '-app' : dirname(__DIR__)) . '/src/bootstrap.php';

header_remove('X-Powered-By');
header('Cache-Control: no-cache');
$path = mb_scrub(rawurldecode((string) parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH)));
try {
    $answer = (new PublicPageService(Db::connect($config), $config->get('APP_ORIGIN'), __DIR__))->answer($path);
} catch (Throwable $error) {
    (new Log($config))->error($error, 'req_' . bin2hex(random_bytes(12)));
    // the built page still opens and says itself that it couldn't load, like every page that PHP doesn't touch
    $page = __DIR__ . (preg_match('#^/(product|category|brand)/#', $path, $match) ? "/$match[1]/index.html" : '/404.html');
    $answer = ['status' => 500, 'html' => is_file($page) ? file_get_contents($page) : ''];
}
if (isset($answer['location'])) {
    // ?v= picks the variant, and links from adverts carry their own
    $query = (string) ($_SERVER['QUERY_STRING'] ?? '');
    header("Location: {$answer['location']}" . ($query === '' ? '' : "?$query"), true, $answer['status']);
} else {
    http_response_code($answer['status']);
    header('Content-Type: text/html; charset=utf-8');
    echo $answer['html'];
}
