# Siddhi Vinayak Power Solutions

The store is at `/` and the CRM at `/crm/`. The [website integration prompt](docs/storefront-integration-prompt.md) describes two separate PHP APIs sharing one MySQL database, and the [integration plan](docs/website-crm-integration-plan.md) says what is done and what is next. [Instagram catalogue research](docs/instagram-catalogue.md) maps product examples to website screens and CRM fields.

| Folder | What is in it |
|---|---|
| `frontend/` | The CRM and its store pages: Next.js, exported as static pages |
| `storefront/` | The website: Next.js, built into plain files. Everything it shows and saves goes through the website API into the shared MySQL database |
| `backend/` | The staff API and the website API in core PHP, the MySQL tables and the starting data |
| `shared-tests/` | Example values that both sides test against |
| `scripts/` | The local Apache and database, the phone address, and the build of the two server folders |
| `crm-live/` | The CRM and the staff API for the server. Generated: never edit it by hand, except its `.env`. |
| `website-live/` | The website and its API for the server. Generated too, and committed without `.env`, its data and private files |
| `live/` | The old form of these two folders. Nothing updates it any more |
| `docs/` | What gets built and how. Start with [info.md](docs/info.md); the order of the CRM work is in [crm-plan.md](docs/crm-plan.md). |

## Run it on this PC

You need Windows, Node.js 22.12 or newer, and [XAMPP](https://www.apachefriends.org) with PHP 8.2 or newer. XAMPP doesn't have to run: `start.bat` uses only its programs, with separate settings and data in `.local/`.

Double-click `start.bat`. It installs the packages, starts the storefront on port 3100, creates the database with demo data, starts the CRM on port 3200 and opens both. It also prints the CRM's address and a QR code for a phone on the same Wi-Fi. The first time, Windows asks for administrator rights to let phones in. Running it again while the website is on only shows the links.

To run only the storefront: start the local API and database, `npm ci` once in `storefront/`, then `npm run dev` there. Without the API it shows "We'll be right back". Its packages include the Node.js 24 that the build uses.

With the local API and database running, use `npm run dev` in `frontend/` to open the CRM at `http://localhost:3200/crm/`. The root of that port shows sample store pages unless you set `CRM_ONLY=1` as `start.bat` does.

If the phone can't open it: it must be on the same Wi-Fi, and Windows must treat that Wi-Fi as Private (Settings, Network & Internet, Properties). `start.bat` says so when it is Public.

| Address | |
|---|---|
| `http://localhost:3100/` | The storefront in `storefront/`, in development |
| `http://localhost:3200/crm/` | The CRM in `frontend/`, in development. The store pages in that folder are off here: their addresses open the CRM ([frontend.md §3.2](docs/frontend.md)). |
| `http://localhost:8084/api/v1/health` | The website API. The staff API is the same address on port 8083. |
| `http://localhost:8083/phpmyadmin/` | Sign in with the local database account described below. |
| `http://localhost:8081/` | The finished build, laid out as on the server |

The CRM asks for a login. Use one of the demo accounts that `start.bat` prints, such as `demo.manager@example.com`. The first Owner from the starting data has a temporary password and can't work in the CRM until the page to change it is built.

For phpMyAdmin, use the database account in `backend/config.php` for everyday queries. Database administration uses `root` and the `root` entry in `.local/db-passwords.json`. These settings belong to this project. Keep both files private. On the first start after upgrading an existing setup, restart the local services with `node scripts/local.mjs stop` followed by `node scripts/local.mjs start` to load the new Apache settings.

Everything is in the database `sv_dev`. What the website saves is in `users`, `addresses`, `orders`, `order_items` and `order_events`. Use phpMyAdmin to look things up; change orders and stock in the CRM, which also keeps the stock history and the activity log right.

```sh
node scripts/local.mjs start      # Apache and the database, without the website
node scripts/local.mjs stop
node scripts/local.mjs grants     # the rights of the website API's database user: after every migration
node scripts/local.mjs php backend/database/import-instagram.php --staff=<email> --check  # products from Instagram (docs/instagram-catalogue.md)
node scripts/local.mjs site       # put the finished build on port 8081 (after npm run build in frontend/)
```

## Build the two folders for the server

```sh
node scripts/build-live.mjs          # builds crm-live/ and website-live/
node scripts/build-live.mjs --dry    # leaves the result in crm-live.new/ and website-live.new/
```

| Folder | What it is | Needs |
|---|---|---|
| `crm-live/` | The CRM and the staff API, for `crm-siddhi-vinayak.node2begin.com` | PHP 8.2+ and MySQL |
| `website-live/` | The website and its own API, for `siddhi-vinayak.node2begin.com` | PHP 8.2+ and the same MySQL database. No Node.js |

Each folder is the whole web root of its own address, with its own `.env` and `.htaccess`. The first build makes the `.env` with fresh secrets; fill in the empty lines. Later builds never change `.env`, uploaded photos, private files or customer data, and git ignores them. The settings and upload steps are in [backend.md §16](docs/backend.md).

## Checks before a commit

```sh
node scripts/local.mjs composer test      # PHP: unit, database and HTTP tests, on a separate test database
cd frontend
npm run lint
npm run typecheck
npm test
npm run build
```
