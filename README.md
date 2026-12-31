# Siddhi Vinayak Power Solutions

Online store and CRM on one database. The store is at `/`, the CRM at `/crm/`.

| Folder | What is in it |
|---|---|
| `frontend/` | Next.js, exported as static pages |
| `storefront/` | Standalone Next.js store with SQLite for accounts and orders |
| `backend/` | The API in core PHP, the MySQL tables and the starting data |
| `shared-tests/` | Example values that both sides test against |
| `scripts/` | The local Apache and database, the phone address, and the build of `live/` |
| `live/` | The complete website for the server. Generated: never edit it by hand. |
| `docs/` | What gets built and how. Start with [info.md](docs/info.md); the order of the CRM work is in [crm-plan.md](docs/crm-plan.md). |

## Run the standalone storefront

From the repository root, run `npm --prefix storefront ci` once and then `npm --prefix storefront run dev`. Open [localhost:3100](http://localhost:3100/). The development dependencies include Node.js 24 for the built-in `node:sqlite` driver. Restart any running storefront server after installing dependencies.

## Run the website and CRM on this PC

You need Windows, Node.js 22.12 or newer, and [XAMPP](https://www.apachefriends.org) with PHP 8.2 or newer. XAMPP doesn't have to run: `start.bat` uses only its programs, with separate settings and data in `.local/`.

Double-click `start.bat`. It runs npm inside `frontend/` to install the packages, creates the database with demo data, opens the CRM and prints the address and a QR code for a phone on the same Wi-Fi. The first time, Windows asks for administrator rights to let phones in. Running it again while the website is on only shows the links.

If the phone can't open it: it must be on the same Wi-Fi, and Windows must treat that Wi-Fi as Private (Settings, Network & Internet, Properties). `start.bat` says so when it is Public.

| Address | |
|---|---|
| `http://localhost:3030/` | Website and CRM, in development. The store shows sample products here; the finished build doesn't have them yet ([frontend.md §3.2](docs/frontend.md)). |
| `http://localhost:8083/phpmyadmin/` | Sign in with the local database account described below. |
| `http://localhost:8081/` | The finished build, laid out as on the server |

The CRM asks for a login. Use one of the demo accounts that `start.bat` prints, such as `demo.manager@example.com`. The first Owner from the starting data has a temporary password and can't work in the CRM until the page to change it is built.

For phpMyAdmin, use the database account in `backend/config.php` for everyday queries. Database administration uses `root` and the `root` entry in `.local/db-passwords.json`. These settings belong to this project. Keep both files private. On the first start after upgrading an existing setup, restart the local services with `node scripts/local.mjs stop` followed by `node scripts/local.mjs start` to load the new Apache settings.

```sh
node scripts/local.mjs start      # Apache and the database, without the website
node scripts/local.mjs stop
node scripts/local.mjs site       # put the finished build on port 8081 (after npm run build in frontend/)
```

## Build the website for the server

```sh
node scripts/build-live.mjs          # builds the frontend and replaces live/
node scripts/build-live.mjs --dry    # leaves the result in live.new/ and live/ as it is
```

`live/public_html/` and `live/public_html-app/` go to the two folders with the same names on the server, next to each other. Never put the `-app` folder inside `public_html`. The server's own `config.php`, `storage/` and `media/` are not in git, and a rebuild leaves them alone. The upload steps are in [backend.md §16](docs/backend.md).

## Checks before a commit

```sh
node scripts/local.mjs composer test      # PHP: unit, database and HTTP tests, on a separate test database
cd frontend
npm run lint
npm run typecheck
npm test
npm run build
```
