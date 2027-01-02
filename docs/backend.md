# Backend: Siddhi Vinayak Power Solutions Store + CRM

The core PHP API, business logic, scheduled jobs and integrations. This document follows from:
- [info.md](info.md): business rules, roles and flows;
- [frontend.md](frontend.md): screens, routes and what each one calls;
- [database.md](database.md): tables, constraints and transactions.

Last updated: 1 Jan 2027.

---

## 1. Overview

The [website integration prompt](storefront-integration-prompt.md) defines the target architecture. Ports below are for development. Each PHP API has its own routes, sessions and database account. Both use one schema and migration history. Check the registered routes for current endpoint coverage: `src/website-routes.php` and `src/routes.php`. The order of the work is in [website-crm-integration-plan.md](website-crm-integration-plan.md).

```mermaid
flowchart LR
  site["Website 3100"] --> store["Website PHP API 8084"]
  staff["CRM 3200"] --> crm["CRM PHP API 8083"]
  store --> rules["Shared PHP business rules"]
  crm --> rules
  rules --> db[("One MySQL database")]
```

- **Two applications.** Apache serves the static website at `/` and the CRM at `/crm/`. It directs buyer routes, public catalogue pages and payment webhooks to the website backend, and staff routes to the CRM backend. Both use the existing public media and private file storage rules.
- **No worker process.** Shared hosting doesn't keep programs running, so cPanel cron starts a PHP script that uses the same services and database.
- **Services are the only door to data.** API requests, `page.php` and cron scripts all call services. Permission checks, validation and business rules live there, so no entry point can skip them.

---

## 2. Stack and libraries

| Need | Choice |
|---|---|
| Runtime | **PHP 8.2 or newer** under Apache, version chosen in cPanel. Extensions: `pdo_mysql`, `curl`, `gd` (with WebP), `fileinfo`, `mbstring`, `exif`, `dom`, `intl` |
| HTTP layer | One front controller, `api/index.php`, with a small router of our own |
| Database | **MySQL 8.0+ or MariaDB 10.6+** through PDO prepared statements; looked after in **phpMyAdmin** |
| Validation | PHP validators on the server, Zod in the browser; both run against the shared examples in `shared-tests/` (section 15) |
| Passwords | `password_hash()` with **bcrypt**, cost 12 |
| Scheduled jobs | **cPanel cron**, every 15 minutes (the shortest Bluehost's shared hosting allows) |
| Rate limiting | One upsert on the `rate_limits` table; no library |
| Payments | **Razorpay** Orders API + Checkout + webhooks, called with cURL |
| SMS | **MSG91** (or another Indian provider) with DLT-registered templates, called with cURL |
| Email | **PHPMailer** over SMTP |
| File storage | Folders on the server; private ones are closed to the web (7.10) |
| Image processing | **GD** (re-encode, strip EXIF/GPS, resize) |
| File type detection | `finfo` (reads the file's content) |
| PDF (invoice, packing slip) | **Dompdf** |
| Logging | JSON lines in `storage/logs/` |
| Tests | PHPUnit (unit + integration against a real MySQL), Playwright (E2E, see frontend.md §17) |

Only two libraries go to the server: PHPMailer and Dompdf, installed with Composer. The `vendor/` folder is uploaded with the code.

---

## 3. Folder structure

```
backend/
  public/                    # the web root of the CRM and the staff API
    .htaccess                # HTTPS, one host name, security headers, caching, clean URLs
    page.php  sitemap.php    # public product/category/brand pages (7.16)
    api/index.php  api/.htaccess
    media/.htaccess          # switches PHP off in the uploads folder
  public-website/            # the web root of the website API: api/index.php and .htaccess
  src/
    api.php  bootstrap.php   # answers one request; loads classes and settings
    website.php              # the same for the website API, with config.website.php and website-routes.php
    App.php  Config.php      # makes the shared objects; reads and checks config.php
    routes.php               # every endpoint of the staff API: access, validator, handler
    website-routes.php       # every endpoint of the website API
    Http/                    # Router, Request, Response, AppError, Origin, RateLimit, Idempotency
    Auth/                    # StaffSessions, StaffActor, StoreSessions, Viewer, Cookies, Passwords, Otp
    Rbac/Permissions.php     # the list, and the starting roles
    Services/                # Catalog, Search, Pricing, Tax, Cart, Checkout, Order, Payment, Invoice,
                             # Stock, Purchase, Vendor, Retailer, Customer, Account, Staff, Role,
                             # Settings, Upload, Notification, Audit, Dashboard, PublicPage (…Service.php)
    Validators/              # Input (the field rules) and one class per body or query
    Dto/                     # DB rows → API shapes (toViewerProduct, toCrmOrder…)
    Integrations/            # Razorpay, Sms, Mailer, Storage, Pdf/
    Support/                 # Db, Money, Gst, Gstin, Uuid, Clock, Log
  cron/run.php               # started by cPanel cron (section 10)
  database/
    migrations/              # 001_tables.sql, 002_rules.sql, …
    migrate.php  seed.php  seed-demo.php
    import-instagram.php     # confirmed rows of instagram/leads.csv → draft products
                             # (instagram-catalogue.md, "How a lead becomes a product")
  storage/                   # private files, logs (git-ignored)
  tests/
  composer.json  config.example.php
shared-tests/                # example values run by both PHPUnit and Vitest
```

- **Only `backend/public/` opens in a browser.** On the server the rest is in the folder `backend/` of the same site, and two `.htaccess` files close it (§16). `api/index.php` looks for it there first, so a staging site can never run on the live shop's code and database.
- Every PHP file starts with `declare(strict_types=1);`.

---

## 4. API conventions

### 4.1 Base URL: where the API starts

| Environment | API base URL |
|---|---|
| Production | `https://siddhivinayak.cloud/api/v1` |
| Staging | `https://staging.siddhivinayak.cloud/api/v1` |
| Local | `http://localhost:3200/api/v1` |

In development, `next dev` forwards `/api` to our local Apache (section 16). The router accepts paths with or without a final `/`, because the static site adds one to its own addresses.

Every endpoint in section 8 is relative to this base. For example, `POST /store/orders` means `POST https://siddhivinayak.cloud/api/v1/store/orders`.

The four entry groups:

| Prefix | Who calls it |
|---|---|
| `/auth`, `/retailer-application` | Sign-up, login and password flows for store users |
| `/store`, `/account` | The public website and logged-in buyers |
| `/crm` | The CRM (staff session only) |
| `/webhooks` | Razorpay, verified by signature; never by browsers |

`/health` answers uptime checks.

The version stays `v1` until a breaking change. New optional fields are not breaking.

### 4.2 Data format

- JSON (UTF-8) in and out. The only exceptions are file uploads (`multipart/form-data`) and file downloads.
- Field names are `camelCase`. Enum values are `UPPER_SNAKE` exactly as in [database.md §3](database.md).
- **Money:** whole paise as integers, in fields ending `Paise` (`"totalPaise": 118000` is ₹1,180.00). There are no decimal money fields anywhere.
- **GST rates:** basis points, in fields ending `Bp` (`1800` is 18%).
- **Timestamps:** ISO 8601 in UTC (`"2026-12-24T10:12:00.000Z"`). Date-only values are `"YYYY-MM-DD"` (invoice date, expected delivery date).
- **IDs:** UUID strings. Buyers see order numbers (`SV-000123`) in URLs, not UUIDs. The CRM uses UUIDs.

### 4.3 Lists, filters and sorting

- **Request:** `?page=1&pageSize=25`. `pageSize` is at most 100; the store listing uses 24.
- **Sorting:** `?sort=createdAt:desc`. Each endpoint allows only the sort fields listed for it; anything else gives `422`.
- **Response:**

```json
{ "items": [ … ], "page": 1, "pageSize": 25, "total": 312 }
```

### 4.4 Errors

Every error has the same shape:

```json
{
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "Please fix the highlighted fields.",
    "fields": { "gstin": "GSTIN must be 15 characters.", "items.0.quantity": "Only 12 in stock." },
    "requestId": "req_01JH8F2K7Q…"
  }
}
```

- `message` is plain English that can be shown to the user.
- `fields` is present only for field errors. Its keys are form paths, so the frontend can call `setError()` (frontend.md §10).
- Some errors add extra keys, e.g. `PRICE_CHANGED` adds `quote`, and `OUT_OF_STOCK` adds `items`.

| Code | HTTP | When |
|---|---|---|
| `VALIDATION_FAILED` | 422 | Body or query fails the validator or a business rule about a field |
| `UNAUTHENTICATED` | 401 | No valid session |
| `FORBIDDEN` | 403 | Logged in but missing the permission, or not the owner of the resource |
| `PASSWORD_CHANGE_REQUIRED` | 403 | Staff with `mustChangePassword`; only `/crm/auth/me`, change-password and logout are allowed |
| `RETAILER_PENDING` / `RETAILER_REJECTED` / `RETAILER_SUSPENDED` | 403 | Retailer login when the account is not approved (section 5.2) |
| `ACCOUNT_DISABLED` | 403 | Disabled user or deactivated staff |
| `ACCOUNT_LOCKED` | 403 | Too many failed logins; `retryAfterSeconds` included |
| `NOT_FOUND` | 404 | Missing, or not visible to this caller (the API never reveals that something exists) |
| `CONFLICT` | 409 | Duplicate (mobile, email, GSTIN, SKU, slug, vendor invoice number). A service that knows the field names it in `fields`; any other duplicate gets a general sentence from the router. |
| `VERSION_CONFLICT` | 409 | Edited a stale `version`. `updatedAt` is included, and `updatedBy` for products, so the UI can say who changed it. |
| `INVALID_STATUS_TRANSITION` | 409 | Order, purchase or retailer is no longer in the expected status |
| `OUT_OF_STOCK` | 409 | Not enough stock; `items: [{ variantId, available }]` included |
| `PRICE_CHANGED` | 409 | The order total differs from `expectedTotalPaise`; a fresh `quote` is included |
| `PUBLISH_CHECK_FAILED` | 422 | Product can't go live, or a change would leave a published one incomplete. `missing` lists `photo`, `variants` (no active one) and `prices:<SKU>`. |
| `REQUEST_IN_PROGRESS` | 409 | The same `Idempotency-Key` is still being processed |
| `IDEMPOTENCY_KEY_REUSED` | 422 | Same key sent with a different body |
| `OTP_INVALID` / `OTP_EXPIRED` | 422 | Wrong or expired code, or too many attempts |
| `PAYLOAD_TOO_LARGE` | 413 | Upload above the limit for its purpose |
| `UNSUPPORTED_FILE_TYPE` | 415 | Detected type not allowed for that purpose |
| `RATE_LIMITED` | 429 | Too many requests; a `Retry-After` header is set |
| `PAYMENT_PROVIDER_ERROR` | 502 | Razorpay or another provider failed; safe to retry |
| `INTERNAL` | 500 | Anything unexpected. Logged with the request ID; no details are sent to the client. |

### 4.5 Idempotency

The endpoints marked **🔁** in section 8 require an `Idempotency-Key: <uuid>` header. The frontend makes a key once per user action and reuses it on retries.

- The key is stored with scope `<actor>:<method> <route>` and a hash of the body ([database.md](database.md) `idempotency_keys`, kept 24 h).
- **Same key, same body:** the first response is returned again; nothing runs twice.
- **Same key, different body:** `422 IDEMPOTENCY_KEY_REUSED`.
- **Same key while the first request is still running:** the second one waits briefly, then gets `409 REQUEST_IN_PROGRESS`.

How it works:
- The key row is inserted as the **first statement of the business transaction**, and the answer is saved in it just before commit. If PHP dies half-way, both disappear, and a retry runs cleanly.
- A second request with the same key waits on that row. A lock timeout here means `REQUEST_IN_PROGRESS` and is not retried; a duplicate-key error means the first one finished, so its saved answer is returned.
- Refused requests (4xx) are not saved, so the same key can be tried again.
- `<route>` is the real path, including IDs.
- For `POST /store/orders` the saved answer is the order. The `payment` part is built again with the same code as `/payment/retry`.

### 4.6 Concurrency
- **Edits** of products (including images and specs), variants, prices, purchases and roles send `version`. A stale version gives `409 VERSION_CONFLICT`.
- **Status steps** send the status they expect to move from (`from`). If someone else moved it first, the answer is `409 INVALID_STATUS_TRANSITION`.

### 4.7 Response headers

| Header | Value |
|---|---|
| `X-Request-Id` | On every response (also logged) |
| `Cache-Control` | `private, no-store` for every `/store`, `/account`, `/auth`, `/crm` response (prices depend on who is asking) |
| `Vary` | `Cookie` on catalogue responses |
| `Retry-After` | On `429` |

### 4.8 Same-origin only (CSRF protection)
- Cookies are `SameSite=Lax`, `HttpOnly`, `Secure`, `Path=/`, with the `__Host-` prefix.
- **In development only** (`APP_ENV = local`), cookies have a plain name (`sv_staff`, `sv_session`) without `Secure`, and the origin is compared with the `X-Forwarded-Host` that `next dev` sends. That lets a phone on the same Wi-Fi log in. Production never does this.
- **Every non-GET request** must carry an `Origin` header equal to `APP_ORIGIN` (or `Sec-Fetch-Site: same-origin`); otherwise `403`.
- Non-GET requests must use `Content-Type: application/json`, except upload routes (`multipart/form-data`). A request with nothing to say (log out, delete) may leave the body away; that counts as `{}`.
- GET requests never carry out a user's action. They may only do housekeeping: extend a session, note the last seen cart price, expire an overdue unpaid order, and save an invoice PDF on its first download.
- **No CORS:** the API sends no `Access-Control-*` headers.
- `/webhooks/*` skips the origin check and is verified by signature instead.

### 4.9 Rate limits

| What | Limit | Keyed by |
|---|---|---|
| `POST /auth/otp/send` | 1 per 60 s and 5 per hour per mobile; 20 per hour per IP | mobile, IP |
| `POST /auth/otp/verify` | 5 wrong codes per challenge, then the challenge is dead | challenge |
| `POST /auth/login`, `POST /crm/auth/login` | 10 per 15 min per IP + identifier | IP, identifier |
| `POST /crm/auth/password/change` | 10 per 15 min | staff member |
| Sign-up / application uploads | 20 per hour | verification token or session |
| `POST /store/orders` | 30 saved orders per hour; refused tries count only towards the general limit | user |
| `GET /store/search/suggest` | 60 per min | IP |
| `POST /store/enquiries` | 5 per hour per mobile; 20 per hour per IP | mobile, IP |
| Everything else | 300 per min per session (600 for staff) | session or IP |

- **Caller's IP:** `REMOTE_ADDR`. `X-Forwarded-For` is ignored, because anyone can fake it. This changes only if a known proxy such as Cloudflare is put in front. With `next dev` or `next start` forwarding `/api`, every visitor has the address of that server and shares one limit, so on the live site the web server must send `/api` to PHP itself. The website's own program also calls the API for each page: visitors without a login share the limit of its address, so it asks for the catalogue at most once every two seconds. A buyer who is logged in has a limit of their own.
- **Counters are saved on their own** (rate limits, failed logins, wrong OTP tries), outside the business transaction, so a rollback can't undo them.

**Account lockout:** after 5 failed logins in a row, the account is locked for 15 minutes. Successful login resets the counter. For a staff account the transaction that locks it also puts one `account.locked` email per address into the outbox (7.12).

### 4.10 Access levels used in section 8

| Access | Meaning |
|---|---|
| `public` | No login needed (still rate-limited) |
| `viewer` | No login needed. If a store session exists it is used, e.g. to choose the price. |
| `verification` | Needs a valid OTP verification token (`X-Verification-Token` header or body field) |
| `application` | Store session with scope `RETAILER_APPLICATION` (pending or rejected retailer) |
| `buyer` | Store session with scope `FULL` (active customer or approved retailer) |
| `retailer` | `buyer` and an approved retailer |
| `staff` | Any active staff session (password change done) |
| `staff:<permission>` | Staff whose role has that permission |
| `signature` | Verified by an HMAC signature (webhooks) |

### 4.11 The router

`routes.php` lists every endpoint with its access level, validators and handler. For each request the router does, in order:
1. Request ID.
2. Origin check.
3. Load the session.
4. Rate limit, counted per login. It comes after the session on purpose: a made-up cookie must not get a counter of its own.
5. Check the access level and the permission.
6. Parse and validate params, query and body with the endpoint's validator.
7. Idempotency (4.5).
8. Call the handler.
9. Map `AppError`s to the error shape.
10. Log the outcome.

```php
// backend/src/routes.php
'POST /crm/orders/{id}/status' => [
    'access'  => ['staff' => 'orders.update_status'],
    'params'  => ['id' => 'uuid'],
    'body'    => OrderStatusChangeValidator::class,
    'handler' => fn (Request $r) =>
        $orderService->changeStatus($r->actor, $r->params['id'], $r->body, $r->ctx),
],
```

A validator reads each value with a rule of `Input` (`$in->mobile('phone')`), which collects all mistakes and answers them together.

Services check permissions again with `$actor->assertCan('orders.update_status')`. That way a cron script or a future endpoint calling the service can't skip the check.

### 4.12 PHP and database settings
- **Database connection:** as described in [database.md §8](database.md): UTC, strict mode, `READ COMMITTED`, real prepared statements, no persistent connections. Deadlocks run the whole transaction again, up to 3 times. A duplicate-key error (1062) becomes `409 CONFLICT`.
- **Time:** PHP runs in UTC. The financial year and cron times are worked out in `Asia/Kolkata`.
- **php.ini** (cPanel → MultiPHP INI Editor): `display_errors = Off`, `upload_max_filesize = 12M`, `post_max_size = 13M`, `memory_limit = 256M`.
- **Fatal errors** are caught by a shutdown handler, logged, and answered as the normal `INTERNAL` error.

---

---

## 5. Authentication and sessions

### 5.1 Sessions

| | Store (`__Host-sv_session`) | CRM (`__Host-sv_staff`) |
|---|---|---|
| Table | `user_sessions` | `staff_sessions` |
| Token | 32 bytes from `random_bytes()` (base64url) in the cookie; only its SHA-256 is stored | same |
| `FULL` lifetime | 30 days, extended on use (at most once a day); hard limit 90 days. The cookie itself gets 90 days (`StoreSessions::COOKIE_SECONDS`), because it is sent only once; the table decides. | 2 h idle, 12 h hard limit |
| `RETAILER_APPLICATION` lifetime | 30 minutes | — |
| Rotation | A new token on every login and on scope change | New token on every login |
| Extra | PHP's own `$_SESSION` is not used | same |
| Revoked when | logout; password change/reset (all other sessions); account disabled; retailer suspended | logout; password reset by Owner; deactivated; role changed (forces re-login) |

The two cookies are separate: a store session can never open a CRM page or endpoint, and the other way round.

### 5.2 Store login (`POST /auth/login`)

**Built so far** (`BuyerAccountService.php`): customers register with name, mobile, email and password, and log in with `{ email, password }`. The mobile number isn't checked by SMS, so `mobileVerifiedAt` stays empty. Retailers, approved or not, get `403 FORBIDDEN`: the website shows customer prices only. Steps 1 to 5 describe the full plan.

1. **Find the user.** Look up the user by mobile (normalised to `+91…`) or email (lower-case). If there is no such user, still check against a dummy bcrypt hash (cost 12) so the response time is the same, then answer "Mobile/email or password is wrong".
2. **Check lockout and password.** If the account is locked, refuse. Check it with `password_verify()`; on failure increase `failedLoginCount` (lock at 5).
3. **Check the account.** A disabled account gives `ACCOUNT_DISABLED`.
4. **Retailers that are not approved:**
   - **`PENDING` or `REJECTED`:** create a `RETAILER_APPLICATION` session (30 min) and answer `403` with `RETAILER_PENDING` or `RETAILER_REJECTED` plus `redirectTo: "/retailer/application"`. That session can only use `/retailer-application/*`.
   - **`SUSPENDED`:** `403 RETAILER_SUSPENDED`, with no session.
5. **Everyone else:** create a `FULL` session, reset the counter, set `lastLoginAt`, and return the viewer. For a retailer, lock the profile row and check the status again in the same transaction, or a login that overlaps a suspension leaves a session that works again after the reactivation.

### 5.3 OTP
- `POST /auth/otp/send { mobile, purpose }`:
  1. Make a 6-digit code with `random_int()` and store its HMAC-SHA256 (key `OTP_SECRET`). It is valid for 10 minutes.
  2. Send it by SMS **directly**; OTPs don't wait for the outbox.
  3. **`SIGNUP` with a number that already has an account:** `409 CONFLICT` "This number is already registered. Log in or reset your password."
  4. **`PASSWORD_RESET`:** always answers "If an account exists, we've sent a code", so the endpoint can't be used to find accounts. The response time must not give it away either: answer first and send after (7.12), or take the same minimum time in both cases.
- `POST /auth/otp/verify { mobile, purpose, code }`:
  - Compare with `hash_equals()`; 5 wrong tries kill the challenge.
  - On success, issue a **verification token** (random; stored hashed) valid for 60 minutes for `SIGNUP` and 15 minutes for `PASSWORD_RESET`. It is single-use: marked used when the sign-up or reset succeeds.
- **DLT requirement:** Indian SMS rules (TRAI DLT) require a registered sender ID and pre-approved templates. Register them **before launch**; approval can take several days.

### 5.4 Passwords
- Use at least 8 characters and reject the 10,000 most common passwords of that length, in any mix of capital and small letters (`backend/src/Auth/common-passwords.txt`). The bcrypt helper rejects null bytes and passwords longer than 72 bytes during hashing and verification.
- **Changing your own password** needs the current one and revokes all other sessions.
- **Staff passwords:**
  - The Owner can reset a staff password. That makes a temporary password, shown once, and sets `mustChangePassword`.
  - The temporary password is in that one answer only. The endpoints that make one (`POST /crm/staff`, `…/reset-password`) are not idempotent, because the idempotency table keeps answers.
  - A login checks the password and the status again on the locked staff row before it starts a session, so a reset or a deactivation in the same moment wins.
  - Until the password is changed, every CRM endpoint except `/crm/auth/me`, change-password and logout answers `PASSWORD_CHANGE_REQUIRED`.
- **Phase 2:** two-step login (TOTP) for Owner and Manager.

### 5.5 Who is the viewer? (price decision)

```php
// backend/src/Auth/Viewer.php
final class Viewer
{
    public function __construct(
        public readonly string $kind,        // 'VISITOR' | 'USER'
        public readonly string $buyerType,   // 'CUSTOMER' | 'RETAILER'
        public readonly ?string $userId = null,
        public readonly ?string $name = null,
    ) {}
}

// buyerType is RETAILER only when ALL are true:
//   user.type = RETAILER, user.status = ACTIVE, retailer_profiles.status = APPROVED, session.scope = FULL.
// It is re-read from the database on every request (never trusted from a cookie or the client).
```

---

## 6. Authorization (RBAC)

### 6.1 Permission keys

Defined once in `backend/src/Rbac/Permissions.php`, seeded into `permissions` ([database.md §10](database.md)), and used in section 8.

| Key | Allows |
|---|---|
| `dashboard.view` | See the dashboard (tiles are filtered by the other permissions) |
| `catalog.view` | View products, categories, stock and stock history |
| `catalog.edit` | Create and edit products, variants (not prices), images, specs and categories; publish, unpublish and archive |
| `prices.edit` | Set MRP, customer price and retailer price |
| `cost_price.view` | See `costPricePaise` on products and inventory. Without it, the field is **removed from responses**, not just hidden. |
| `stock.adjust` | Manual stock adjustments |
| `purchases.view` | View vendors and purchases (including their amounts) |
| `purchases.manage` | Add and edit vendors; create, edit, receive and cancel purchases |
| `orders.view` | View orders, invoices and packing slips |
| `orders.update_status` | Move orders forward, add or correct delivery details, add notes, record returns |
| `orders.cancel` | Cancel orders |
| `enquiries.view` | View messages and quote requests from the website |
| `enquiries.manage` | Change their status, give them to someone and add notes |
| `payments.record` | Record payments received (COD / bank transfer) and refunds |
| `customers.view` | View customers, retailers, retailer documents and review history |
| `retailers.approve` | Approve, reject, suspend and re-activate retailers |
| `activity.view` | View the activity log |
| `staff.manage` | Staff accounts and roles |
| `settings.manage` | Settings |

> **Point to confirm with the client:** the info.md matrix lets Store/Inventory staff create purchases but not "see cost prices". Purchase entries necessarily show what was paid. As written, `cost_price.view` hides the **current cost on products and inventory**, while anyone with `purchases.view` sees the amounts on purchase entries. If purchase amounts must be hidden from Store staff too, they would need to receive stock without entering costs, and Accounts would fill the costs in later.

### 6.2 Rules
- **Every check happens on the server:** in the router and again in the service (`$actor->assertCan()`). The static CRM pages are public files, so nothing in the browser counts as a check.
- **Permission caching:** a staff member's permissions are loaded with the session on each request (one indexed query). Role edits take effect on the next request, and a role change on a staff member revokes their sessions.
- **Owner safety:** the Owner role (`isSystem`) can't be edited or deleted. The last active Owner can't be deactivated, demoted or have their role changed. Only an Owner may give the Owner role to somebody, or edit, deactivate or reset the password of an Owner.
- **Nobody hands out more than they have:** staff can only put permissions they hold themselves into a role, and only give a role whose permissions they all hold. The same goes for resetting a password, because the new one is shown to them. Without this, `staff.manage` would quietly mean Owner.
- **Self-protection:** staff can't change their own role or deactivate themselves. Except for an Owner, nobody can edit or delete the role they have.
- **A role stronger than your own is closed to you:** it can't be given, edited or deleted, and the people who have it can't be edited, deactivated or reset.
- **One lock:** `App\Rbac\StaffPolicy::begin()` starts every change to staff and roles. It locks the row of the Owner role and reads the caller's login, role and permissions again, so these changes run one after the other and never go by rights that were just taken away. That also keeps the last active Owner: only an active Owner may touch an Owner, and never themselves.
- **Buyer ownership:** buyer endpoints only ever touch the caller's own records. Order lookups use `orderNumber` **and** `userId`; a mismatch gives `404`, not `403`.

---

## 7. Business logic

### 7.1 Pricing (`PricingService.php`)
- Stored prices **exclude GST** (database.md §1).
- **Price for a viewer:** `buyerType === "RETAILER" ? retailerPricePaise : customerPricePaise`. A variant with no price set yet is not purchasable and is never shown on the store.
- **Price including GST:** `ex + divRoundHalfUp(ex × gstRateBp, 10000)` (7.2).
- **Display:** `settings.pricing.customerDisplay` / `retailerDisplay` (`INCL_GST` or `PLUS_GST`) gives the `ViewerPrice` shape in frontend.md §6.4. `retailComparePaise` is filled only for approved retailers. `mrpPaise` is sent only if it is above the customer price, converted the same way as the display price.
- **Viewer DTO rule:** `toViewerProduct()` is the only function that turns a variant into an API/page shape for the store. It outputs exactly one price and never `costPricePaise` or the other buyer type's price. Unit tests check this with snapshots.
- **CRM "enter incl. GST" helper:** `ex = divRoundHalfUp(incl × 10000, 10000 + rate)` (`Gst::priceExGst`). A few figures can't be reached: at 18% nothing gives exactly ₹999.03. So work the price out with GST again, and when it differs from what was typed, say so: "Customer will pay ₹999.04".

### 7.2 GST (`TaxService.php`)
- **Tax type:**
  - delivery address state = company state (`"24"`, Gujarat) → `INTRA_STATE` (CGST + SGST);
  - otherwise → `INTER_STATE` (IGST).
- **Per line:**
  - `taxable = unitPrice × qty`.
  - Intra-state: CGST = SGST = `divRoundHalfUp(taxable × rate, 20000)`.
  - Inter-state: IGST = `divRoundHalfUp(taxable × rate, 10000)`.
- **Delivery charge:** taxable at `settings.delivery.gstRateBp`. The accountant must confirm the rate for delivery charges billed with goods.
- **Total** = subtotal + delivery + all taxes.
- **Round-off:** if `settings.orders.roundTotalToRupee`, `rounded = divRoundHalfUp(total, 100) × 100`, and `roundOffPaise = rounded − total` (can be negative).
- **One paisa differences:** CGST and SGST are rounded separately, so a ₹999.00 price can total ₹998.99 within Gujarat. Rounding to the rupee hides this; otherwise ask the accountant.
- **Rounding** uses whole numbers only:

```php
/** Whole-number division, half rounded up. For values of 0 and above. */
function divRoundHalfUp(int $a, int $b): int
{
    return intdiv(2 * $a + $b, 2 * $b);
}
```

- **Money never touches decimals:** no `/`, `round()` or `floor()` on paise. PHP integers are 64-bit, so these sums are exact. MySQL returns `SUM()` as text, so cast it with `(int)`.
- All of this lives in `backend/src/Support/Gst.php` with table-driven unit tests: 0/5/18/40%, odd paise, intra/inter, round-off.

### 7.3 Cart (`CartService.php`)
- **The cart stores only variant and quantity.** Prices are computed on every read for the current viewer.
- **Each line returns a notice:**
  - `PRICE_CHANGED` (the price differs from `seenUnitPricePaise`, which is then updated);
  - `OUT_OF_STOCK`;
  - `ONLY_N_LEFT`;
  - `UNAVAILABLE` (unpublished, archived or no price).
- **Quantity:** 1 to 9,999, and never above current stock (it is capped, and the line gets a notice).
- **Merge** (`POST /store/cart/merge`): add the guest quantities to the server cart, cap them, skip unavailable variants, and report what was skipped.
- **Preview** (`POST /store/cart/preview`): prices a guest cart for the current viewer **without saving anything**.

### 7.4 Checkout and placing an order (`CheckoutService.php`)

**Built so far** (`OrderService::place`): the website takes no payment. The body is `{ addressId, items: [{ variantId, quantity, note? }], invoiceBusinessName?, invoiceGstin?, customerNote? }`, and the cart stays in the browser. In one transaction it checks the address, takes the stock, copies names, prices and GST from the catalogue, takes the number, and saves the order as `PLACED`, `UNPAID` and `ON_CONFIRMATION`. If one line can't be sold, nothing is saved and the answer is `409 OUT_OF_STOCK`. The answer is `{ orderNumber }`. A retry with the same `Idempotency-Key` gets the same order. The quote, online payment and carts on the server below are not built.


**Quote** (`POST /store/checkout/quote`):
- Takes the address and payment method; returns lines, delivery charge, tax split, round-off, total and the payment methods allowed for that pincode.
- Returns problems as data instead of errors (out of stock, unavailable, undeliverable pincode).

**Place order** (`POST /store/orders` 🔁), body:

```json
{
  "addressId": "…",
  "paymentMethod": "ONLINE",
  "invoiceGstin": null,
  "invoiceBusinessName": null,
  "customerNote": null,
  "expectedTotalPaise": 118000
}
```

**Before the transaction:**
1. Re-read the viewer from the database. A retailer must still be approved.
2. Load settings:
   - payment method enabled;
   - COD allowed for this pincode prefix;
   - pincode serviceable.
3. Load the cart. It must not be empty.
4. **GSTIN on the invoice:** for retailers it is always their own GSTIN and business name. For customers it is optional and, when given, checked for format and check digit.
5. Expire overdue unpaid orders that hold any variant in this cart (section 10), so they don't block the stock. The quote does this too.

**In one transaction** ([database.md §8](database.md)):
1. Lock the buyer's cart row (`FOR UPDATE`) and read its lines, so two open tabs can't order the same cart twice. If it is now empty, stop. Then decrease stock per line, in variant-ID order, with `UPDATE … SET stockOnHand = stockOnHand - :qty WHERE id = :id AND isActive = 1 AND stockOnHand >= :need`. If `rowCount()` is 0, abort with `OUT_OF_STOCK` and the available quantities. Otherwise read `stockOnHand` for `stockAfter`. The variant's `version` is not raised.
2. Re-read the variants and products (published, not archived, active, priced) and compute lines and totals (sections 7.1–7.2).
3. If `total ≠ expectedTotalPaise`, abort with `PRICE_CHANGED` and a fresh quote.
4. Insert:
   - the order (`SV-` + the next `document_sequences["ORDER"]` value, zero-padded to 6; taken this late because it makes other checkouts wait) with copies of the address, GSTIN and tax type;
   - the items;
   - stock movements (`ORDER_PLACED`, with `stockAfter`);
   - order event(s).
5. Set the status by payment method:
   - **ONLINE:** `AWAITING_PAYMENT`, `paymentDueBy = now + settings.payments.paymentWindowMinutes` (30).
   - **COD:** `PLACED`, `placedAt = now`, notifications `order.placed` (buyer) and the staff alert.
6. Empty the cart.

**After commit (ONLINE):** create the Razorpay order (section 7.5) and return its checkout parameters. If Razorpay fails, the order still exists. The response says `payment: null` with `paymentError`, and the buyer uses **Try again** (`/payment/retry`). Expiry (section 10) cleans up if they never pay.

Response:

```json
{
  "orderNumber": "SV-000123",
  "status": "AWAITING_PAYMENT",
  "totalPaise": 118000,
  "payment": {
    "provider": "RAZORPAY",
    "keyId": "rzp_live_…",
    "razorpayOrderId": "order_…",
    "amountPaise": 118000,
    "currency": "INR",
    "timeoutSeconds": 1680,
    "prefill": { "name": "…", "email": "…", "contact": "+91…" }
  }
}
```

### 7.5 Payments: Razorpay (`PaymentService.php`)

**Create:**
1. Call `POST /v1/orders` with `{ amount: totalPaise, currency: "INR", receipt: orderNumber, notes: { orderId } }`.
2. Save a `payments` row (`CREATED`, `providerOrderId`).
3. Set the Checkout `timeout` to the seconds left until `paymentDueBy` minus 2 minutes, so the payment window closes before the order expires.
4. **Automatic capture** must be on in the Razorpay dashboard.

**Verify** (`POST /store/orders/{orderNumber}/payment/verify` 🔁, called by the browser after Checkout succeeds):
1. Check that the order belongs to the caller and that `razorpayOrderId` matches its payment row.
2. Check the signature: `HMAC_SHA256(razorpayOrderId + "|" + razorpayPaymentId, RAZORPAY_KEY_SECRET)` against `razorpaySignature`, compared with `hash_equals()`.
3. Fetch the payment from Razorpay and confirm `status = captured` and `amount = totalPaise`.
4. Call `markPaid()`.

**Webhook** (`POST /webhooks/razorpay`):
1. Read the **raw** body with `file_get_contents('php://input')`, before any JSON decoding, and check `X-Razorpay-Signature` = `HMAC_SHA256(rawBody, RAZORPAY_WEBHOOK_SECRET)` with `hash_equals()`.
2. Insert into `payment_webhook_events` keyed by the `x-razorpay-event-id` header. If the event is already there **and `processedAt` is set**, answer `200` and do nothing. If `processedAt` is empty, the last try failed, so process it again. Otherwise a failed event would be ignored on retry and the payment lost.
3. Handle the event:

   | Event | Action |
   |---|---|
   | `payment.captured`, `order.paid` | `markPaid()` |
   | `payment.failed` | Mark the payment row `FAILED` with the reason; the order stays awaiting payment until expiry |
   | `refund.processed` | Add a staff-only order event ("Refund rfnd_… processed in Razorpay; record it") unless it is already recorded |
4. Set `processedAt` and answer `200` when done, or save `error` and answer `500` so Razorpay retries. Answer before sending any email or SMS; Razorpay only waits a few seconds.

**`markPaid(providerOrderId, providerPaymentId)`**, in one transaction, with the order locked (`FOR UPDATE`). The captured amount must equal the order total, whichever way the call came (verify, webhook or expiry). If it doesn't, record the payment and alert staff, but don't mark the order paid.

| Order state found | What happens |
|---|---|
| `AWAITING_PAYMENT` | Payment `CAPTURED`; order `PLACED` with `placedAt`; `paymentStatus = PAID`; event; notifications `order.placed` + staff alert |
| Already `PAID` with this payment | Nothing (repeat call) |
| Already `PAID` with **another** payment (paid twice) | Record the new payment as `CAPTURED`; order event "Duplicate payment pay_…: refund it" (staff only); staff alert email |
| `CANCELLED` (paid after expiry) | Record the payment `CAPTURED`; `paymentStatus = REFUND_PENDING`; staff-only event and staff alert "Payment received for cancelled order: refund it". Stock is **not** taken again. |

**Refunds in v1:** made by staff in the Razorpay dashboard, then recorded in the CRM (section 7.7). Automatic refunds through the API are a phase 2 item.

### 7.6 Order status steps (`OrderService.php`)

**Built:** every step and cancellation until `PACKED`. Messages to the buyer are queued, but nothing sends them yet (7.12). **Not built:** `proofUploadId`, correcting delivery details, "came back undelivered", payments, refunds, returns, and the invoice and packing slip PDFs.


`POST /crm/orders/{id}/status` with `{ "from": "PACKED", "to": "DISPATCHED", "note": "…", "delivery": { … } }`.

| From → To | Who | Required in the request | Side effects (same transaction) |
|---|---|---|---|
| `AWAITING_PAYMENT` → `PLACED` | system only (`markPaid`) | — | see 7.5 |
| `PLACED` → `CONFIRMED` | `orders.update_status` | — | `confirmedAt`; notify buyer `order.confirmed` |
| `CONFIRMED` → `PACKED` | `orders.update_status` | — | `packedAt` |
| `PACKED` → `DISPATCHED` | `orders.update_status` | `delivery.method`; `carrierName` + `trackingNumber` for COURIER/TRANSPORT; `vehicleNumber` for OWN_VEHICLE; `expectedDeliveryDate`; `ewayBillNumber` (12 digits) when the consignment is over ₹50,000 | `dispatchedAt`; **invoice number taken** (7.8); delivery details saved on the order and in the event; notify buyer `order.dispatched` with tracking |
| `DISPATCHED` → `OUT_FOR_DELIVERY` | `orders.update_status` | — | `outForDeliveryAt` (optional step) |
| `DISPATCHED` / `OUT_FOR_DELIVERY` → `DELIVERED` | `orders.update_status` | optional `receiverName`, `proofUploadId` | `deliveredAt`; notify buyer `order.delivered`. COD stays `UNPAID` until a payment is recorded. |
| `AWAITING_PAYMENT`, `PLACED`, `CONFIRMED`, `PACKED` → `CANCELLED` | staff `orders.cancel` | `reason` | see 7.7 |
| `DISPATCHED`, `OUT_FOR_DELIVERY` → `CANCELLED` ("Came back undelivered") | staff `orders.cancel` | `reason` | see 7.7. To be confirmed by the client (info.md Q17). |
| `PLACED`, `CONFIRMED` → `CANCELLED` | the buyer (up to `settings.orders.buyerCanCancelUntil`) | `reason` (from the list) | see 7.7 |

Any other move gives `409 INVALID_STATUS_TRANSITION`. Steps can't be skipped, except the optional `OUT_FOR_DELIVERY`.

**Dispatch needs the company GSTIN.** While it is blank in Settings, dispatch is refused with `422 VALIDATION_FAILED`, because it uses up a permanent invoice number.

**Delivery details after dispatch:** `PATCH /crm/orders/{id}/delivery` fixes typos in them. The change is recorded as an event, and the buyer sees the new values.

### 7.7 Cancelling, payments received, refunds, returns

**Cancel** (buyer or staff), in one transaction:
1. Lock the order and check the transition.
2. Put stock back with `ORDER_CANCELLED` movements.
3. Set `cancelledAt`, `cancelledBy` and `cancelReason`.
4. If the order was `PAID`, set `paymentStatus` to `REFUND_PENDING`.
5. Write the event and notify `order.cancelled` (and alert staff if a refund is needed).

**Came back undelivered** (staff, same endpoint, from `DISPATCHED` or `OUT_FOR_DELIVERY`): the same steps. The invoice and its number are kept, and the accountant issues a credit note by hand.

**Payment received** (`POST /crm/orders/{id}/payments` 🔁, `payments.record`):
- Body: `{ amountPaise, method: "CASH" | "BANK_TRANSFER" | "UPI", reference?, receivedOn }`.
- Creates a `MANUAL` payment row (`CAPTURED`).
- When captured payments add up to at least the total, the order becomes `PAID`.

**Refund recorded** (`POST /crm/orders/{id}/refunds` 🔁, `payments.record`):
- Body: `{ amountPaise, gatewayRefundId?, note }`.
- Refunds can never add up to more than what was captured.
- When they equal the captured amount, the order becomes `REFUNDED`. Partial refunds (e.g. after a return) leave it `PAID`, with the refund rows listed.

**Return** (`POST /crm/orders/{id}/returns` 🔁, `orders.update_status`, only when `DELIVERED`):
- Body: `{ items: [{ orderItemId, quantity }], note }`.
- Increases `returnedQuantity` (never above the sold quantity), puts stock back with `RETURN` movements, and writes an event. The refund is recorded separately.
- **GST credit notes for returns are not generated in v1.** The accountant issues them manually; automating them is phase 2. The returns policy itself is info.md Q8.

### 7.8 GST invoices (`InvoiceService.php`)

**When:** on `DISPATCHED`, in the same transaction:
1. Compute the financial year in IST (April–March, e.g. `2026-27`).
2. Lock `document_sequences["INVOICE:2026-27"]`, take `nextValue` and increment it.
3. Insert the `invoices` row, numbered `{prefix}/{yy-yy}/{seq:5}` (e.g. `SV/26-27/00001`, ≤ 16 characters), with a copy of the company's name, address, GSTIN and bank details in `companySnapshot`. The PDF may be made weeks later, and must not show details changed since.

The numbers are gapless because the sequence row is updated in the dispatch transaction.

**Rendering:**
- PHP builds the PDF with Dompdf on the **first download**, saves it in private storage and sets `invoices.pdfUploadId`. Later downloads send the saved file.
- The invoice row is locked meanwhile, so two first downloads make one file.
- Dompdf may not load anything from the internet, every value is escaped, and the font must contain ₹.

**What the invoice shows** (tax invoice):
- **Supplier:** name, address and GSTIN.
- **Invoice:** number and date.
- **Recipient:** name and address, and their GSTIN when present.
- **Place of supply:** state name and code.
- **Each line:** HSN, description, quantity, unit, rate, taxable value, and the GST rate with its CGST/SGST or IGST amounts.
- **Totals:** delivery charge, round-off, and the total in figures and in words.
- **Footer:** "Reverse charge: No", the bank details, and an "Authorised signatory" line.

**Ask the accountant before launch:**
- whether **e-invoicing (IRN)** applies, which depends on the company's turnover; if it does, integrate the e-invoice API in phase 2;
- how **e-way bills** will be made (by hand on the portal for v1; the number is stored at dispatch).

### 7.9 Stock and purchases (`StockService.php`, `PurchaseService.php`)
- **Stock changes** only through the functions in this service, which always write the movement row in the same transaction (database.md §8). Nobody updates `stockOnHand` directly anywhere else, and a test fails if any other file writes to it. The one exception is the order placement `UPDATE` (7.4), which also lives in `StockService.php`.
- **Manual adjustment** (`POST /crm/inventory/adjustments` 🔁):
  - Body: `{ variantId, quantityChange, reason, note }`. `quantityChange` is not 0, and stock can't go below 0.
  - A reason is required, and `note` is required when the reason is `OTHER`.
  - Written to the audit log.
  - A discontinued variant can be adjusted too, because what is left of it can still break.
- **`receive()`** adds what a purchase brought. It must run inside the transaction of `PurchaseService`, sorts the lines by variant ID and leaves the audit entry to its caller. If one line fails, nothing of the receipt is saved. The time of a movement is taken once the variant's row is locked, so the history is in the order of the balances.
- **`sell()` and `putBack()`** take and return the goods of an order, inside the transaction of `OrderService`. `return` is not built yet.
- **Purchases:**
  - **Locks:** always the purchase, the vendor, products, variants (both by ID) and the number, so two staff never wait for each other.
  - **Draft:** fully editable. An edit sends the whole draft, and totals are recomputed on save. Per line: `taxable = quantity × cost`, and the tax is rounded once, half up (`Gst::line` without the split into CGST and SGST, which only the vendor's bill needs). The GST rate comes from the product at each save; the line keeps it.
  - **Receive** (🔁): lock the draft; for each item, raise stock, set the variant's `costPricePaise`, and write a `PURCHASE_RECEIVED` movement; mark it `RECEIVED`; write the audit log. After that the purchase can't be edited.
  - **Cancel:** drafts only. Who cancelled it comes from the activity log.
  - **Duplicates:** the same vendor invoice number twice for a vendor gives `409 CONFLICT`.

### 7.10 Uploads and files (`UploadService.php`)

| Purpose | Allowed types (by content) | Max size | Folder | Who can upload | Who can open |
|---|---|---|---|---|---|
| `RETAILER_DOCUMENT` | PDF, JPEG, PNG | 5 MB | private | `verification` (sign-up) or `application` (re-submit) | `customers.view` |
| `PRODUCT_IMAGE` | JPEG, PNG, WebP | 10 MB | public | `catalog.edit` | everyone |
| `PRODUCT_DATASHEET` | PDF | 10 MB | public | `catalog.edit` | everyone |
| `CATEGORY_IMAGE` | JPEG, PNG, WebP (**no SVG**: it can carry script) | 5 MB | public | `catalog.edit` | everyone |
| `PURCHASE_INVOICE` | PDF, JPEG, PNG | 10 MB | private | `purchases.manage` | `purchases.view` |
| `DELIVERY_PROOF` | JPEG, PNG | 10 MB | private | `orders.update_status` | `orders.view` |
| `INVOICE_PDF` | made by the server | — | private | server | `orders.view`; the buyer of that order |
| `COMPANY_LOGO` | PNG, JPEG | 2 MB | public | `settings.manage` | everyone |

**Processing:**
1. PHP receives the file. Check the upload error and size, then the real type with `finfo`, never the type the browser claims. A file whose content doesn't match is refused (`415`). If the request is larger than `post_max_size`, PHP silently drops everything; detect that from `Content-Length` and answer `413`.
2. **Images** are re-encoded with GD, which removes EXIF and GPS data. Apply the EXIF rotation first, or phone photos end up sideways. Refuse images over 25 megapixels, or over 16,383 pixels on one side (the most WebP can hold), with a clear message. Refuse a picture whose size can't be read. While it decodes a picture, PHP may use 384 MB.
   - **Product images** are saved as WebP in four files, 320, 640, 960 and 1600 px wide (`{uuid}-640.webp`), for the frontend's image loader. A smaller photo is never enlarged, but all four files still exist.
3. **PDFs** must start with `%PDF-`.
4. Compute the SHA-256.
5. Store as `{purpose}/{yyyy}/{mm}/{uuid}.{ext}`, for example `retailer-document/2026/12/0193f….jpg`: private files under `backend/storage/private/`, public ones under `media/`, where PHP is switched off. This path is `uploads.storageKey`. For a product photo it ends in `{uuid}.webp`, which stands for the four files with a width in their names. The original file name is kept only as metadata.
6. Create an `uploads` row with `status = TEMP` and `expiresAt = now + 24 h`.
7. When a record links the file (product images, a retailer submission, a purchase), the row turns `ATTACHED` in that same transaction.

**Private files:** opened through `GET /crm/files/{uploadId}` (or the buyer's invoice endpoint).
1. Check the permission for the file's purpose (table above). A private draft is visible only to its staff uploader until it expires. Other staff with the view permission can open it once attached. Expired drafts return `404` even before cleanup. A retailer document opens only while the application uses it: after a replacement the old file returns `404` for everyone.
2. PHP sends the file itself, with `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store` and the right `Content-Type`. The path comes from the database, never from the request.
3. Staff previews are sent `inline`, so the CRM can show a document next to the retailer's details. With `?download=1`, and for buyers' invoices, it is an `attachment`. Both filename variants use a cleaned name and the extension of the verified MIME type.

Private files have no address of their own, so a copied link is useless without a login.

**Malware scan** (ClamAV) for uploaded documents is a phase 2 item.

### 7.11 Retailer sign-up and review (`RetailerService.php`)

**Sign-up** (`POST /auth/signup/retailer`):
1. Validate the whole body with the retailer sign-up validator (same rules as frontend.md §10). In particular:
   - the GSTIN passes its format and check digit, and its state code is valid;
   - the PAN equals GSTIN characters 3–12.
2. **In one transaction:**
   - create the user (`RETAILER`, `mobileVerifiedAt` set);
   - create the profile (`PENDING`);
   - link the 3 required uploads and the optional one (they must be `TEMP`, uploaded with this same verification token, and of the right kind) as `retailer_documents`;
   - write the review event (`null → PENDING`);
   - mark the token used;
   - queue a notification to staff (`retailer.submitted`).
3. Answer with a `RETAILER_APPLICATION` session (they see the status page) and `redirectTo`.

**GSTIN check digit** (in `backend/src/Support/Gstin.php`):
- Map characters `0–9` to 0–9 and `A–Z` to 10–35.
- For the first 14 characters, multiply each value by 1, 2, 1, 2, … in turn. Add up `intdiv(product, 36) + (product % 36)` for each.
- The check value is `(36 − sum % 36) % 36`, mapped back to a character. It must equal character 15.

**Checks shown to staff** (computed on read): GSTIN format ✓, check digit ✓, PAN matches ✓, and "GSTIN state code = address state" ✓/✗. The last one is a warning, not a block.

**Status changes:**

| From → To | Who | Effects |
|---|---|---|
| `PENDING` → `APPROVED` | `retailers.approve` | Needs the 3 required documents to be active. `reviewedBy` and `reviewedAt` set; notify `retailer.approved`; revoke application sessions (they log in again to get a `FULL` session). |
| `PENDING` → `REJECTED` | `retailers.approve` | Reason required; notify `retailer.rejected` with the reason |
| `REJECTED` → `PENDING` | the retailer (`PUT /retailer-application`) | Edited fields and replacement documents; old documents of the same kinds are marked `supersededAt`; `submissionCount + 1`; notify staff |
| `APPROVED` → `SUSPENDED` | `retailers.approve` | Reason required; **revoke all the user's sessions**; carts re-price as a visitor on the next read |
| `SUSPENDED` → `APPROVED` | `retailers.approve` | Notify `retailer.reactivated` |

Every change writes a `retailer_review_events` row and an `audit_logs` row. The change locks the profile row first and compares its status with `from` and its `updatedAt` with the one the reviewer saw, so of two people who decide at the same moment one gets the `409` and nothing is written or sent twice.

Built so far: the staff side (queue, detail, the four changes and their messages in the outbox). The sign-up and the resubmission are part of the store. The resubmission has to lock the profile row first too and set its `updatedAt`, or an approval could overlap a change of the documents.

### 7.12 Notifications (`NotificationService.php`)
Built so far: putting the messages about a retailer's status and about a locked staff account into the outbox. Nothing sends them yet.

- **The outbox:**
  - Business transactions insert `notifications` rows.
  - PHP tries to send them right after the commit. Where the server has `fastcgi_finish_request()`, the buyer gets the answer first and doesn't wait for the mail server.
  - Cron retries what is left: 5 tries in all, at least 15, 30, 60 and 240 minutes apart. After the last one the row is `FAILED` and the staff alert address gets an email.
  - **Claim first, then send** (database.md §8): only the run that claims the row sends it, so the request and cron never both do. The claim also sets the time of the next try, so a crash needs no clean-up. A crash between sending and marking `SENT` can repeat one message; that is accepted.
  - SMTP and SMS calls give up after 10 seconds.
  - Messages queued before sending was switched on are marked `FAILED` with the note "skipped", so old and demo messages don't go out.
  - OTP SMS is the only message that skips the outbox.

| Template | Channels | To |
|---|---|---|
| `otp.signup`, `otp.password_reset` | SMS (direct) | mobile |
| `retailer.submitted` | Email | staff alert emails |
| `retailer.approved`, `retailer.rejected`, `retailer.reactivated` | SMS + Email | retailer |
| `order.placed` | Email (buyer); Email (staff alert) | buyer, staff |
| `order.confirmed`, `order.dispatched`, `order.cancelled` | SMS + Email | buyer |
| `order.delivered` | Email | buyer |
| `payment.needs_refund` | Email | staff alert emails |
| `account.locked` | SMS or Email (buyer); Email (staff account) | the buyer; for a staff account the staff alert emails, or every active Owner when none are set |

- SMS text must match the DLT-approved templates word for word, and email templates are plain and readable.
- Turning SMS or WhatsApp off is controlled by `settings.notifications` (info.md Q7). WhatsApp (Meta template messages) is phase 2.
- The CRM has no screen for these settings since 1 Jan 2027. The saved values apply, and `PUT /crm/settings/notifications` still changes them. So nobody can change the staff alert emails in the CRM itself.

### 7.13 Activity log (`AuditService.php`)
Written in the same transaction as the change, with `before` and `after` showing only the changed fields.

| Area | Actions |
|---|---|
| Prices | `variant.prices_changed` |
| Products | `product.created`, `product.updated` (also photos, specifications and datasheet), `product.published`, `product.unpublished`, `product.archived`, `product.restored`, `variant.created`, `variant.updated` |
| Categories | `category.created`, `category.updated`, `category.deleted`. Entries `brand.…` from before 1 Jan 2027 stay, and can still be read |
| Stock and purchases | `stock.adjusted`, `purchase.created`, `purchase.updated`, `purchase.received`, `purchase.cancelled` |
| Vendors | `vendor.created`, `vendor.updated`, `vendor.deactivated`, `vendor.reactivated` |
| Retailers | `retailer.approved`, `retailer.rejected`, `retailer.suspended`, `retailer.reactivated` |
| Orders | `order.cancelled_by_staff`, `order.refund_recorded`, `order.payment_recorded` |
| Staff and roles | `staff.created`, `staff.updated`, `staff.role_changed`, `staff.deactivated`, `staff.reactivated`, `staff.password_reset`, `staff.password_changed`, `role.created`, `role.updated`, `role.deleted` |
| Settings and logins | `settings.updated`, `staff.login`, `staff.login_failed` |

Order status steps are already recorded in `order_events`, with who and when, and shown on the order itself, so they are not repeated here (info.md §5.9).

**What is never kept:** passwords, tokens, OTPs and keys are taken out before writing. Of bank details only "they changed" is written, because the log can't be cleaned up afterwards.

**What is shown** (`ActivityQueryService.php`): `activity.view` opens the log, and the other permissions still count.
- GSTIN, PAN and bank details are never shown, only that they changed.
- Cost prices need `cost_price.view`; the email and mobile of staff need `staff.manage`; the alert emails need `settings.manage`.
- For vendors, purchases, orders and retailers both the name and the values need the permission of that record. Their names can't be found with the search either.
- Everything else (catalogue, stock, staff, roles, settings) can be read with `activity.view`. The record is a link only for people who may open it.
- IDs of brands, categories, vendors and variants are answered as names.

### 7.14 Settings (`SettingsService.php`)
- Each key has its own validator (database.md §6), and every save writes the audit log. After writing, still inside the transaction, it reads the caller's login and permission again, so a right that was taken away in the same moment undoes the save.
- Settings are read from the database on each request, so there is no cache to clear (frontend.md §4.2). Every reader goes through `SettingsService::read()`.
- **When reading, the saved value is laid over the defaults of its key**, field by field. `seed.php` adds only whole missing keys, so a field that a later version adds to a key isn't in the shop's saved value yet. The defaults are `SettingsService::DEFAULTS`, which `seed.php` uses too.
- **`website.heroProduct`** decides which product opens the home page. `StoreCatalogue::hero()` answers `{ slug, reason }`, or `null` in an empty shop.
  - *Most sold* is the product in the most orders, whatever the quantity, because 90 m of cable is not more of a sale than one panel. Unpaid and cancelled orders and fully returned lines don't count. With the same number of orders, the newer product wins.
  - A day is the last 24 hours, a week 7 days, a month 30 days, by `placedAt`.
  - Without a sale in that time the next longer one counts: day, week, month, all time, and at last the newest product. `reason` is the one that really applied, so the website never calls something a best seller of the day that isn't.
  - Products that are sold out are passed over. If everything is sold out, it is the newest one.
  - Only orders in MySQL count. The website's own orders join them in phase 3 of the [integration plan](website-crm-integration-plan.md).

### 7.15 Listing, filters and search (`CatalogService.php`, `SearchService.php`)
- **Base set:** published, not archived, in the category (including its subcategories) or brand, with at least one active, priced variant.
- **Price filter and price sort** use the **viewer's** price column: the lowest active variant price per product, for the viewer's buyer type.
- **Spec filters:** `opt.Wattage=70 W&opt.Wattage=100 W` means OR within one spec and AND across specs. Matching uses `JSON_CONTAINS(options, ?)` on variants. PHP's `$_GET` turns dots and spaces in names into `_` and keeps only the last repeat, so these filters are read from `$_SERVER['QUERY_STRING']` with our own small parser.
- **Facets**, computed over the filtered set (ignoring each facet's own filter):
  - brand counts;
  - spec value counts (counted in PHP from the `options` of the variants found);
  - the price range for this viewer.

  Values with a count of 0 are left out.
- **Search:** `MATCH(searchText) AGAINST (? IN NATURAL LANGUAGE MODE) OR searchText LIKE ?`, ranked by match score, then published date. `LIKE` (with `%`, `_` and `\` escaped) covers part numbers and words under 3 letters. Misspelt words are not matched. **Suggest** returns at most 5 products, 2 categories and 2 brands.

### 7.16 Public pages and sitemap (`page.php`, `sitemap.php`)

The static site can't know every product when it is built, so `.htaccess` sends `/product/<slug>/`, `/category/<slug>/` and `/brand/<slug>/` to `page.php`:
1. **Find the slug** through the catalogue service, always as a **visitor**. The login cookie is ignored, so a trade price can never end up in the page.
2. **Not found or not published:** the built 404 page with a real `404`. **Old slug:** `308` to the new address, with the same `?v=…` behind it.
3. **Found:** take the built page and fill in the title, description, canonical, Open Graph tags and JSON-LD. Everything is escaped, and JSON-LD is written with `JSON_HEX_TAG` so a product name can't close the script tag.
4. **The database can't be reached:** the built page as it is, with a `500`. It opens and shows its own "Couldn't load" message.

Built so far: title, description and canonical. Open Graph tags, JSON-LD and the sitemap come with the store's pages.

`/sitemap.xml` goes to `sitemap.php`, which lists published products, categories, brands and the fixed pages.

### 7.17 Enquiries (`EnquiryService.php`)

- The website API receives: a contact message, or with a `productId` a quote request. The server copies the product name, variant, SKU and unit into the row and takes the number `ENQ-000001`. It never moves stock.
- Only a published product and an active variant of it are accepted. Sending the same key twice gives one enquiry.
- The staff API lists and changes them. A change of status, person or a note adds an `enquiry_events` row. `PATCH` needs the `updatedAt` that the page shows, so two people can't overwrite each other.
- Nobody gets an email about a new enquiry yet: staff look at the list.

---

## 8. API endpoints

Base URL: section 4.1. 🔁 means the endpoint requires an `Idempotency-Key` header (section 4.5).

### 8.1 System

| Method | Path | Access | What it does |
|---|---|---|---|
| GET | `/health` | public | `{ app: "siddhi-vinayak", status: "ok", db: "ok", version }`. Used by uptime checks, after each upload, and by `start.bat` to recognise its own website. |
| GET | `/store/settings/public` | public | Company contact, WhatsApp number, price display modes, payment methods, delivery rules, buyer cancel reasons |

### 8.2 Store accounts (`/auth`)

Built: `signup/customer` (public, `{ name, mobile, email, password }`), `login` (`{ email, password }`), `logout` and `password/change`. The rest waits for an SMS provider.

| Method | Path | Access | Body / query | What it does |
|---|---|---|---|---|
| POST | `/auth/otp/send` | public | `{ mobile, purpose: "SIGNUP" \| "PASSWORD_RESET" }` | Sends a 6-digit OTP by SMS |
| POST | `/auth/otp/verify` | public | `{ mobile, purpose, code }` | Returns `{ verificationToken, expiresAt }` |
| POST | `/auth/signup/uploads` | verification | multipart `{ file, kind }` | Uploads one retailer document before the account exists. Returns `{ uploadId, kind, fileName, sizeBytes }` |
| POST | `/auth/signup/customer` | verification | `{ name, mobile, email, password, verificationToken }` | Creates the customer and logs them in (`FULL` session) |
| POST | `/auth/signup/retailer` | verification | contact + business fields + `documents: { gstCertificate, panCard, shopPhoto, udyamOrLicence? }` (upload IDs) + `verificationToken` | Creates the retailer as `PENDING` and starts an application session |
| POST | `/auth/login` | public | `{ identifier, password }` | Logs in (section 5.2) |
| POST | `/auth/logout` | any store session | — | Ends the session |
| GET | `/auth/me` | viewer | — | `{ kind: "VISITOR" }` or `{ kind: "USER", type, name, buyerType, retailerStatus? }` |
| POST | `/auth/password/reset` | verification | `{ mobile, verificationToken, newPassword }` | Sets a new password and revokes all sessions |
| POST | `/auth/password/change` | buyer | `{ currentPassword, newPassword }` | Changes the password and revokes other sessions |

### 8.3 Retailer application (`/retailer-application`)

| Method | Path | Access | Body | What it does |
|---|---|---|---|---|
| GET | `/retailer-application` | application | — | Status, rejection reason, submitted details, documents (names and kinds only) |
| PUT | `/retailer-application` | application (only when `REJECTED`) | Edited fields + `documents` with replacement upload IDs | Re-submits the application (back to `PENDING`) |
| POST | `/retailer-application/uploads` | application | multipart `{ file, kind }` | Uploads a replacement document |

### 8.4 Catalogue and enquiries (`/store`)

Built so far, on the website API only:

| Method | Path | Access | Body | What it does |
|---|---|---|---|---|
| GET | `/store/catalogue` | public | — | Everything the website shows: categories, brands, published products with active variants, photos and specifications, the price display setting, the company's contact details, and `hero`: the product at the top of the home page (7.14). Prices are ex-GST paise, and `null` for a product sold by quote. |
| POST | `/store/enquiries` 🔁 | public | `{ name, mobile, email?, message, productId?, variantId?, quantity? }` | Saves a message or quote request. Returns `{ enquiryNumber }` |

Planned, for when the catalogue is too large to send at once:

| Method | Path | Access | Query | What it does |
|---|---|---|---|---|
| GET | `/store/categories` | public | — | Category tree with product counts |
| GET | `/store/brands` | public | — | Active brands |
| GET | `/store/products` | viewer | `category`, `brand`, `q`, `minPrice`, `maxPrice` (paise), `opt.<Spec>=<value>` (repeatable), `sort` (`relevance` \| `price:asc` \| `price:desc` \| `newest`), `page`, `pageSize` | Listing with **viewer prices** and `facets` |
| GET | `/store/products/{slug}` | viewer | — | Product detail: images, specs, variants with viewer price and stock state. An old slug answers `{ redirectTo }`. |
| GET | `/store/search/suggest` | public | `q` (≥ 2 characters) | Up to 5 products, 2 categories and 2 brands |

### 8.5 Cart and checkout (`/store`)

Built: `POST /store/orders`, as described at the start of 7.4.

| Method | Path | Access | Body | What it does |
|---|---|---|---|---|
| GET | `/store/cart` | buyer | — | Lines with viewer prices, notices and totals |
| POST | `/store/cart/items` | buyer | `{ variantId, quantity }` | Adds an item (or increases its quantity) |
| PATCH | `/store/cart/items/{variantId}` | buyer | `{ quantity }` | Sets the quantity |
| DELETE | `/store/cart/items/{variantId}` | buyer | — | Removes the line |
| POST | `/store/cart/merge` | buyer | `{ items: [{ variantId, quantity }] }` | Merges the guest cart after login |
| POST | `/store/cart/preview` | viewer | `{ items: [{ variantId, quantity }] }` | Prices a guest cart; nothing is saved |
| POST | `/store/checkout/quote` | buyer | `{ addressId, paymentMethod }` | Totals, tax split, delivery charge, allowed payment methods, problems |
| POST | `/store/orders` 🔁 | buyer | see 7.4 | Places the order |
| POST | `/store/orders/{orderNumber}/payment/verify` 🔁 | buyer (owner) | `{ razorpayOrderId, razorpayPaymentId, razorpaySignature }` | Confirms an online payment |
| POST | `/store/orders/{orderNumber}/payment/retry` | buyer (owner) | — | New checkout parameters while the order is `AWAITING_PAYMENT` and at least 2 minutes of the payment window are left. Uses the existing Razorpay order, so a double click doesn't make two. |

### 8.6 My account (`/account`)

Built: everything but the invoice and `/account/business`. Differences from the table: `PATCH /account/profile` takes the whole profile, `{ name, mobile, businessName, gstin, photo }`, with the photo as a small JPEG in a `data:` address. An address is also sent whole. `/account/orders` answers with a plain list of the latest 200.

| Method | Path | Access | Body / query | What it does |
|---|---|---|---|---|
| GET | `/account/profile` | buyer | — | Name, mobile, email |
| PATCH | `/account/profile` | buyer | `{ name?, email? }` | Changing the mobile number is phase 2 (it needs an OTP on the new number) |
| GET | `/account/addresses` | buyer | — | Saved addresses |
| POST | `/account/addresses` | buyer | address fields, `isDefault?` | Adds an address |
| PATCH | `/account/addresses/{id}` | buyer | address fields | Edits an address |
| DELETE | `/account/addresses/{id}` | buyer | — | Deletes an address (orders keep their own copy) |
| POST | `/account/addresses/{id}/default` | buyer | — | Makes it the default |
| GET | `/account/orders` | buyer | `status`, `page` | My orders |
| GET | `/account/orders/{orderNumber}` | buyer | — | Order detail and timeline (`visibleToBuyer` events only) |
| POST | `/account/orders/{orderNumber}/cancel` | buyer | `{ reason }` | Cancels, if still allowed (7.6) |
| GET | `/account/orders/{orderNumber}/invoice` | buyer | — | Downloads the invoice PDF (from Dispatched onwards; made on the first download, 7.8) |
| GET | `/account/business` | retailer | — | Business details and document status (read-only) |

### 8.7 CRM: login and dashboard (`/crm`)

| Method | Path | Access | Body | What it does |
|---|---|---|---|---|
| POST | `/crm/auth/login` | public | `{ email, password }` | Staff login (separate cookie) |
| POST | `/crm/auth/logout` | staff session | — | Ends the session |
| GET | `/crm/auth/me` | staff session | — | `{ id, name, role, permissions: [...], mustChangePassword }` |
| POST | `/crm/auth/password/change` | staff session (allowed even when a change is required) | `{ currentPassword, newPassword }` | Changes the password, ends all other logins of this person and answers like `/crm/auth/me` |
| GET | `/crm/dashboard` | `staff:dashboard.view` | `period` (`week` \| `month` \| `year`) | Everything on the dashboard (below), without the parts the caller may not see |

The dashboard answer. `period` changes only `sales`; all other parts are "now":

| Part | Needs | Content |
|---|---|---|
| `newOrders` | `orders.view` | `{ today, toConfirm }`: orders made today whatever became of them, so the number equals the list the card opens |
| `toDispatch` | `orders.view` | `{ count, oldestPackedAt }`: orders in `PACKED` |
| `retailersWaiting` | `customers.view` | `{ count, oldestSubmittedAt }` |
| `lowStock` | `catalog.view` | `{ low, out }`: active variants at or below their level but not at zero, and those at zero. No variant is in both. |
| `openOrders` | `orders.view` | Counts for To confirm (`PLACED`), To pack (`CONFIRMED`), To dispatch (`PACKED`), On the way (`DISPATCHED`, `OUT_FOR_DELIVERY`) |
| `attention` | each row by its own permission | The 5 oldest items to act on: `{ kind, id, title, since }`. Kinds: `CONFIRM_ORDER`, `PACK_ORDER`, `DISPATCH_ORDER`, `REFUND_ORDER` (title = order number) and `REVIEW_RETAILER` (title = business name). `since` = when it reached that step. |
| `attentionTotal` | like `attention` | How many items there are in all, for "And 7 more." |
| `sales` | `orders.view` | `{ from, to, totalPaise, previousTotalPaise, points: [{ from, amountPaise, customerOrders, retailerOrders, unfinished }] }`: one point per day for the last 7 (`week`) or 30 days (`month`), or per month for the last 12 (`year`), always up to today, in IST. `previousTotalPaise` is the same length of time just before. Cancelled and unpaid orders don't count. |
| `recentOrders` | `orders.view` | The 8 latest orders, in the shape of the order list |

### 8.8 CRM: catalogue

| Method | Path | Access | Body / query | What it does |
|---|---|---|---|---|
| GET | `/crm/products` | `staff:catalog.view` | `q`, `category` (ID), `state` (`published` \| `draft` \| `archived`), `page`, `pageSize`, `sort` (`updatedAt` or `name`) | Product list. Without `state`, archived products are left out. |
| POST | `/crm/products` 🔁 | `staff:catalog.edit` | `{ name, slug?, brandId?, categoryId, modelNumber?, shortDescription?, description?, hsnCode, gstRateBp, unit, datasheetUploadId? }` | Creates a draft product |
| GET | `/crm/products/{id}` | `staff:catalog.view` | — | Full product with variants. `costPricePaise` only with `cost_price.view`. |
| PATCH | `/crm/products/{id}` | `staff:catalog.edit` | `{ version, …fields }` | Edits product fields |
| PUT | `/crm/products/{id}/images` | `staff:catalog.edit` | `{ version, images: [{ uploadId, alt?, variantId? }] }` in display order | Replaces the image list |
| PUT | `/crm/products/{id}/specs` | `staff:catalog.edit` | `{ version, specs: [{ name, value }] }` in display order | Replaces the spec rows |
| POST | `/crm/products/{id}/publish` | `staff:catalog.edit` | `{ version }` | Shows it on the website, or `422 PUBLISH_CHECK_FAILED` with `missing` |
| POST | `/crm/products/{id}/unpublish` | `staff:catalog.edit` | `{ version }` | Hides it from the website |
| POST | `/crm/products/{id}/archive` | `staff:catalog.edit` | `{ version }` | Hides it everywhere (also unpublishes) |
| POST | `/crm/products/{id}/restore` | `staff:catalog.edit` | `{ version }` | Undoes archive (stays unpublished) |
| POST | `/crm/products/{id}/variants` 🔁 | `staff:catalog.edit` (+ `prices.edit` if prices are sent) | `{ sku, label, options: [{ name, value }], lowStockLevel, sortOrder?, isActive?, mrpPaise?, customerPricePaise?, retailerPricePaise? }` | Adds a variant (prices can be set later) |
| PATCH | `/crm/variants/{id}` | `staff:catalog.edit` | `{ version, sku?, label?, options?, lowStockLevel?, isActive?, sortOrder? }` | Edits a variant (not prices) |
| PATCH | `/crm/variants/{id}/prices` | `staff:prices.edit` | `{ version, mrpPaise, customerPricePaise, retailerPricePaise }` | Sets prices (retailer ≤ customer ≤ MRP) |
| GET | `/crm/categories` | `staff:catalog.view` | — | The complete tree: main categories with their `children` |
| POST | `/crm/categories` 🔁 | `staff:catalog.edit` | `{ name, slug?, parentId?, description?, imageUploadId?, sortOrder? }` | Adds a category |
| PATCH | `/crm/categories/{id}` | `staff:catalog.edit` | `{ updatedAt, …fields }` | Edits or moves; an old slug is kept as a redirect |
| DELETE | `/crm/categories/{id}` | `staff:catalog.edit` | — | Only if it has no products in any state and no subcategories |
| GET | `/crm/gst-rates` | `staff:catalog.view` | — | The GST rates from `settings.pricing.allowedGstRatesBp` |
| POST | `/crm/uploads` | staff with the upload permission for `purpose` (7.10) | multipart `{ file, purpose }` | Uploads a file and returns `{ uploadId, url? }` (`url` only for public files) |
| GET | `/crm/files/{uploadId}` | staff with the view permission for the file's purpose (7.10) | `download` | Sends the file |

**Built so far:** everything above.

How the product endpoints behave:
- **Answers:** a change answers `{ id, version }` of the row it wrote. The categories and GST rates come as `{ items: […] }`.
- **Versions:** product changes raise the product's `version`; variant changes raise the variant's. Every variant change also sets the product's `updatedAt`, `updatedById` and `searchText`. `VERSION_CONFLICT` always names the product's last change.
- **One at a time:** every change locks the product row first, so publishing and switching off a variant at the same moment can't leave an incomplete product on the website.
- **Published products** go through the publish check after every change. If it fails, nothing is saved.
- **Archived products** can only be restored. Any other change, and any state step that doesn't fit, answers `409 INVALID_STATUS_TRANSITION`.
- **Fields that belong elsewhere** (prices on a general edit, cost, stock, publication) are refused with `422`, not dropped.
- **Slugs:** an address that another product had before is refused. Taking back a product's own old address removes its redirect.
- **Files:** a photo or datasheet must already belong to the product, or be a fresh upload of the same staff member with the right purpose. One that is removed becomes `TEMP` and expires at once, for the clean-up job.
- `publishedAt` is the first publication and stays when the product is hidden.
- **Category of a product:** a new choice must be active, and so must the category above it. What is already saved may stay. The editor offers the same choices.
- **Brand of a product:** the CRM had brands until 1 Jan 2027. Their pages, the three `/crm/brands` endpoints, the brand filters and the logo upload were removed at the client's request; the code is in git before that day. The `brands` table stays, because products, the website and old log entries use it. A product keeps its brand when staff save it, and staff can't change it. The two product endpoints still take a `brandId` of an active brand, but no CRM page sends one. The search still finds products by brand.

How the category endpoints behave (`CategoryService.php`):
- **Rows:** `id`, `parentId`, `name`, `slug`, `description`, `sortOrder`, `isActive`, `image` (`{ uploadId, url }` or null), `productCount`, `archivedCount` and `updatedAt`. There is no query: the CRM page searches, filters and pages through the complete list in the browser, and the product editor and filters use the same answer.
- **Counts:** `productCount` is drafts and published products, `archivedCount` the archived ones. A main category includes its subcategories. So both are the totals of `/crm/products?category=…` without a state and with `state=archived`.
- **Answers:** a change answers `{ id, updatedAt }`, a deletion `{ id }`. `updatedAt` is the version: an edit based on an older one gets `409 VERSION_CONFLICT`. Making the same change again after a lost answer does too.
- **Two levels:** a parent must exist, be a main category and, when newly chosen, be active. A category with subcategories stays at the top. All category changes lock the whole table first, so two moves at the same moment can't make a circle or a third level.
- **Deleting a category** counts again inside the transaction. The refusal is `409 CONFLICT` with `blocking: { products, archivedProducts, children }`. A product that is being saved with this category at the same moment either blocks the deletion or is refused. Its picture is released and its old addresses are removed.
- **Addresses:** the same rules as for products. A category and a product may have the same one.
- **Pictures:** the new one is attached and the old one released in the same transaction as the change. The browser gets the public address.
- **Search:** renaming or moving a category rebuilds `searchText` of its products, also below a renamed main category. The products' `version` and `updatedAt` stay as they are.
- A category has no active switch here. An inactive one can only come from the database. Its subcategories count as inactive in the CRM, but keep their public page while they are active themselves (7.16).

### 8.9 CRM: inventory, vendors and purchases

| Method | Path | Access | Body / query | What it does |
|---|---|---|---|---|
| GET | `/crm/inventory` | `staff:catalog.view` | `q`, `category` (ID), `stock` (`low` \| `out`), `active` (`true`), `page`, `pageSize`, `sort` (`name`, `sku` or `stockOnHand`) | Stock per variant, and `counts` for the dashboard |
| GET | `/crm/inventory/{id}/movements` | `staff:catalog.view` | `page`, `from`, `to`, `type` | Stock history, with the variant itself |
| POST | `/crm/inventory/adjustments` 🔁 | `staff:stock.adjust` | `{ variantId, quantityChange, reason, note? }` | Manual adjustment |
| GET | `/crm/vendors` | `staff:purchases.view` | `q`, `active` (`true` \| `false`), `page`, `pageSize` | Vendor list |
| POST | `/crm/vendors` 🔁 | `staff:purchases.manage` | vendor fields | Adds a vendor |
| GET | `/crm/vendors/{id}` | `staff:purchases.view` | — | Vendor with recent purchases |
| PATCH | `/crm/vendors/{id}` | `staff:purchases.manage` | `{ updatedAt, …fields }`, also `isActive` | Edits, deactivates or reactivates a vendor |
| GET | `/crm/purchases` | `staff:purchases.view` | `status`, `vendor` (ID), `from`, `to`, `q`, `page`, `pageSize`, `sort` (`purchaseNumber`, `vendorInvoiceDate` or `totalPaise`) | Purchase list |
| POST | `/crm/purchases` 🔁 | `staff:purchases.manage` | `{ vendorId, vendorInvoiceNumber, vendorInvoiceDate, items: [{ variantId, quantity, costPricePaise }], invoiceUploadId?, notes? }` | Creates a draft |
| GET | `/crm/purchases/{id}` | `staff:purchases.view` | — | Purchase detail |
| PATCH | `/crm/purchases/{id}` | `staff:purchases.manage` | `{ version, …same fields }` | Edits a draft |
| POST | `/crm/purchases/{id}/receive` 🔁 | `staff:purchases.manage` | `{ version }` | Adds the stock and locks the purchase |
| POST | `/crm/purchases/{id}/cancel` | `staff:purchases.manage` | `{ version }` | Cancels a draft |

**Built so far:** everything above. The exact shapes are the types in the last part of `frontend/src/lib/crm-api.ts`.

How the inventory endpoints behave (`InventoryQueryService.php`, `StockService.php`):
- **Rows:** one per variant with its product, unit, GST rate, stock, low-stock level and `status`: `DISCONTINUED` (the variant is switched off or its product archived), otherwise `OUT`, `LOW` or `IN_STOCK`. `costPricePaise` is there only with `cost_price.view`.
- **Low stock:** `stock=low` lists the low ones and the empty ones, `stock=out` only the empty ones, both without discontinued variants. `counts: { low, out }` uses the same conditions for the whole shop and shares no variant, so `low + out` is always the total of `stock=low`. Without `stock` every variant is listed. `active=true` leaves out the discontinued ones, for choosing what to buy.
- **Search:** every word must be in the product name, model, SKU, variant label or brand.
- **History:** newest first. The answer has the `variant` as well, so an address opens on its own. `order` and `purchase` are null for staff who may not open them.
- **Too little stock** for an adjustment is `409 OUT_OF_STOCK` with `fields.quantityChange` and `items: [{ variantId, available }]`.

How the vendor endpoints behave (`VendorQueryService.php`, `VendorService.php`):
- Empty optional fields are saved as null. A GSTIN that another vendor has is `409 CONFLICT` with `fields.gstin`.
- `updatedAt` is the version, as for categories. The detail has `purchaseCount` and the latest 10 purchases.

How the purchase endpoints behave (`PurchaseQueryService.php`, `PurchaseService.php`):
- **Answers:** every change answers `{ id, version, purchaseNumber, status }`. An edit sends the whole draft; what is left out is removed.
- **Lines:** 1 to 200, each variant once, with a whole quantity from 1 to 10,00,000. They come back in the order they were typed.
- **New choices** must be an active vendor and variants that aren't discontinued. What a draft already has may stay and be received: the goods are there.
- **Status before version:** a change to a received or cancelled purchase is `409 INVALID_STATUS_TRANSITION` with `currentStatus`, `updatedAt` and `updatedBy`; an old version of a draft is `409 VERSION_CONFLICT`.
- **Receiving** uses the saved lines. With another key, a second receipt finds the purchase received and is refused; with the same key it gets the first answer again.
- **Invoice file:** a fresh `PURCHASE_INVOICE` upload of the same staff member. A replaced or removed one expires at once. A cancelled purchase keeps its file and frees its invoice number.
- **Dates:** `from` and `to` are the days of the vendor's invoice, which can't be in the future.

### 8.10 CRM: orders

| Method | Path | Access | Body / query | What it does |
|---|---|---|---|---|
| GET | `/crm/orders` | `staff:orders.view` | `status` (one, or several with commas), `from`, `to` (days in India, both included), `buyerType`, `paymentStatus`, `paymentMethod`, `q` (order number / name / mobile), `page`, `sort` | Order list |
| GET | `/crm/orders/{id}` | `staff:orders.view` | — | Full order, timeline (all events), payments, refunds, invoice. `userId` identifies the buyer's customer account and is null without `customers.view`. |
| POST | `/crm/orders/{id}/status` | `staff:orders.update_status` | `{ from, to, note?, delivery?, receiverName?, proofUploadId? }` | Next step (7.6) |
| PATCH | `/crm/orders/{id}/delivery` | `staff:orders.update_status` | delivery fields | Corrects delivery details after dispatch |
| POST | `/crm/orders/{id}/notes` | `staff:orders.update_status` | `{ note, visibleToBuyer }` | Adds a note to the timeline |
| POST | `/crm/orders/{id}/cancel` | `staff:orders.cancel` | `{ from, reason }` | Cancels the order, or records that it came back undelivered (7.7) |
| POST | `/crm/orders/{id}/payments` 🔁 | `staff:payments.record` | `{ amountPaise, method, reference?, receivedOn }` | Records a payment received |
| POST | `/crm/orders/{id}/refunds` 🔁 | `staff:payments.record` | `{ amountPaise, gatewayRefundId?, note? }` | Records a refund |
| POST | `/crm/orders/{id}/returns` 🔁 | `staff:orders.update_status` | `{ items: [{ orderItemId, quantity }], note? }` | Records a return (stock back in) |
| GET | `/crm/orders/{id}/invoice` | `staff:orders.view` | — | Sends the invoice PDF (made on the first download, 7.8) |
| GET | `/crm/orders/{id}/packing-slip` | `staff:orders.view` | — | Packing slip PDF (rendered on request, no prices) |

The exact shapes of a list row and of a full order are the types `OrderListItem` and `OrderDetail` in `frontend/src/lib/crm-api.ts`. The list, one order, `status` and `cancel` are built (`OrderQueryService.php`, `OrderService.php`); the other endpoints of this table are not. `statusSince` in a list row says how long the order has had its status, and `sort=statusSince:asc` puts the longest wait first. A list row has the buyer's name (the business name for a retailer), city, number of items and total; it never has the mobile number.

### 8.11 CRM: customers and retailers

| Method | Path | Access | Body / query | What it does |
|---|---|---|---|---|
| GET | `/crm/customers` | `staff:customers.view` | `type` (`CUSTOMER` \| `RETAILER`), `city` (up to 80 characters), `from`, `to` (joined dates), `minOrders`, `maxOrders` (inclusive, zero allowed), `q`, `sort` (`createdAt`, `name` or `orderCount` with `:asc` or `:desc`; default `createdAt:desc`), `page`, `pageSize` | Customer list and sorted `cities` for the entire directory. `maxOrderCount` is the highest order count across all customers before filtering. The filter matches the displayed city exactly, using the default address first and the business city as a fallback for retailers. |
| GET | `/crm/customers/{id}` | `staff:customers.view` | `ordersPage` | Profile, addresses, number of orders, and with `orders.view` the order history, 25 a page |
| GET | `/crm/retailers` | `staff:customers.view` | `status` (one), `city` (up to 80 characters), `from`, `to` (submission dates), `q`, `page`, `pageSize` | Retailer queue / list: Pending first with the oldest application on top, then the others with the newest on top. `cities` lists all distinct business cities alphabetically across the full queue. |
| GET | `/crm/retailers/{id}` | `staff:customers.view` | — | Details, automatic checks, active documents, review history |
| POST | `/crm/retailers/{id}/approve` | `staff:retailers.approve` | `{ from: "PENDING", updatedAt }` | Approves |
| POST | `/crm/retailers/{id}/reject` | `staff:retailers.approve` | `{ from: "PENDING", updatedAt, reason }` | Rejects |
| POST | `/crm/retailers/{id}/suspend` | `staff:retailers.approve` | `{ from: "APPROVED", updatedAt, reason }` | Suspends |
| POST | `/crm/retailers/{id}/reactivate` | `staff:retailers.approve` | `{ from: "SUSPENDED", updatedAt }` | Re-activates |

The two lists accept either date bound on its own. Both dates are inclusive Indian calendar days (`YYYY-MM-DD`). Customers use `users.createdAt` and retailers use `retailer_profiles.submittedAt`.

Retailer documents open through `GET /crm/files/{uploadId}`.

The exact shapes are the types `CustomerListItem`, `CustomerDetail`, `RetailerListItem` and `RetailerDetail` in `frontend/src/lib/crm-api.ts`. What isn't obvious from them:
- **Two ids.** Customers are addressed by `users.id`, retailers by `retailer_profiles.id`. Each answer carries the other one, so the pages can link to each other.
- **Personal data.** The retailer list has the PAN only as `panMasked` (`ABCDE****F`) and no GSTIN. The full numbers are in the retailer detail only. `rejectReasons` is in it only for someone who may decide.
- **Order history** belongs to the user id, never to a name, so two people with the same name don't share it.
- `updatedAt` in the four actions is the one from the detail that the reviewer has on the screen. Without it, somebody with an old page could approve a new submission they never read, because its status is `PENDING` again.
- The four actions answer `{ id, status, updatedAt }`. If the application has changed since the page was loaded, the answer is `409 INVALID_STATUS_TRANSITION` with `currentStatus`, `updatedAt` and `updatedBy`. Approving without the required documents gives `422` with `missing`, the list of missing kinds.
- `reason` has 1–500 characters after trimming.

### 8.12 CRM: staff, roles, settings, activity

| Method | Path | Access | Body / query | What it does |
|---|---|---|---|---|
| GET | `/crm/staff` | `staff:staff.manage` | `q`, `state` (`ACTIVE` \| `LOCKED` \| `DEACTIVATED`), `roleId`, `page`, `pageSize` | Staff list |
| POST | `/crm/staff` | `staff:staff.manage` | `{ name, email, mobile?, roleId }` | Adds staff; the temporary password is returned **once** |
| GET | `/crm/staff/{id}` | `staff:staff.manage` | — | Staff detail. Recent activity comes from `/crm/activity?staffId=` |
| PATCH | `/crm/staff/{id}` | `staff:staff.manage` | `{ updatedAt, name?, mobile?, roleId? }` | Edits (rules in 6.2). The email is the login name and stays |
| POST | `/crm/staff/{id}/deactivate` | `staff:staff.manage` | — | Deactivates and revokes sessions |
| POST | `/crm/staff/{id}/reactivate` | `staff:staff.manage` | — | Re-activates |
| POST | `/crm/staff/{id}/reset-password` | `staff:staff.manage` | — | New temporary password returned **once**; sessions revoked |
| GET | `/crm/permissions` | `staff:staff.manage` | — | All permission keys with module, label and description |
| GET | `/crm/roles` | `staff:staff.manage` | — | Roles with staff counts |
| POST | `/crm/roles` | `staff:staff.manage` | `{ name, description?, permissionKeys: [] }` | Adds a role |
| GET | `/crm/roles/{id}` | `staff:staff.manage` | — | Role detail |
| PATCH | `/crm/roles/{id}` | `staff:staff.manage` | `{ version, name?, description?, permissionKeys? }` | Edits (not the Owner role) |
| DELETE | `/crm/roles/{id}` | `staff:staff.manage` | — | Only if not a system role and nobody has it |
| GET | `/crm/settings` | `staff:settings.manage` | — | All settings |
| PUT | `/crm/settings/{key}` | `staff:settings.manage` | `{ updatedAt, value }`: the whole JSON value of the key | Validates and saves one settings key |
| GET | `/crm/activity` | `staff:activity.view` | `q`, `entityType`, `entityId`, `staffId`, `action`, `from`, `to`, `page`, `pageSize` | Activity log (7.13), newest first. `q` looks for every word in the action, the staff member and the name of the record |

Notes:
- `updatedAt` and `version` are what the form was opened with; an older one answers `409 VERSION_CONFLICT`. `updatedAt` is `null` for a settings key that was never saved.
- The activity answer also has `staff`, the ID and name of everyone, so the filter works for a role without `staff.manage`.

### 8.13 Webhooks

| Method | Path | Access | What it does |
|---|---|---|---|
| POST | `/webhooks/razorpay` | signature | `payment.captured`, `order.paid`, `payment.failed`, `refund.processed` (7.5) |

### 8.14 CRM: enquiries

| Method | Path | Permission | Body / query | What it does |
|---|---|---|---|---|
| GET | `/crm/enquiries` | `enquiries.view` | filters, `page` | List |
| GET | `/crm/enquiries/{id}` | `enquiries.view` | — | The enquiry with its history |
| PATCH | `/crm/enquiries/{id}` | `enquiries.manage` | changed fields, `updatedAt` | Status, assigned person, note |

---

## 9. Examples

### 9.1 The same product for a customer and for a retailer

`GET /api/v1/store/products/almonard-pedestal-air-circulator`, as a customer:

```json
{
  "id": "0193f…",
  "slug": "almonard-pedestal-air-circulator",
  "name": "Almonard Pedestal Air Circulator",
  "brand": { "name": "Almonard", "slug": "almonard" },
  "modelNumber": "APAC",
  "unitLabel": "per piece",
  "variants": [
    {
      "id": "0193f…a1",
      "sku": "ALM-PAC-600",
      "label": "600 mm",
      "options": { "Sweep": "600 mm" },
      "price": {
        "amountPaise": 649000,
        "displayMode": "INCL_GST",
        "gstRateBp": 1800,
        "mrpPaise": 799000,
        "unitLabel": "per piece",
        "isTradePrice": false
      },
      "stock": { "state": "IN_STOCK" }
    }
  ],
  "specs": [
    { "name": "Sweep", "value": "600 mm" },
    { "name": "Power", "value": "180 W" },
    { "name": "Speed", "value": "1440 rpm" }
  ]
}
```

As an approved retailer, the same variant comes back with **only** its trade price:

```json
"price": {
  "amountPaise": 470000,
  "displayMode": "PLUS_GST",
  "gstRateBp": 1800,
  "retailComparePaise": 649000,
  "unitLabel": "per piece",
  "isTradePrice": true
}
```

Neither response ever contains both `customerPricePaise` and `retailerPricePaise`, or `costPricePaise`. (Example numbers only.)

### 9.2 Moving an order to Dispatched

```http
POST /api/v1/crm/orders/0193f…/status
Content-Type: application/json
Origin: https://siddhivinayak.cloud

{
  "from": "PACKED",
  "to": "DISPATCHED",
  "delivery": {
    "method": "TRANSPORT",
    "carrierName": "Shree Maruti Transport",
    "trackingNumber": "LR-458812",
    "expectedDeliveryDate": "2026-12-28",
    "ewayBillNumber": "341009876543"
  },
  "note": "2 boxes"
}
```

Response `200`: the updated order with `status: "DISPATCHED"` and `invoice: { invoiceNumber: "SV/26-27/00042" }`.

If another staff member already dispatched it, the response is `409 INVALID_STATUS_TRANSITION` and nothing changes.

### 9.3 A rejected request

```http
HTTP/1.1 409 Conflict
X-Request-Id: req_01JH8…

{ "error": { "code": "OUT_OF_STOCK", "message": "Some items are no longer available in that quantity.",
  "items": [ { "variantId": "0193f…a1", "available": 2 } ], "requestId": "req_01JH8…" } }
```

---

## 10. Scheduled jobs (cron)

cPanel cron starts `cron/run.php` every 15 minutes, the shortest interval Bluehost's shared hosting allows. The script takes a lock so two runs never overlap, then runs every job that is due. "Due" is worked out in IST inside the script, because the server's clock may be set to another time zone.

| Job | When | What it does |
|---|---|---|
| `orders.expire-unpaid` | every run, **and** right before stock is judged (quote, place order), **and** when a buyer or staff member opens the order | For `AWAITING_PAYMENT` orders past `paymentDueBy` + 2 min grace: ask Razorpay for the order's payments. If one is captured, `markPaid()`; otherwise cancel (`SYSTEM`), put stock back, and notify the buyer. |
| `notifications.dispatch` | every run | Retries `QUEUED` notifications that are due (7.12) |
| `cleanup.temp-uploads` | hourly | Deletes `TEMP` uploads past `expiresAt` (file + row) |
| `cleanup.daily` | first run after 03:00 IST | Old sessions, OTP challenges, idempotency keys, rate-limit rows, sent notifications > 90 days, webhook events > 2 years, log files > 30 days |
| `payments.reconcile` | first run after 02:30 IST | Compares yesterday's captured Razorpay payments with `payments` rows and emails staff about any mismatch |
| `backup.nightly` | first run after 01:00 IST | Dumps the database and copies the files ([database.md §12](database.md)) |

**Expiring an order:**
- Razorpay is asked before the transaction starts. If it doesn't answer, leave the order and try again next time.
- The cancel locks the order and checks again that it is still `AWAITING_PAYMENT`.
- If nobody else wants the item, an unpaid order can hold stock for about 47 minutes (30 + 2 + 15).

Every job:
- is safe to run twice (idempotent);
- logs its start, end and counts;
- emails the staff alert address after 3 failed runs in a row.

The last run time and failure count of each job are kept in a small file in `storage/`. `/health` reports when cron last finished, so a stopped cron is noticed.

**Cron command:** use the full path to the PHP version chosen for the site; plain `php` on the command line can be a different version.

---

## 11. Integrations

| Service | Setup |
|---|---|
| **Razorpay** | Test keys on local and staging, live keys on production. Turn on automatic capture. Webhook URL `https://siddhivinayak.cloud/api/v1/webhooks/razorpay` with events `payment.captured`, `payment.failed`, `order.paid`, `refund.processed` and its own secret. The policy pages (frontend.md §5.1) must be live before activation. |
| **SMS (MSG91 or similar)** | DLT entity + sender ID + templates for every SMS template in 7.12. OTP route set to transactional. |
| **Email** | Sender `no-reply@siddhivinayak.cloud` with SPF, DKIM and DMARC records on the domain. SPF must include the server that sends. The domain is registered at Hostinger: when its DNS is pointed to Bluehost, keep the existing MX, SPF and DKIM records or email stops. Replies go to `info@siddhivinayak.cloud`. |
| **Storage** | Private files in `crm-live/backend/storage/`, which is closed to the web, and public photos and datasheets in `crm-live/media/`. No outside service and no CDN. |

---

## 12. Security checklist

- [ ] **Permissions:** checked on the server for every request (router + service). Each CRM endpoint's permission matches section 8, and an automated test confirms it (section 15).
- [ ] **Prices:** the retailer price is only ever produced by `toViewerProduct` / the pricing service, and an E2E test confirms that customer responses never contain it.
- [ ] **Passwords and tokens:**
  - [ ] passwords are bcrypt (cost 12);
  - [ ] session and verification tokens are random, and only their hashes are stored;
  - [ ] OTPs are HMAC'd, expire, and allow limited attempts.
- [ ] **Cookies and CSRF:**
  - [ ] cookies are `__Host-`, `HttpOnly`, `Secure` and `SameSite=Lax`;
  - [ ] non-GET requests need a same-origin `Origin` header;
  - [ ] there is no CORS.
- [ ] **Abuse:** rate limits and account lockout are in place (4.9).
- [ ] **Validation:** all input goes through the PHP validators. Every query is a PDO prepared statement, and sort columns come from a fixed list.
- [ ] **Uploads:**
  - [ ] type is checked by content and size is capped;
  - [ ] images are re-encoded and SVG is never accepted;
  - [ ] private files are closed to the web and opened only through the permission-checked PHP endpoint;
  - [ ] PHP doesn't run inside `media/`.
- [ ] **Payments:**
  - [ ] the signature is verified both in the browser callback and in the webhook;
  - [ ] the amount is re-checked against Razorpay;
  - [ ] webhook events are processed once, and failed ones again.
- [ ] **Money logic:**
  - [ ] totals are always recomputed on the server;
  - [ ] `expectedTotalPaise` protects buyers from surprise totals;
  - [ ] stock is decremented with conditional updates.
- [ ] **Append-only records:** `audit_logs` and `stock_movements` are protected by triggers that refuse UPDATE and DELETE (database.md §7).
- [ ] **Security headers** (set in `crm-live/.htaccess`):
  - [ ] `Strict-Transport-Security`;
  - [ ] `Content-Security-Policy` (below);
  - [ ] `X-Content-Type-Options: nosniff`;
  - [ ] `Referrer-Policy: strict-origin-when-cross-origin`;
  - [ ] a minimal `Permissions-Policy`.

  ```
  default-src 'self'; script-src 'self' 'unsafe-inline' https://checkout.razorpay.com;
  style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:;
  connect-src 'self' https://api.razorpay.com https://lumberjack.razorpay.com;
  frame-src 'self' https://api.razorpay.com https://checkout.razorpay.com;
  object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
  ```

  - `'unsafe-inline'` is needed because a static Next.js build puts small scripts in the page and can't give them one-time codes. Escaping matters more because of it: never use `dangerouslySetInnerHTML` with data.
  - API answers get their own policy from PHP, not from `.htaccess`: two policies would both apply. File previews use `frame-ancestors 'self'` so the CRM can show a document in its own page.
  - Check the Razorpay addresses in test mode.
- [ ] **Logs** never contain passwords, OTPs, tokens, full PAN or full GSTIN of individuals, or card/UPI details. PAN is masked (`ABCDE****F`). For MySQL errors, log only the error number because messages can repeat submitted values.
- [ ] **Secrets:**
  - [ ] they live only in the `.env` of each server folder, which `.htaccess` closes, and not in the repo;
  - [ ] each environment has its own;
  - [ ] live Razorpay keys exist only on production.
- [ ] **Dependencies:** `npm audit` and `composer audit` run before each release.
- [ ] **Before launch:** an external review of authentication, payments and file access.

---

## 13. Logs and monitoring

- **JSON lines** in `backend/storage/logs/`, one file per day, kept 30 days. Each request logs `{ requestId, method, route, status, ms, actor: "user:<id>" | "staff:<id>" | "visitor" }`, and each error records its class, code, location and stack without arguments. Omit raw exception text and SQL values. The activity log removes credential fields from nested before and after snapshots.
- An uptime check on `/api/v1/health` every minute, with alerts to the owner's email and phone.
- The staff alert email (`settings.notifications.staffAlertEmails`) receives job failures, payments needing a refund, and reconcile mismatches.

---

## 14. Configuration (`config.php`)

On the server the settings are in a file `.env` in each of the two folders, and `backend/config.php` (`scripts/live/config.php`) reads it. On a PC, `scripts/local.mjs` writes `config.php` with the values in it. Both are never in git, and different on each environment. `config.example.php` and the templates `scripts/live/crm.env` and `scripts/live/website.env` list every key the code uses so far; the Razorpay, SMS and mail keys join them with the steps that need them.

| Key | Example / note |
|---|---|
| `APP_ENV` | `local`, `staging` or `production` |
| `APP_ORIGIN` | `https://siddhivinayak.cloud` (origin check, links in emails). Staging and production require HTTPS. |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | The `sv_app` user. The port is 3306 if left out. cPanel adds the account name in front of database and user names. |
| `OTP_SECRET` | 32+ random bytes (OTP HMAC). Use a different value in each environment. |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Test or live keys per environment. Only the key ID reaches the browser, in the order answer (7.4). |
| `SMS_PROVIDER_KEY`, `SMS_SENDER_ID`, `SMS_TEMPLATE_IDS` | DLT sender and template IDs |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM` | Mailbox that sends |
| `STORAGE_DIR`, `MEDIA_DIR` | Private and public file folders. If left out on the server: `backend/storage/` and `media/` in the same folder |
| `SEED_OWNER_EMAIL`, `SEED_OWNER_NAME` | First Owner (starting data only) |
| `LOG_LEVEL` | `info` in production |

- **The website has its own settings**, in `website-live/.env` and on a PC in `config.website.php`, with the same keys: `APP_ORIGIN` is the website's address, and `DB_USER` is `sv_store` ([database.md §7.1](database.md)). Its Node.js program reads the same `.env`, which adds `PORT`. `SESSION_SECRET` and the `LOGIN_…` lines of an older `.env` do nothing any more and can be deleted.
- The file is checked when it loads. If a value is missing or wrong, the API answers `500` and the log names the key.
- The `sv_owner` password is not stored on the server. `migrate.php` and `seed.php` ask for it, or read it from the environment variable `DB_OWNER_PASSWORD`.
- The frontend has no secrets and no configuration of its own: it calls `/api/v1` on the same domain.

---

## 15. Testing

| Level | What | How |
|---|---|---|
| **Unit** | GST maths and rounding; GSTIN check digit; PAN↔GSTIN; incl/excl conversion; `toViewerProduct` (snapshot: one price, no cost); order and retailer status transitions; settings validators; the shared examples in `shared-tests/` | PHPUnit, no database |
| **Integration** | Every service against a **real MySQL**: place order (incl. two buyers racing for the last unit), cancel, expire, `markPaid` in every state, receive purchase, adjust stock, dispatch (invoice numbers gapless under parallel dispatches), retailer approve/suspend (sessions revoked), idempotency replay | PHPUnit with a separate test database (`sv_test`), rebuilt per run. "At the same moment" tests send parallel HTTP requests to Apache with `curl_multi`, because PHPUnit runs one thing at a time. |
| **Permission matrix** | A table-driven test built from section 8: every CRM endpoint called by each default role. It must return 2xx for roles that have the permission and `403` for the rest. Store endpoints are called with no session, the wrong user and an application session. | PHPUnit + HTTP calls to the local API |
| **Webhooks** | Valid signature, bad signature, duplicate event ID, an event that failed once and is sent again, wrong amount, out-of-order events | Fixture payloads |
| **E2E** | The 10 flows in info.md §12 (frontend.md §17) | Playwright on the exported site under Apache + PHP with demo data, Razorpay test mode |

**Shared examples** (`shared-tests/*.json`): each entry has a field, a value and whether it must be accepted, for example GSTIN, PAN, mobile, pincode and money. Vitest runs them against Zod and PHPUnit against the PHP validators, so the two can't drift apart.

Before each commit: lint, type-check, Vitest, PHPUnit and the frontend build. Before each release: also E2E.

---

## 16. Deployment

**Target:** Bluehost shared web hosting, managed in cPanel, for the CRM and the PHP APIs. They need no Node.js or Docker. The website (`storefront/`) does need a Node.js server, which shared hosting doesn't have. Where it will run is still open ([website-crm-integration-plan.md §5](website-crm-integration-plan.md)).

`node scripts/build-live.mjs` makes two folders. Each is the whole web root (Document Root) of its own address:

```mermaid
flowchart LR
  staff([Staff]) --> crm
  shopper([Shopper]) --> web
  subgraph crm["crm-live/"]
    c1[".htaccess"] --> c2["crm/, _next/<br/>built pages"]
    c1 --> c3["api/"] --> c4["backend/<br/>closed"]
    c1 --> c5["media/<br/>photos"]
  end
  subgraph web["website-live/"]
    w1[".htaccess"] --> w2["app.js, server/<br/>Node.js, closed"]
    w1 --> w3["api/"] --> w4["backend/<br/>closed"]
    w1 --> w5["media<br/>link"]
  end
  w2 --> w3
  w5 -.-> c5
  c4 --> db[("One MySQL database")]
  w4 --> db
```

| In the folder | `crm-live/` | `website-live/` |
|---|---|---|
| `.env` | The settings (§14). Made once, with fresh secrets; a rebuild never changes it | The same, for PHP and Node.js together |
| `.htaccess` | `backend/public/.htaccess` | `scripts/live/website.htaccess` |
| Pages | `crm/`, `_next/`: plain files. The start page opens `/crm/` | `app.js` starts the program in `server/`, which runs without `npm install` and holds the photo tools for Linux (x64) |
| `api/`, `backend/` | The staff API | The website API. Without `database/`: migrations run from the CRM's folder |
| `media/` | Uploaded photos and datasheets | A link to the CRM's `media/`, made by `app.js` |
| Made on the server | `media/*`, `backend/storage/*` | `backend/storage/*` |

- **`.env`, `backend/` and `server/` are inside the web root, so `.htaccess` has to work.** The rules of the main folder refuse them, and `backend/` and `server/` each have an `.htaccess` of their own that refuses every visit. A `data/` folder from an older version held customer accounts: nothing uses it any more, a rebuild leaves it alone, and it stays closed. Apache and LiteSpeed follow these files. **Nginx ignores them: never put the folders on a server like that.** After every upload, check that `/.env` and `/backend/version.txt` answer `403` or `404`.
- **Put both folders next to each other on the same server.** Otherwise set `MEDIA_DIR` in `website-live/.env` to the CRM's photo folder.
- **How visitors reach the website's program:** `.htaccess` passes them on to `http://127.0.0.1:3000`, which needs Apache's `mod_proxy`. With "Setup Node.js App" in cPanel, choose Node.js 24, `website-live` as the folder and `app.js` as the startup file; cPanel then connects it and adds lines of its own to `.htaccess`. Keep those lines at the next upload. This second way hasn't been tested yet.
- `PORT` in `.env` and the port in `.htaccess` have to be the same.
- **The addresses** are `https://siddhivinayak.cloud` for the website and `https://crm.siddhivinayak.cloud` for the CRM, until the owner decides otherwise. To change one, change `APP_ORIGIN` in its `.env`. For another domain, also change the rules for https and `www` in both `.htaccess` sources.
- `crm-live/` can be committed, without `.env`, uploads, private files and logs. `website-live/` is committed the same way, with the packages it runs on (about 57 MB). Change the source and rebuild; never edit the folders by hand.
- **Without its own `backend/` a site answers `500`.** It never falls back to another site's.

**cPanel tools used:** MultiPHP Manager (PHP version), MultiPHP INI Editor (limits), MySQL Databases and phpMyAdmin, Cron Jobs, SSL/TLS Status (free certificate), File Manager or SSH for uploads.

**Environments:**
- **Local:** `start.bat`, which runs `next dev` and `scripts/local.mjs`. That script starts an Apache and a MariaDB of our own from XAMPP's programs, on ports 8083 and 3307, open to this PC only. Their settings, data and passwords are in `.local/` (not in git), and it writes `backend/config.php`. XAMPP's own server, databases and `root` user are never used. The project generates a password for the local MariaDB administrator and uses a separate phpMyAdmin configuration with cookie login. Apache access logs omit query strings.
- **Staging:** `staging.siddhivinayak.cloud`, password-protected, with its own folders, database and `.env`, Razorpay test mode and demo data. The password must not cover `/api/v1/webhooks/`, or Razorpay's test calls fail.
- **Production.**

**Release steps:**
1. On our computer: run all tests, commit, then `node scripts/build-live.mjs`. It builds the CRM and the website, installs the PHP packages without the development ones, and writes the commit into `version.txt`, which `/health` shows.
2. Back up the database.
3. Upload `crm-live/backend/database/` and run `php migrate.php` there (or the new `.sql` files in phpMyAdmin). Then give `sv_store` the rights that the release needs ([database.md §7.1](database.md)).
4. Upload the rest of `crm-live/`: the new `_next/` files first. Keep the previous ones for open tabs. Then run `php seed.php` for new permissions.
5. Upload `website-live/` and restart its program.
6. On both addresses, check `/api/v1/health` and that `/.env` doesn't open. Then open one product page with a photo.
7. Keep the previous version for a fast rollback.

- **Never delete `.env`, `media/`, `data/`, `.well-known/` or `backend/storage/`** when uploading. Don't use an upload mode that removes files missing on our side.
- **MySQL can't undo a table change.** Each migration makes one small change that the previous version of the code can still work with.

**`.htaccess`** sends every visit to HTTPS and one host name (`www` → without `www`, or the origin check fails), except `.well-known/`, which the certificate renewal needs. It also routes `/api/v1/*` to `api/index.php`, clean URLs to `page.php`, and turns off folder listings.

**Backups:** our own, every night, with a copy off the server ([database.md §12](database.md)). Bluehost makes customers responsible for their backups.

**Not confirmed yet on the real account:** the MySQL version, whether triggers are allowed, whether PUT/PATCH/DELETE get through, email limits per hour, and memory and time limits. The full list is in [crm-plan.md §5](crm-plan.md).

---

## 17. Backend build order

CRM work follows the order in [crm-plan.md](crm-plan.md) instead.

Each step follows the team loop: build → lint/type-check → check in the browser with the matching screen → fix → architecture and security review → next.

1. **Foundation:** config check, PDO connection, `.sql` migrations and starting data, router, errors, request ID, origin check, rate limits, idempotency, logging, `/health`, and one dummy product through `page.php` on Bluehost.
2. **Auth:** OTP, sign-up (customer; retailer with uploads), login, sessions, password reset/change, retailer application endpoints. Staff login.
3. **Catalogue:** categories, products, variants, prices (CRM) + public listing, facets, search, product detail (viewer prices).
4. **Cart and checkout:** cart, merge, preview, quote, place order (stock, PRICE_CHANGED), Razorpay create/verify/webhook/retry, expiry.
5. **Orders:** status steps, dispatch + invoices (numbering + PDF), cancel, payments received, refunds, returns, buyer order pages.
6. **Stock:** inventory list, movements, adjustments, vendors, purchases (draft → receive).
7. **People:** customers, retailer review queue + actions, staff, roles, permissions, settings, activity log, dashboard.
8. **Notifications:** outbox, cron, SMS/email templates, staff alerts.
9. **Hardening:** permission-matrix test, webhook tests, security headers, backups and restore test, load test of place order (on this PC, not on shared hosting), external security review.
