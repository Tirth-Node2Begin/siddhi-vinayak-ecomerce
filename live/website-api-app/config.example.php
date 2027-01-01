<?php

declare(strict_types=1);

// Every setting of the PHP side (backend.md §14). Copy to config.php and fill in the values.
// The website API reads the same keys from config.website.php, with the sv_store user and the website's own address.
// On a PC, scripts/local.mjs writes both files by itself. On the server it lives outside public_html.
return [
    'APP_ENV' => '',            // local, staging or production
    'APP_ORIGIN' => '',         // https://siddhivinayak.cloud, without a slash at the end

    'DB_HOST' => 'localhost',
    'DB_PORT' => 3306,
    'DB_NAME' => '',            // cPanel puts the account name in front of the database and user names
    'DB_USER' => '',            // the sv_app user (in config.website.php sv_store), never sv_owner
    'DB_PASSWORD' => '',

    'OTP_SECRET' => '',         // 32 or more random characters

    'STORAGE_DIR' => '',        // private files: /home/<user>/public_html-app/storage
    'MEDIA_DIR' => '',          // public photos: /home/<user>/public_html/media

    'SEED_OWNER_EMAIL' => '',   // the first Owner, used by seed.php only
    'SEED_OWNER_NAME' => '',

    'LOG_LEVEL' => 'info',      // debug, info or error
];
