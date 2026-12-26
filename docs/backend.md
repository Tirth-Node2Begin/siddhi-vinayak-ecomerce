# Backend: Siddhi Vinayak Power Solutions Store + CRM

The API, business logic, scheduled jobs and integrations, written in **core PHP** (no framework) on a **MySQL** database. This document follows from:
- [info.md](info.md): business rules, roles and flows;
- [frontend.md](frontend.md): screens, routes and what each one calls;
- [database.md](database.md): tables, constraints and transactions.

Last updated: 26 Dec 2026.

---

## 1. Overview

```
 Browser (store / CRM)                                    Razorpay          SMS / Email
        │ HTTPS, one domain: siddhivinayak.cloud             │ webhooks          ▲
        ▼                                                    ▼                   │
 ┌──────────────────────────── Nginx (one server) ──────────────────────────────┐
 │  /api/*    ──► PHP-FPM ──► backend/public/index.php   (the API)                │
 │  /media/*  ──► files on disk: backend/storage/public  (product photos)         │
 │  the rest  ──► Next.js on 127.0.0.1:3000             (store and CRM screens)   │
 └──────────────────────────────────────────────────────────────────────────────┘
   Next.js server ──► 127.0.0.1:8080/api/v1, buyer's cookie forwarded ──► the same PHP API

 One PHP request:  router ─► pipeline (request ID · origin · rate limit · session · permission
                              · validation · idempotency) ─► controller ─► service ─► PDO ─► MySQL 8.4
 cron, every minute:  php backend/bin/cron.php ─► expire unpaid orders · send notifications
                              · render invoices · clear Next.js cache tags · clean up
```

- **Two programs, one domain.**
  - `frontend/` is the Next.js app: the store pages and the CRM screens (frontend.md).
  - `backend/` is the PHP API under `/api/v1`, plus the cron jobs.
  - Nginx serves both from `siddhivinayak.cloud`, so the browser sees one origin. Cookies work and no CORS is needed.
- **Only PHP touches the database.** Next.js gets every piece of data from the API:
  - The browser calls `/api/v1` directly for actions (add to cart, place order, save a product).
  - Next.js server components call the same API over `127.0.0.1` for the first page load. They forward the buyer's cookie, so the prices are right for that buyer (frontend.md §4).
- **Services are the only door to data.** Controllers and cron jobs both call services. Permission checks, validation and business rules live in the services, so no entry point can skip them.
- **Core PHP** means no framework: no Laravel, Symfony, Slim or CodeIgniter. Composer is used for the class autoloader and the few libraries listed in §2.
- **No Docker** or other containers anywhere. Nginx, PHP, MySQL and Node.js are installed directly on the server (§16) and on developer computers (§16.1).

---

## 2. Stack and libraries

| Need | Choice |
|---|---|
| Language | **PHP 8.4** or newer, with `declare(strict_types=1);` in every file. Extensions: `pdo_mysql`, `mbstring`, `intl`, `gd`, `exif`, `fileinfo`, `curl`, `sodium`, `opcache` |
| Web server | **Nginx + PHP-FPM**. Nginx hands only `backend/public/index.php` to PHP; no other PHP file can be reached from the web. |
| Routing and HTTP | Our own small router and request pipeline (`backend/src/Http`). No framework. |
| Database | **MySQL 8.4 LTS** through **PDO** with prepared statements (database.md §1.1). No ORM. |
| Migrations | Plain SQL files and `bin/migrate.php` (database.md §13) |
| Validation | Our own validator (`backend/src/Validation`) with one rules class per request body. The rules match the frontend's Zod schemas (§4.12). |
| Passwords | `password_hash()` with `PASSWORD_ARGON2ID` (memory 19 MiB, 2 iterations, 1 thread, as OWASP recommends), `password_verify()`, `password_needs_rehash()` |
| Random values and hashing | `random_bytes()`, `random_int()`, `hash()`, `hash_hmac()`, and `hash_equals()` for constant-time compares |
| Scheduled jobs | **cron** runs `php bin/cron.php` every minute (§10). No worker process and no queue server. |
| Rate limiting | Our own counter table in MySQL (`rate_limits`) |
| Payments | **Razorpay** REST API called with cURL; Checkout.js in the browser; webhooks |
| SMS | **MSG91** (or another Indian provider) REST API with cURL, using DLT-registered templates |
| Email | **PHPMailer** over SMTP: the domain's Hostinger mailbox, or a transactional SMTP service |
| File storage | The server's own disk: `backend/storage/public` (served by Nginx at `/media`) and `backend/storage/private` (only through PHP) |
| Image processing | **GD**: re-encode, strip EXIF/GPS, resize, save as WebP |
| File type detection | `finfo`, which reads the file's first bytes |
| PDF (invoice, packing slip) | **Dompdf**: an HTML template turned into a PDF, with no headless browser. Noto Sans is embedded for the ₹ sign. |
| Logging | Our own JSON-lines logger writing to `backend/storage/logs/` (rotated by `logrotate`) |
| Error tracking | Sentry PHP SDK (optional, recommended) |
| Tests | **PHPUnit**: unit tests, and integration tests against a real MySQL test database. Playwright for end-to-end tests (frontend.md §17). |
| Code checks | `php -l`; **PHPStan** (level 8) for types; **PHP-CS-Fixer** (PER coding style) for formatting |

**Composer packages.** This is the complete list; a new one needs a written reason in the pull request.
- **Runtime:** `phpmailer/phpmailer`, `dompdf/dompdf`, and `sentry/sentry` (optional).
- **Development only:** `phpunit/phpunit`, `phpstan/phpstan`, `friendsofphp/php-cs-fixer`.

---

## 3. Folder structure

```
backend/
  public/
    index.php                     # the ONLY file Nginx runs: boots the app and hands over to the router
  src/                            # namespace SV\ (Composer PSR-4 autoload)
    bootstrap.php                 # reads .env, builds the services (plain constructors, no container library)
    Http/
      Router.php  Request.php  Response.php  Context.php
      Pipeline/                   # RequestId, OriginCheck, RateLimit, Session, Access, Validate, Idempotency (§4.11)
      AppError.php  ErrorCodes.php   # error codes → HTTP status (§4.4)
    Routes/
      auth.php  store.php  account.php  crm.php  webhooks.php   # every endpoint in §8, one entry each
    Controllers/                  # thin: take the validated input → call a service → return an array
      Auth/  Store/  Account/  Crm/  Webhooks/
    Auth/
      Sessions.php  Passwords.php  Otp.php  Viewer.php  Cookies.php
    Rbac/
      Permissions.php             # every permission key and label (§6.1)
      Can.php                     # can($actor, $key), assertCan($actor, $key)
    Services/
      CatalogService  SearchService  PricingService  TaxService  CartService  CheckoutService
      OrderService  PaymentService  InvoiceService  StockService  PurchaseService  VendorService
      RetailerService  CustomerService  AccountService  StaffService  RoleService  SettingsService
      UploadService  NotificationService  AuditService  DashboardService  CacheService
    Dto/                          # database rows → API shapes (ViewerProduct, CrmOrder …)
    Validation/
      Validator.php
      Rules/                      # Mobile, Email, Gstin, Pan, Pincode, Money, Quantity …
      Requests/                   # one class per request body (PlaceOrderRequest …)
    Domain/Enums/                 # PHP enums with the values in database.md §3
    Db/
      Db.php                      # PDO connection (database.md §1.1) and transaction() with deadlock retry
      Uuid.php                    # UUID v7, binary ↔ text
    Integrations/
      Razorpay.php  Sms.php  Mailer.php  Storage.php  Pdf.php
    Jobs/                         # one class per cron job (§10)
    Support/
      Money.php  Gst.php  Gstin.php  IndianStates.php  Clock.php  Logger.php  Env.php
  bin/
    cron.php  migrate.php  seed.php  seed-demo.php  grants.php  test-db.php
  database/
    migrations/0001_init.sql …    # database.md §5 and §13
  templates/
    email/  sms/  pdf/            # invoice.php, packing-slip.php: plain PHP templates with escaped output
  storage/                        # writable by PHP; never inside public/
    public/                       # product photos, logos, datasheets → served by Nginx at /media/
    private/                      # retailer documents, vendor invoices, delivery proofs, invoice PDFs
    logs/
  tests/
    Unit/  Integration/  Http/    # PHPUnit
  composer.json  composer.lock  phpunit.xml  phpstan.neon  .php-cs-fixer.php
  .env.example                    # the real .env is never in git (§14)
contract/                         # at the repository root, read by the backend AND the frontend tests
  permissions.json  gst-cases.json  gstin-cases.json  field-rules.json
```

Rules:
- Every PHP file starts with `declare(strict_types=1);`.
- Only `public/index.php` can be reached from the web. `src/`, `bin/`, `templates/`, `storage/`, `vendor/` and `.env` sit outside the web root.
- Controllers never run SQL. Services do, through `Db`.
- SQL always uses bound parameters (`:name`). Column and sort names that come from a request are picked from an allow-list, never pasted into the SQL.

---

## 4. API conventions

### 4.1 Base URL: where the API starts

| Environment | API base URL |
|---|---|
| Production | `https://siddhivinayak.cloud/api/v1` |
| Staging | `https://staging.siddhivinayak.cloud/api/v1` |
| Local | `http://localhost:3000/api/v1` (Next.js forwards it to PHP on `127.0.0.1:8080`; §16.1) |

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

- JSON (UTF-8) in and out. The only exceptions are file uploads (`multipart/form-data`) and PDF downloads.
- Field names are `camelCase`. Enum values are `UPPER_SNAKE` exactly as in [database.md §3](database.md). Database columns are `snake_case`; the DTOs in `src/Dto` map them.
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
| `VALIDATION_FAILED` | 422 | Body or query fails validation (§4.12) or a business rule about a field |
| `UNAUTHENTICATED` | 401 | No valid session |
| `FORBIDDEN` | 403 | Logged in but missing the permission, or not the owner of the resource |
| `PASSWORD_CHANGE_REQUIRED` | 403 | Staff with `mustChangePassword`; only change-password and logout are allowed |
| `RETAILER_PENDING` / `RETAILER_REJECTED` / `RETAILER_SUSPENDED` | 403 | Retailer login when the account is not approved (section 5.2) |
| `ACCOUNT_DISABLED` | 403 | Disabled user or deactivated staff |
| `ACCOUNT_LOCKED` | 403 | Too many failed logins; `retryAfterSeconds` included |
| `NOT_FOUND` | 404 | Missing, or not visible to this caller (the API never reveals that something exists) |
| `CONFLICT` | 409 | Duplicate (mobile, email, GSTIN, SKU, slug, vendor invoice number) |
| `VERSION_CONFLICT` | 409 | Edited a stale `version`. `updatedBy` and `updatedAt` are included so the UI can say who changed it. |
| `INVALID_STATUS_TRANSITION` | 409 | Order, purchase or retailer is no longer in the expected status |
| `OUT_OF_STOCK` | 409 | Not enough stock; `items: [{ variantId, available }]` included |
| `PRICE_CHANGED` | 409 | The order total differs from `expectedTotalPaise`; a fresh `quote` is included |
| `PUBLISH_CHECK_FAILED` | 422 | Product can't go live; `missing: ["photo", "prices:SKU-123"]` included |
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
- **Same key while the first request is still running:** `409 REQUEST_IN_PROGRESS`.

### 4.6 Concurrency
- **Edits** of products, variants, prices, purchases and roles send `version`. A stale version gives `409 VERSION_CONFLICT`.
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
- **Every non-GET request** must carry an `Origin` header equal to `APP_ORIGIN` (or `Sec-Fetch-Site: same-origin`); otherwise `403`.
- Non-GET requests must use `Content-Type: application/json`, except upload routes (`multipart/form-data`).
- GET requests never change data.
- **No CORS:** the API sends no `Access-Control-*` headers.
- `/webhooks/*` skips the origin check and is verified by signature instead.

### 4.9 Rate limits

| What | Limit | Keyed by |
|---|---|---|
| `POST /auth/otp/send` | 1 per 60 s and 5 per hour per mobile; 20 per hour per IP | mobile, IP |
| `POST /auth/otp/verify` | 5 wrong codes per challenge, then the challenge is dead | challenge |
| `POST /auth/login`, `POST /crm/auth/login` | 10 per 15 min per IP + identifier | IP, identifier |
| Sign-up / application uploads | 20 per hour | verification token or session |
| `POST /store/orders` | 10 per 10 min | user |
| `GET /store/search/suggest` | 60 per min | IP |
| Everything else | 300 per min per session (600 for staff) | session or IP |

**Account lockout:** after 5 failed logins in a row, the account is locked for 15 minutes and the owner is told by SMS or email. Successful login resets the counter.

The counters live in the `rate_limits` table, one row per bucket (for example `otp_send:mobile:+91…`). Each check is a single `INSERT … ON DUPLICATE KEY UPDATE`, so two requests at the same moment can't both slip through.

**The client's IP address:** PHP reads `X-Forwarded-For` only when the request comes from an address in `TRUSTED_PROXIES` (Nginx or the Next.js server on the same machine). Nginx sets that header itself, so a browser can't fake it (§16).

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

### 4.11 The request pipeline

Every request goes through `public/index.php`, then the `Router`, then the pipeline. The pipeline does, in order:
1. Request ID.
2. Origin check.
3. Rate limit.
4. Load the session and check the access level.
5. Check the permission.
6. Validate params, query and body (§4.12).
7. Idempotency.
8. Call the controller.
9. Turn an `AppError` into the error shape (§4.4). Anything else becomes `INTERNAL`.
10. Log the outcome.

Each endpoint is one entry in `src/Routes/*.php`:

```php
// backend/src/Routes/crm.php
$r->post('/crm/orders/{id}/status', [OrderController::class, 'changeStatus'],
    access: 'staff:orders.update_status',
    params: ['id' => 'uuid'],
    body:   OrderStatusChangeRequest::class,      // backend/src/Validation/Requests/
);

// backend/src/Controllers/Crm/OrderController.php
final class OrderController
{
    public function __construct(private readonly OrderService $orders) {}

    public function changeStatus(Context $ctx, string $id, OrderStatusChangeRequest $body): array
    {
        return $this->orders->changeStatus($ctx->actor, $id, $body, $ctx);
    }
}
```

Services check permissions again with `$this->can->assertCan($actor, 'orders.update_status')`. That way a cron job, or a future endpoint calling the service, can't skip the check.

### 4.12 Validation

- **Before the controller runs**, a rules class in `src/Validation/Requests/` checks every request body, query and path parameter. Unknown fields are refused with `422`, not ignored.
- **Same rules as the browser.** The rules match the frontend's Zod schemas (frontend.md §10): same limits, same patterns, same plain-English messages. The browser checks first for speed; the PHP check is the one that counts.
- **Keeping the two sides the same:**
  - the `contract/` folder at the repository root lists valid and invalid examples for every field rule, the GSTIN check digit and the GST maths;
  - PHPUnit and Vitest both run every case, so a rule changed on one side only fails the build.
- **Clean-up before checking:**
  - text is trimmed and Unicode-normalised (NFC, with the `intl` extension's `Normalizer`);
  - mobiles are stored as `+91…`, emails in lower case, and GSTIN and PAN in upper case.

---

## 5. Authentication and sessions

### 5.1 Sessions

| | Store (`__Host-sv_session`) | CRM (`__Host-sv_staff`) |
|---|---|---|
| Table | `user_sessions` | `staff_sessions` |
| Token | 32 random bytes (base64url) in the cookie; only its SHA-256 is stored | same |
| `FULL` lifetime | 30 days, extended on use (at most once a day); hard limit 90 days | 2 h idle, 12 h hard limit |
| `RETAILER_APPLICATION` lifetime | 30 minutes | — |
| Rotation | A new token on every login and on scope change | New token on every login |
| Revoked when | logout; password change/reset (all other sessions); account disabled; retailer suspended | logout; password reset by Owner; deactivated; role changed (forces re-login) |

The two cookies are separate: a store session can never open a CRM page or endpoint, and the other way round.

- **Reads never set cookies.**
  - The sliding lifetime lives in the session row (`expires_at`). The cookie's own `Max-Age` is the hard limit: 90 days for the store, 12 h for staff.
  - So a page rendered by Next.js, which forwards the cookie but can't pass a new one back, never drops a session.
  - A new cookie is set only by login, logout and a scope change, and the browser calls those endpoints directly.
- **Local development** on `http://localhost` uses the same cookies without the `__Host-` prefix and without `Secure` (`COOKIE_SECURE=false`, §14).

### 5.2 Store login (`POST /auth/login`)
1. **Find the user.** Look up the user by mobile (normalised to `+91…`) or email (lower-case). If there is no such user, still verify against a dummy hash so the response time is the same, then answer "Mobile/email or password is wrong".
2. **Check lockout and password.** If the account is locked, refuse. Verify the argon2id hash; on failure increase `failedLoginCount` (lock at 5).
3. **Check the account.** A disabled account gives `ACCOUNT_DISABLED`.
4. **Retailers that are not approved:**
   - **`PENDING` or `REJECTED`:** create a `RETAILER_APPLICATION` session (30 min) and answer `403` with `RETAILER_PENDING` or `RETAILER_REJECTED` plus `redirectTo: "/retailer/application"`. That session can only use `/retailer-application/*`.
   - **`SUSPENDED`:** `403 RETAILER_SUSPENDED`, with no session.
5. **Everyone else:** create a `FULL` session, reset the counter, set `lastLoginAt`, and return the viewer.

### 5.3 OTP
- `POST /auth/otp/send { mobile, purpose }`:
  1. Make a 6-digit code with a cryptographic RNG and store its HMAC-SHA256 (key `OTP_SECRET`). It is valid for 10 minutes.
  2. Send it by SMS **directly**; OTPs don't wait for the outbox.
  3. **`SIGNUP` with a number that already has an account:** `409 CONFLICT` "This number is already registered. Log in or reset your password."
  4. **`PASSWORD_RESET`:** always answers "If an account exists, we've sent a code", so the endpoint can't be used to find accounts.
- `POST /auth/otp/verify { mobile, purpose, code }`:
  - Compare in constant time; 5 wrong tries kill the challenge.
  - On success, issue a **verification token** (random; stored hashed) valid for 60 minutes for `SIGNUP` and 15 minutes for `PASSWORD_RESET`. It is single-use: marked used when the sign-up or reset succeeds.
- **DLT requirement:** Indian SMS rules (TRAI DLT) require a registered sender ID and pre-approved templates. Register them **before launch**; approval can take several days.

### 5.4 Passwords
- At least 8 characters, and not in a list of the 10,000 most common passwords. There is no forced-complexity rule.
- **Changing your own password** needs the current one and revokes all other sessions.
- **Staff passwords:**
  - The Owner can reset a staff password. That makes a temporary password, shown once, and sets `mustChangePassword`.
  - Until the password is changed, every CRM endpoint except change-password and logout answers `PASSWORD_CHANGE_REQUIRED`.
- **Phase 2:** two-step login (TOTP) for Owner and Manager.

### 5.5 Who is the viewer? (price decision)

```php
// backend/src/Auth/Viewer.php
final readonly class Viewer
{
    private function __construct(
        public string  $kind,        // 'VISITOR' | 'USER'
        public string  $buyerType,   // 'CUSTOMER' | 'RETAILER'
        public ?string $userId = null,
        public ?string $name = null,
    ) {}

    public static function visitor(): self
    {
        return new self('VISITOR', 'CUSTOMER');
    }
}

// buyerType is 'RETAILER' only when ALL are true:
//   users.type = RETAILER, users.status = ACTIVE, retailer_profiles.status = APPROVED, session scope = FULL.
// It is re-read from the database on every request (never trusted from a cookie or the client).
```

---

## 6. Authorization (RBAC)

### 6.1 Permission keys

Defined once in `backend/src/Rbac/Permissions.php`, seeded into `permissions` ([database.md §10](database.md)), and used in section 8. The same keys are in `contract/permissions.json`, and tests on both sides check their own list against it, so the CRM's `can("prices.edit")` checks can't drift from the backend.

| Key | Allows |
|---|---|
| `dashboard.view` | See the dashboard (tiles are filtered by the other permissions) |
| `catalog.view` | View products, categories, brands, stock and stock history |
| `catalog.edit` | Create and edit products, variants (not prices), images, specs, categories and brands; publish, unpublish and archive |
| `prices.edit` | Set MRP, customer price and retailer price |
| `cost_price.view` | See `costPricePaise` on products and inventory. Without it, the field is **removed from responses**, not just hidden. |
| `stock.adjust` | Manual stock adjustments |
| `purchases.view` | View vendors and purchases (including their amounts) |
| `purchases.manage` | Add and edit vendors; create, edit, receive and cancel purchases |
| `orders.view` | View orders, invoices and packing slips |
| `orders.update_status` | Move orders forward, add or correct delivery details, add notes, record returns |
| `orders.cancel` | Cancel orders |
| `payments.record` | Record payments received (COD / bank transfer) and refunds |
| `customers.view` | View customers, retailers, retailer documents and review history |
| `retailers.approve` | Approve, reject, suspend and re-activate retailers |
| `activity.view` | View the activity log |
| `staff.manage` | Staff accounts and roles |
| `settings.manage` | Settings |

> **Point to confirm with the client:** the info.md matrix lets Store/Inventory staff create purchases but not "see cost prices". Purchase entries necessarily show what was paid. As written, `cost_price.view` hides the **current cost on products and inventory**, while anyone with `purchases.view` sees the amounts on purchase entries. If purchase amounts must be hidden from Store staff too, they would need to receive stock without entering costs, and Accounts would fill the costs in later.

### 6.2 Rules
- **Every check happens on the server:** in the request pipeline (§4.11) and again in the service (`assertCan`).
- **Permission caching:** a staff member's permissions are loaded with the session on each request (one indexed query). Role edits take effect on the next request, and a role change on a staff member revokes their sessions.
- **Owner safety:** the Owner role (`isSystem`) can't be edited or deleted. The last active Owner can't be deactivated, demoted or have their role changed.
- **Self-protection:** staff can't change their own role or deactivate themselves.
- **Buyer ownership:** buyer endpoints only ever touch the caller's own records. Order lookups use `orderNumber` **and** `userId`; a mismatch gives `404`, not `403`.

---

## 7. Business logic

### 7.1 Pricing (`PricingService`)
- Stored prices **exclude GST** (database.md §1).
- **Price for a viewer:** `buyerType === "RETAILER" ? retailerPricePaise : customerPricePaise`. A variant with no price set yet is not purchasable and is never shown on the store.
- **Price including GST:** `ex + roundHalfUp(ex × gstRateBp / 10000)`.
- **Display:** `settings.pricing.customerDisplay` / `retailerDisplay` (`INCL_GST` or `PLUS_GST`) gives the `ViewerPrice` shape in frontend.md §6.4. `retailComparePaise` is filled only for approved retailers. `mrpPaise` is sent only if it is above the customer price, converted the same way as the display price.
- **Viewer DTO rule:** `ViewerProduct::from()` (in `src/Dto`) is the only function that turns a variant into an API shape for the store. It outputs exactly one price and never `costPricePaise` or the other buyer type's price. PHPUnit tests check this for every viewer type.
- **Quote-only products** (`sale_mode = QUOTE`, made-to-order panels; info.md Q3):
  - they have no variants and no price;
  - the DTO sends `kind: "QUOTE"` with `quoteTypes`, `leadTime` and `quoteNote`, and the store shows "Price on request";
  - they can't be added to a cart, and the cart and order endpoints refuse them.
- **Publish check:** a product can go live only with at least one image. A `CART` product also needs at least one active variant with both prices; a `QUOTE` product needs a lead time.
- **CRM "enter incl. GST" helper:**
  1. Compute `ex₀ = round(incl × 10000 / (10000 + rate))`.
  2. Pick whichever of `ex₀ − 1`, `ex₀`, `ex₀ + 1` gives back exactly the typed incl. figure.
  3. If none does, use `ex₀` and warn ("Customer will pay ₹999.01").

### 7.2 GST (`TaxService`)
- **Tax type:**
  - delivery address state = company state (`"24"`, Gujarat) → `INTRA_STATE` (CGST + SGST);
  - otherwise → `INTER_STATE` (IGST).
- **Per line:**
  - `taxable = unitPrice × qty`.
  - Intra-state: CGST = SGST = `roundHalfUp(taxable × (rate / 2) / 10000)`.
  - Inter-state: IGST = `roundHalfUp(taxable × rate / 10000)`.
- **Delivery charge:** taxable at `settings.delivery.gstRateBp`. The accountant must confirm the rate for delivery charges billed with goods.
- **Total** = subtotal + delivery + all taxes.
- **Round-off:** if `settings.orders.roundTotalToRupee`, round the total to the nearest rupee and store the difference in `roundOffPaise`.
- **Integer maths only**, never floats. For non-negative values, `roundHalfUp(a / b) = intdiv(a + intdiv(b, 2), b)`:
  - IGST = `intdiv(taxable × rate + 5000, 10000)`;
  - CGST = SGST = `intdiv(taxable × rate + 10000, 20000)`.

  PHP integers are 64-bit, so paise × basis points never overflows.
- All of this lives in `backend/src/Support/Gst.php`, tested with the shared cases in `contract/gst-cases.json`: 0/5/18/40%, odd paise, intra/inter, round-off. The frontend's display helpers run the same cases.

### 7.3 Cart (`CartService`)
- **The cart stores only variant and quantity.** Prices are computed on every read for the current viewer.
- **Each line returns a notice:**
  - `PRICE_CHANGED` (the price differs from `seenUnitPricePaise`, which is then updated);
  - `OUT_OF_STOCK`;
  - `ONLY_N_LEFT`;
  - `UNAVAILABLE` (unpublished, archived or no price).
- **Quantity:** 1 to 9,999, and never above current stock (it is capped, and the line gets a notice).
- **Merge** (`POST /store/cart/merge`): add the guest quantities to the server cart, cap them, skip unavailable variants, and report what was skipped.
- **Preview** (`POST /store/cart/preview`): prices a guest cart for the current viewer **without saving anything**.

### 7.4 Checkout and placing an order (`CheckoutService`)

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

**In one transaction** ([database.md §8](database.md)):
1. Decrease stock per line with the conditional `UPDATE … WHERE stock_on_hand >= :qty` and check `rowCount()`, in variant-ID order (database.md §8). If any line fails, abort with `OUT_OF_STOCK` and the available quantities.
2. Re-read the variants and products (published, not archived, active, priced) and compute lines and totals (sections 7.1–7.2).
3. If `total ≠ expectedTotalPaise`, abort with `PRICE_CHANGED` and a fresh quote.
4. Insert:
   - the order (`SV-` + the next `order_number_seq` value, zero-padded to 6) with copies of the address, GSTIN and tax type;
   - the items;
   - stock movements (`ORDER_PLACED`, with `stockAfter`);
   - order event(s).
5. Set the status by payment method:
   - **ONLINE:** `AWAITING_PAYMENT`, `paymentDueBy = now + settings.payments.paymentWindowMinutes` (30).
   - **COD:** `PLACED`, `placedAt = now`, notifications `order.placed` (buyer) and the staff alert.
6. Empty the cart.

**No outside calls inside a transaction.** Razorpay, SMS, email and the Next.js cache are called only after the commit, so a slow outside service never holds a database lock.

**After commit (ONLINE):** create the Razorpay order (section 7.5) and return its checkout parameters. If Razorpay fails, the order still exists. The response says `payment: null` with `paymentError`, and the buyer uses **Try again** (`/payment/retry`). The expiry job cleans up if they never pay.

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

### 7.5 Payments: Razorpay (`PaymentService`, cURL)

**Create:**
1. Call `POST /v1/orders` with `{ amount: totalPaise, currency: "INR", receipt: orderNumber, notes: { orderId } }`.
2. Save a `payments` row (`CREATED`, `providerOrderId`).
3. Set the Checkout `timeout` to the seconds left until `paymentDueBy` minus 2 minutes, so the payment window closes before the order expires.
4. **Automatic capture** must be on in the Razorpay dashboard.

**Verify** (`POST /store/orders/{orderNumber}/payment/verify` 🔁, called by the browser after Checkout succeeds):
1. Check that the order belongs to the caller and that `razorpayOrderId` matches its payment row.
2. Check the signature: `hash_hmac('sha256', $razorpayOrderId . '|' . $razorpayPaymentId, RAZORPAY_KEY_SECRET)` against `razorpaySignature`, compared with `hash_equals()`.
3. Fetch the payment from Razorpay and confirm `status = captured` and `amount = totalPaise`.
4. Call `markPaid()`.

**Webhook** (`POST /webhooks/razorpay`):
1. Read the **raw** body (`file_get_contents('php://input')`, before any JSON decoding) and check `X-Razorpay-Signature` = `hash_hmac('sha256', $rawBody, RAZORPAY_WEBHOOK_SECRET)` with `hash_equals()`.
2. Insert into `payment_webhook_events` keyed by the `x-razorpay-event-id` header. If the event is already there, answer `200` and do nothing.
3. Handle the event:

   | Event | Action |
   |---|---|
   | `payment.captured`, `order.paid` | `markPaid()` |
   | `payment.failed` | Mark the payment row `FAILED` with the reason; the order stays awaiting payment until expiry |
   | `refund.processed` | Add a staff-only order event ("Refund rfnd_… processed in Razorpay; record it") unless it is already recorded |
4. Answer `200` when done, or `500` on failure so Razorpay retries.

**`markPaid($providerOrderId, $providerPaymentId)`**, in one transaction, with the order locked (`SELECT … FOR UPDATE`):

| Order state found | What happens |
|---|---|
| `AWAITING_PAYMENT` | Payment `CAPTURED`; order `PLACED` with `placedAt`; `paymentStatus = PAID`; event; notifications `order.placed` + staff alert |
| Already `PAID` with this payment | Nothing (repeat call) |
| Already `PAID` with **another** payment (paid twice) | Record the new payment as `CAPTURED`; order event "Duplicate payment pay_…: refund it" (staff only); staff alert email |
| `CANCELLED` (paid after expiry) | Record the payment `CAPTURED`; `paymentStatus = REFUND_PENDING`; staff-only event and staff alert "Payment received for cancelled order: refund it". Stock is **not** taken again. |

**Refunds in v1:** made by staff in the Razorpay dashboard, then recorded in the CRM (section 7.7). Automatic refunds through the API are a phase 2 item.

### 7.6 Order status steps (`OrderService`)

`POST /crm/orders/{id}/status` with `{ "from": "PACKED", "to": "DISPATCHED", "note": "…", "delivery": { … } }`.

| From → To | Who | Required in the request | Side effects (same transaction) |
|---|---|---|---|
| `AWAITING_PAYMENT` → `PLACED` | system only (`markPaid`) | — | see 7.5 |
| `PLACED` → `CONFIRMED` | `orders.update_status` | — | `confirmedAt`; notify buyer `order.confirmed` |
| `CONFIRMED` → `PACKED` | `orders.update_status` | — | `packedAt` |
| `PACKED` → `DISPATCHED` | `orders.update_status` | `delivery.method`; `carrierName` + `trackingNumber` for COURIER/TRANSPORT; `vehicleNumber` for OWN_VEHICLE; `expectedDeliveryDate`; `ewayBillNumber` (12 digits) when the consignment is over ₹50,000 | `dispatchedAt`; **invoice number taken** (7.8); delivery details saved on the order and in the event; the PDF is rendered by the `invoice.render` cron job; notify buyer `order.dispatched` with tracking |
| `DISPATCHED` → `OUT_FOR_DELIVERY` | `orders.update_status` | — | `outForDeliveryAt` (optional step) |
| `DISPATCHED` / `OUT_FOR_DELIVERY` → `DELIVERED` | `orders.update_status` | optional `receiverName`, `proofUploadId` | `deliveredAt`; notify buyer `order.delivered`. COD stays `UNPAID` until a payment is recorded. |
| `AWAITING_PAYMENT`, `PLACED`, `CONFIRMED`, `PACKED` → `CANCELLED` | staff `orders.cancel` | `reason` | see 7.7 |
| `PLACED`, `CONFIRMED` → `CANCELLED` | the buyer (up to `settings.orders.buyerCanCancelUntil`) | `reason` (from the list) | see 7.7 |

Any other move gives `409 INVALID_STATUS_TRANSITION`. Steps can't be skipped, except the optional `OUT_FOR_DELIVERY`.

**Delivery details after dispatch:** `PATCH /crm/orders/{id}/delivery` fixes typos in them. The change is recorded as an event, and the buyer sees the new values.

### 7.7 Cancelling, payments received, refunds, returns

**Cancel** (buyer or staff), in one transaction:
1. Lock the order and check the transition.
2. Put stock back with `ORDER_CANCELLED` movements.
3. Set `cancelledAt`, `cancelledBy` and `cancelReason`.
4. If the order was `PAID`, set `paymentStatus` to `REFUND_PENDING`.
5. Write the event and notify `order.cancelled` (and alert staff if a refund is needed).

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

### 7.8 GST invoices (`InvoiceService`)

**When:** on `DISPATCHED`, in the same transaction:
1. Compute the financial year in IST (April–March, e.g. `2026-27`).
2. Lock the `document_sequences` row `INVOICE:2026-27` (`SELECT … FOR UPDATE`), take `next_value` and increment it.
3. Insert the `invoices` row, numbered `{prefix}/{yy-yy}/{seq:5}` (e.g. `SV/26-27/00001`, ≤ 16 characters).

The numbers are gapless because the sequence row is updated in the dispatch transaction.

**Rendering:**
- The `invoice.render` cron job builds the PDF with Dompdf from `templates/pdf/invoice.php`, stores it under `storage/private/` and sets `invoices.pdf_upload_id`.
- If someone downloads before the job has run, the PDF is rendered on the spot and saved.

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

### 7.9 Stock and purchases (`StockService`, `PurchaseService`)
- **Stock changes** only through the functions in `StockService`, which always write the movement row in the same transaction (database.md §8). Nobody updates `stock_on_hand` anywhere else: a CI check fails if the column name appears in any PHP file other than `StockService.php` and the read-only DTOs.
- **Manual adjustment** (`POST /crm/inventory/adjustments` 🔁):
  - Body: `{ variantId, quantityChange, reason, note }`. `quantityChange` is not 0, and stock can't go below 0.
  - A reason is required, and `note` is required when the reason is `OTHER`.
  - Written to the audit log.
- **Purchases:**
  - **Draft:** fully editable, and totals are recomputed on save.
  - **Receive** (🔁): lock the draft; for each item, raise stock, set the variant's `costPricePaise`, and write a `PURCHASE_RECEIVED` movement; mark it `RECEIVED`; write the audit log. After that the purchase can't be edited.
  - **Cancel:** drafts only.
  - **Duplicates:** the same vendor invoice number twice for a vendor gives `409 CONFLICT`.

### 7.10 Uploads and files (`UploadService`)

| Purpose | Allowed types (by content) | Max size | Folder | Who can upload | Who can open |
|---|---|---|---|---|---|
| `RETAILER_DOCUMENT` | PDF, JPEG, PNG | 5 MB | private | `verification` (sign-up) or `application` (re-submit) | `customers.view` |
| `PRODUCT_IMAGE` | JPEG, PNG, WebP | 10 MB | public | `catalog.edit` | everyone |
| `PRODUCT_DATASHEET` | PDF | 10 MB | public | `catalog.edit` | everyone |
| `CATEGORY_IMAGE`, `BRAND_LOGO` | JPEG, PNG, WebP (**no SVG**: it can carry script) | 5 MB | public | `catalog.edit` | everyone |
| `PURCHASE_INVOICE` | PDF, JPEG, PNG | 10 MB | private | `purchases.manage` | `purchases.view` |
| `DELIVERY_PROOF` | JPEG, PNG | 10 MB | private | `orders.update_status` | `orders.view` |
| `INVOICE_PDF` | made by the server | — | private | the `invoice.render` cron job | `orders.view`; the buyer of that order |
| `COMPANY_LOGO` | PNG, JPEG | 2 MB | public | `settings.manage` | everyone |

**Processing:**
1. **Size:** Nginx and PHP cap the request (`client_max_body_size 12m`; `upload_max_filesize = 10M`, `post_max_size = 12M`), and the service checks the limit for the purpose. A larger file is refused (`413`).
2. **Type:** detected from the first bytes with `finfo` (`FILEINFO_MIME_TYPE`). A file whose content isn't allowed for the purpose is refused (`415`). The file name and the type the browser claims are ignored.
3. **Images** are decoded and re-encoded with GD, which drops EXIF and GPS data; the EXIF orientation is applied first. Product images are resized to at most 2400 px and saved as WebP, plus 400, 800 and 1600 px copies for the store (frontend.md §15).
4. **PDFs** must start with `%PDF-`.
5. Compute the SHA-256 (`hash_file`).
6. Store under `storage/{public|private}/{purpose}/{yyyy}/{mm}/{uuid}.{ext}`. The extension comes from the detected type. The original file name is kept only as metadata.
7. Create an `uploads` row with `status = TEMP` and `expires_at = now + 24 h`.
8. When a record links the file (product images, a retailer submission, a purchase), the row turns `ATTACHED` in that same transaction.

**Public files** (product photos, logos, datasheets) are served straight from disk by Nginx at `/media/…`, with long cache headers. Nginx never runs PHP under `/media/`.

**Private files** open only through `GET /crm/files/{uploadId}`, or the buyer's invoice endpoint:
1. Check the permission for the file's purpose (table above), or that the buyer owns the order.
2. Answer with the header `X-Accel-Redirect: /_protected/<storage key>`. Nginx then sends the file from `storage/private/` through an `internal` location, which a browser can't open directly.
3. Headers: PDFs get `Content-Disposition: attachment`. Every private file gets `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`.
4. In local development there is no Nginx, so PHP streams the file itself with `readfile()`.

There are no shareable links to private files. Each download is a fresh, permission-checked request carrying the staff or buyer cookie.

**Malware scan** (ClamAV) for uploaded documents is a phase 2 item.

### 7.11 Retailer sign-up and review (`RetailerService`)

**Sign-up** (`POST /auth/signup/retailer`):
1. Validate the whole body with `RetailerSignupRequest`, which has the same rules as the frontend form (frontend.md §10). In particular:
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

**GSTIN check digit** (in `backend/src/Support/Gstin.php`; the frontend has the same check for instant feedback, and both run `contract/gstin-cases.json`):
- Map characters `0–9` to 0–9 and `A–Z` to 10–35.
- For the first 14 characters, multiply each value by 1, 2, 1, 2, … in turn. Add up `floor(product / 36) + (product % 36)` for each.
- The check value is `(36 − sum % 36) % 36`, mapped back to a character. It must equal character 15.

**Checks shown to staff** (computed on read): GSTIN format ✓, check digit ✓, PAN matches ✓, and "GSTIN state code = address state" ✓/✗. The last one is a warning, not a block.

**Status changes:**

| From → To | Who | Effects |
|---|---|---|
| `PENDING` → `APPROVED` | `retailers.approve` | Needs the 3 required documents to be active. `reviewedBy` and `reviewedAt` set; notify `retailer.approved`; revoke application sessions (they log in again to get a `FULL` session). |
| `PENDING` → `REJECTED` | `retailers.approve` | Reason required; notify `retailer.rejected` with the reason |
| `REJECTED` → `PENDING` | the retailer (`PUT /retailer-application`) | Edited fields and replacement documents; old documents of the same kinds are marked `supersededAt`; `submissionCount + 1`; notify staff |
| `APPROVED` → `SUSPENDED` | `retailers.approve` | Reason required; **revoke all the user's sessions**; carts re-price as a visitor on the next read |
| `SUSPENDED` → `APPROVED` | `retailers.approve` | Notify the retailer |

Every change writes a `retailer_review_events` row and an `audit_logs` row.

### 7.12 Notifications (`NotificationService`)
- **The outbox:**
  - Business transactions insert `notifications` rows.
  - **Sending straight away:** a request that queued messages sends its response first (`fastcgi_finish_request()`), then sends its own rows. The buyer never waits for an email server.
  - **Retries:** the `notifications.dispatch` cron job sends anything left, retrying up to 5 times (1, 5, 15, 60 and 240 minutes). After that it marks the row `FAILED` and emails the staff alert address.
  - OTP SMS skips the outbox: it is sent during the request itself (5.3).

| Template | Channels | To |
|---|---|---|
| `otp.signup`, `otp.password_reset` | SMS (direct) | mobile |
| `retailer.submitted` | Email | staff alert emails |
| `retailer.approved`, `retailer.rejected` | SMS + Email | retailer |
| `order.placed` | Email (buyer); Email (staff alert) | buyer, staff |
| `order.confirmed`, `order.dispatched`, `order.cancelled` | SMS + Email | buyer |
| `order.delivered` | Email | buyer |
| `payment.needs_refund` | Email | staff alert emails |
| `account.locked` | SMS or Email | user / staff |

- SMS text must match the DLT-approved templates word for word, and email templates are plain and readable.
- Turning SMS or WhatsApp off is controlled by `settings.notifications` (info.md Q7). WhatsApp (Meta template messages) is phase 2.

### 7.13 Activity log (`AuditService`)
Written in the same transaction as the change, with `before` and `after` showing only the changed fields.

| Area | Actions |
|---|---|
| Prices | `variant.prices_changed` |
| Products | `product.created`, `product.updated`, `product.published`, `product.unpublished`, `product.archived` |
| Stock | `stock.adjusted`, `purchase.received`, `purchase.cancelled` |
| Retailers | `retailer.approved`, `retailer.rejected`, `retailer.suspended`, `retailer.reactivated` |
| Orders | `order.cancelled_by_staff`, `order.refund_recorded`, `order.payment_recorded` |
| Staff and roles | `staff.created`, `staff.role_changed`, `staff.deactivated`, `staff.password_reset`, `role.created`, `role.updated`, `role.deleted` |
| Settings and logins | `settings.updated`, `staff.login`, `staff.login_failed` |

Order status steps are already recorded in `order_events`, so they are not repeated here.

### 7.14 Settings and the frontend's page cache

- `SettingsService` checks each key with its rules class (database.md §6) and writes the audit log.
- **What Next.js caches:** the content that is the same for every buyer (product text, photos, specs, categories, brands, public settings), under cache tags (frontend.md §4.2). Prices and stock are never in that cache.
- **Clearing the cache:**
  1. A catalogue or settings change writes the affected tags (`product:<id>`, `categories`, `brands`, `settings:public` …) into `cache_revalidations`, **in the same transaction** as the change.
  2. After commit, `CacheService` sends them to `POST http://127.0.0.1:3000/internal/revalidate` with the `X-Revalidate-Secret` header, and deletes the rows that went through.
  3. If Next.js doesn't answer within 2 seconds, the `cache.revalidate` cron job tries again every minute.
- Nginx blocks `/internal/` from the internet, so only the server itself can call it.

### 7.15 Listing, filters and search (`CatalogService`, `SearchService`)

- **Base set:**
  - published, not archived, and in the category (including its subcategories) or brand;
  - `CART` products need at least one active, priced variant;
  - `QUOTE` products are included without one.
- **Price filter and price sort** use the **viewer's** price column: the lowest active variant price per product, for the viewer's buyer type. Quote-only products have no price, so a price filter leaves them out and price sorts put them last.
- **Spec filters:** `opt.Wattage=70 W&opt.Wattage=100 W` means OR within one spec and AND across specs.
  - Each spec becomes one `EXISTS (SELECT 1 FROM variant_options vo WHERE vo.variant_id = v.id AND vo.name = :name AND vo.value IN (…))`.
  - All the specs must match on the **same** variant.
- **Facets**, computed over the filtered set (ignoring each facet's own filter):
  - brand counts;
  - spec value counts (`GROUP BY vo.name, vo.value`, over the variants that match the other selected specs);
  - the price range for this viewer.

  Values with a count of 0 are left out.
- **Search:**
  - **Words:** `MATCH(search_text) AGAINST(:q IN BOOLEAN MODE)`, with `*` added after each word. Characters that mean something in boolean mode (`+ - < > ( ) ~ * " @`) are removed from the buyer's words first.
  - **Codes:** `sku LIKE :prefix` or `model_number LIKE :prefix`.
  - **Ranking:** results are ranked by match score, then published date.
  - **Suggest** returns at most 5 products, 2 categories and 2 brands.
  - Typo tolerance is not in v1 (database.md §7).

---

## 8. API endpoints

Base URL: section 4.1. 🔁 means the endpoint requires an `Idempotency-Key` header (section 4.5).

### 8.1 System

| Method | Path | Access | What it does |
|---|---|---|---|
| GET | `/health` | public | `{ status: "ok", db: "ok", version }`. Used by uptime checks and the deploy script. |
| GET | `/store/settings/public` | public | Company contact (name, address, phone, email), price display modes, payment methods, delivery rules, buyer cancel reasons |

### 8.2 Store accounts (`/auth`)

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

### 8.4 Catalogue (`/store`)

| Method | Path | Access | Query | What it does |
|---|---|---|---|---|
| GET | `/store/categories` | public | — | Category tree with product counts |
| GET | `/store/brands` | public | — | Active brands |
| GET | `/store/products` | viewer | `category`, `brand`, `q`, `minPrice`, `maxPrice` (paise), `opt.<Spec>=<value>` (repeatable), `sort` (`relevance` \| `price:asc` \| `price:desc` \| `newest`), `page`, `pageSize` | Listing with **viewer prices** and `facets` |
| GET | `/store/products/{slug}` | viewer | — | Product detail: images, specs, variants with viewer price and stock state. An old slug answers `{ redirectTo }`. |
| GET | `/store/products/{slug}/content` | public | — | The same product **without any price or stock**: name, brand, photos, specs, description, variant labels and options. Safe for Next.js to cache (frontend.md §4.1). |
| GET | `/store/sitemap` | public | — | Slugs and last-changed dates of published products, categories and brands, for `sitemap.ts` |
| GET | `/store/search/suggest` | public | `q` (≥ 2 characters) | Up to 5 products, 2 categories and 2 brands |

### 8.5 Cart and checkout (`/store`)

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
| POST | `/store/orders/{orderNumber}/payment/retry` | buyer (owner) | — | New checkout parameters while the order is `AWAITING_PAYMENT` and not expired |

### 8.6 My account (`/account`)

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
| GET | `/account/orders/{orderNumber}/invoice` | buyer | — | The invoice PDF, sent through `X-Accel-Redirect` (from Dispatched onwards) |
| GET | `/account/business` | retailer | — | Business details and document status (read-only) |

### 8.7 CRM: login and dashboard (`/crm`)

| Method | Path | Access | Body | What it does |
|---|---|---|---|---|
| POST | `/crm/auth/login` | public | `{ email, password }` | Staff login (separate cookie) |
| POST | `/crm/auth/logout` | staff session | — | Ends the session |
| GET | `/crm/auth/me` | staff session | — | `{ id, name, role, permissions: [...], mustChangePassword }` |
| POST | `/crm/auth/password/change` | staff session (allowed even when a change is required) | `{ currentPassword, newPassword }` | Changes the password |
| GET | `/crm/dashboard` | `staff:dashboard.view` | — | Tiles and "needs attention" lists the caller is allowed to see |

### 8.8 CRM: catalogue

| Method | Path | Access | Body / query | What it does |
|---|---|---|---|---|
| GET | `/crm/products` | `staff:catalog.view` | `q`, `category`, `brand`, `state` (`published` \| `draft` \| `archived`), `page`, `sort` | Product list |
| POST | `/crm/products` | `staff:catalog.edit` | name, brand, category, model, descriptions, HSN, GST rate, unit | Creates a draft product |
| GET | `/crm/products/{id}` | `staff:catalog.view` | — | Full product with variants. `costPricePaise` only with `cost_price.view`. |
| PATCH | `/crm/products/{id}` | `staff:catalog.edit` | `{ version, …fields }` | Edits product fields |
| PUT | `/crm/products/{id}/images` | `staff:catalog.edit` | `[{ uploadId, alt?, variantId? }]` in display order | Replaces the image list |
| PUT | `/crm/products/{id}/specs` | `staff:catalog.edit` | `[{ name, value }]` in display order | Replaces the spec rows |
| POST | `/crm/products/{id}/publish` | `staff:catalog.edit` | `{ version }` | Shows it on the website, or `422 PUBLISH_CHECK_FAILED` with `missing` |
| POST | `/crm/products/{id}/unpublish` | `staff:catalog.edit` | `{ version }` | Hides it from the website |
| POST | `/crm/products/{id}/archive` | `staff:catalog.edit` | `{ version }` | Hides it everywhere (also unpublishes) |
| POST | `/crm/products/{id}/restore` | `staff:catalog.edit` | `{ version }` | Undoes archive (stays unpublished) |
| POST | `/crm/products/{id}/variants` | `staff:catalog.edit` (+ `prices.edit` if prices are sent) | `{ sku, label, options, lowStockLevel, mrpPaise?, customerPricePaise?, retailerPricePaise? }` | Adds a variant (prices can be set later) |
| PATCH | `/crm/variants/{id}` | `staff:catalog.edit` | `{ version, sku?, label?, options?, lowStockLevel?, isActive?, sortOrder? }` | Edits a variant (not prices) |
| PATCH | `/crm/variants/{id}/prices` | `staff:prices.edit` | `{ version, mrpPaise, customerPricePaise, retailerPricePaise }` | Sets prices (retailer ≤ customer ≤ MRP) |
| GET | `/crm/categories` | `staff:catalog.view` | — | Category tree |
| POST | `/crm/categories` | `staff:catalog.edit` | `{ name, slug?, parentId?, description?, imageUploadId?, sortOrder? }` | Adds a category |
| PATCH | `/crm/categories/{id}` | `staff:catalog.edit` | fields | Edits; an old slug is kept as a redirect |
| DELETE | `/crm/categories/{id}` | `staff:catalog.edit` | — | Only if it has no products and no subcategories |
| GET | `/crm/brands` | `staff:catalog.view` | — | Brand list |
| POST | `/crm/brands` | `staff:catalog.edit` | `{ name, slug?, logoUploadId? }` | Adds a brand |
| PATCH | `/crm/brands/{id}` | `staff:catalog.edit` | fields, `isActive` | Edits or deactivates a brand |
| POST | `/crm/uploads` | staff with the upload permission for `purpose` (7.10) | multipart `{ file, purpose }` | Uploads a file and returns `{ uploadId, url? }` (`url` only for public files) |
| GET | `/crm/files/{uploadId}` | staff with the view permission for the file's purpose (7.10) | — | The file, sent by Nginx through `X-Accel-Redirect` |

### 8.9 CRM: inventory, vendors and purchases

| Method | Path | Access | Body / query | What it does |
|---|---|---|---|---|
| GET | `/crm/inventory` | `staff:catalog.view` | `q`, `category`, `brand`, `stock` (`all` \| `low` \| `out`), `page`, `sort` | Stock per variant |
| GET | `/crm/inventory/{variantId}/movements` | `staff:catalog.view` | `page`, `from`, `to`, `type` | Stock history |
| POST | `/crm/inventory/adjustments` 🔁 | `staff:stock.adjust` | `{ variantId, quantityChange, reason, note? }` | Manual adjustment |
| GET | `/crm/vendors` | `staff:purchases.view` | `q`, `active`, `page` | Vendor list |
| POST | `/crm/vendors` | `staff:purchases.manage` | vendor fields | Adds a vendor |
| GET | `/crm/vendors/{id}` | `staff:purchases.view` | — | Vendor with recent purchases |
| PATCH | `/crm/vendors/{id}` | `staff:purchases.manage` | fields, `isActive` | Edits or deactivates a vendor |
| GET | `/crm/purchases` | `staff:purchases.view` | `status`, `vendor`, `from`, `to`, `q`, `page`, `sort` | Purchase list |
| POST | `/crm/purchases` | `staff:purchases.manage` | `{ vendorId, vendorInvoiceNumber, vendorInvoiceDate, items: [{ variantId, quantity, costPricePaise }], invoiceUploadId?, notes? }` | Creates a draft |
| GET | `/crm/purchases/{id}` | `staff:purchases.view` | — | Purchase detail |
| PATCH | `/crm/purchases/{id}` | `staff:purchases.manage` | `{ version, …same fields }` | Edits a draft |
| POST | `/crm/purchases/{id}/receive` 🔁 | `staff:purchases.manage` | `{ version }` | Adds the stock and locks the purchase |
| POST | `/crm/purchases/{id}/cancel` | `staff:purchases.manage` | `{ version }` | Cancels a draft |

### 8.10 CRM: orders

| Method | Path | Access | Body / query | What it does |
|---|---|---|---|---|
| GET | `/crm/orders` | `staff:orders.view` | `status`, `from`, `to`, `buyerType`, `paymentStatus`, `paymentMethod`, `q` (order number / name / mobile), `page`, `sort` | Order list |
| GET | `/crm/orders/{id}` | `staff:orders.view` | — | Full order, timeline (all events), payments, refunds, invoice |
| POST | `/crm/orders/{id}/status` | `staff:orders.update_status` | `{ from, to, note?, delivery?, receiverName?, proofUploadId? }` | Next step (7.6) |
| PATCH | `/crm/orders/{id}/delivery` | `staff:orders.update_status` | delivery fields | Corrects delivery details after dispatch |
| POST | `/crm/orders/{id}/notes` | `staff:orders.update_status` | `{ note, visibleToBuyer }` | Adds a note to the timeline |
| POST | `/crm/orders/{id}/cancel` | `staff:orders.cancel` | `{ from, reason }` | Cancels the order (7.7) |
| POST | `/crm/orders/{id}/payments` 🔁 | `staff:payments.record` | `{ amountPaise, method, reference?, receivedOn }` | Records a payment received |
| POST | `/crm/orders/{id}/refunds` 🔁 | `staff:payments.record` | `{ amountPaise, gatewayRefundId?, note? }` | Records a refund |
| POST | `/crm/orders/{id}/returns` 🔁 | `staff:orders.update_status` | `{ items: [{ orderItemId, quantity }], note? }` | Records a return (stock back in) |
| GET | `/crm/orders/{id}/invoice` | `staff:orders.view` | — | The invoice PDF, sent through `X-Accel-Redirect` |
| GET | `/crm/orders/{id}/packing-slip` | `staff:orders.view` | — | Packing slip PDF (rendered on request, no prices) |

### 8.11 CRM: customers and retailers

| Method | Path | Access | Body / query | What it does |
|---|---|---|---|---|
| GET | `/crm/customers` | `staff:customers.view` | `type` (`CUSTOMER` \| `RETAILER`), `q`, `page`, `sort` | Customer list |
| GET | `/crm/customers/{id}` | `staff:customers.view` | — | Profile, addresses, order summary |
| GET | `/crm/retailers` | `staff:customers.view` | `status` (default: Pending first), `q`, `page` | Retailer queue / list |
| GET | `/crm/retailers/{id}` | `staff:customers.view` | — | Details, automatic checks, active documents, review history |
| POST | `/crm/retailers/{id}/approve` | `staff:retailers.approve` | `{ from: "PENDING" }` | Approves |
| POST | `/crm/retailers/{id}/reject` | `staff:retailers.approve` | `{ from: "PENDING", reason }` | Rejects |
| POST | `/crm/retailers/{id}/suspend` | `staff:retailers.approve` | `{ from: "APPROVED", reason }` | Suspends |
| POST | `/crm/retailers/{id}/reactivate` | `staff:retailers.approve` | `{ from: "SUSPENDED" }` | Re-activates |

Retailer documents open through `GET /crm/files/{uploadId}`.

### 8.12 CRM: staff, roles, settings, activity

| Method | Path | Access | Body / query | What it does |
|---|---|---|---|---|
| GET | `/crm/staff` | `staff:staff.manage` | `q`, `status`, `role`, `page` | Staff list |
| POST | `/crm/staff` | `staff:staff.manage` | `{ name, email, mobile?, roleId }` | Adds staff; the temporary password is returned **once** |
| GET | `/crm/staff/{id}` | `staff:staff.manage` | — | Staff detail and recent activity |
| PATCH | `/crm/staff/{id}` | `staff:staff.manage` | `{ name?, mobile?, roleId? }` | Edits (rules in 6.2) |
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
| PUT | `/crm/settings/{key}` | `staff:settings.manage` | the key's JSON value | Validates and saves one settings key |
| GET | `/crm/activity` | `staff:activity.view` | `entityType`, `entityId`, `staffId`, `action`, `from`, `to`, `page` | Activity log |

### 8.13 Webhooks

| Method | Path | Access | What it does |
|---|---|---|---|
| POST | `/webhooks/razorpay` | signature | `payment.captured`, `order.paid`, `payment.failed`, `refund.processed` (7.5) |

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

There is no worker process and no queue server. One cron line runs every minute on the server:

```
* * * * *  www-data  /usr/bin/php /var/www/sv/current/backend/bin/cron.php >> /var/www/sv/shared/storage/logs/cron.log 2>&1
```

`bin/cron.php` takes a MySQL lock (`GET_LOCK('sv_cron', 0)`). If the previous run still holds it, the new run exits straight away. It then runs each job that is due, going by the job's schedule and its row in `job_runs`.

| Job | Schedule | What it does |
|---|---|---|
| `orders.expire-unpaid` | every minute | For `AWAITING_PAYMENT` orders past `payment_due_by` + 2 min grace: ask Razorpay for the order's payments. If one is captured, `markPaid()`; otherwise cancel (`SYSTEM`), put stock back, and notify the buyer. |
| `notifications.dispatch` | every minute (most messages are already sent straight after the request; 7.12) | Sends `QUEUED` notifications that are due, with retries and back-off (7.12) |
| `invoice.render` | every minute | Renders and stores the PDF for invoices that don't have one yet |
| `cache.revalidate` | every minute | Re-sends Next.js cache tags left in `cache_revalidations` (7.14) |
| `cleanup.temp-uploads` | hourly | Deletes `TEMP` uploads past `expires_at` (file + row) |
| `cleanup.daily` | 03:00 IST | Old sessions, OTP challenges, idempotency keys, rate-limit buckets, sent notifications > 90 days, webhook events > 2 years |
| `payments.reconcile` | 02:30 IST | Compares yesterday's captured Razorpay payments with `payments` rows and emails staff about any mismatch |

Every job:
- is safe to run twice (idempotent);
- logs its start, end and counts, and records them in `job_runs`;
- stops after 50 seconds and leaves the rest for the next minute;
- emails the staff alert address after 3 failed runs in a row.

---

## 11. Integrations

| Service | Setup |
|---|---|
| **Razorpay** | Test keys on local and staging, live keys on production. Turn on automatic capture. Webhook URL `https://siddhivinayak.cloud/api/v1/webhooks/razorpay` with events `payment.captured`, `payment.failed`, `order.paid`, `refund.processed` and its own secret. The policy pages (frontend.md §5.1) must be live before activation. |
| **SMS (MSG91 or similar)** | DLT entity + sender ID + templates for every SMS template in 7.12. OTP route set to transactional. |
| **Email** | Sender `no-reply@siddhivinayak.cloud`, sent by PHPMailer over SMTP (TLS). SPF, DKIM and DMARC records on the domain (Hostinger DNS). Replies go to `info@siddhivinayak.cloud`. |
| **Files** | No storage service. Files sit on the server's disk under `backend/storage/` (7.10). Product photos are served by Nginx at `/media/`; private files only through permission-checked API requests. The folder is backed up every night (database.md §12). |

---

## 12. Security checklist

- [ ] **Permissions:** checked on the server for every request (wrapper + service). Each CRM endpoint's permission matches section 8, and an automated test confirms it (section 15).
- [ ] **Prices:** the retailer price is only ever produced by `ViewerProduct::from()` / `PricingService`, and an E2E test confirms that customer responses and pages never contain it.
- [ ] **Passwords and tokens:**
  - [ ] passwords are argon2id;
  - [ ] session and verification tokens are random, and only their hashes are stored;
  - [ ] OTPs are HMAC'd, expire, and allow limited attempts.
- [ ] **Cookies and CSRF:**
  - [ ] cookies are `__Host-`, `HttpOnly`, `Secure` and `SameSite=Lax`;
  - [ ] non-GET requests need a same-origin `Origin` header;
  - [ ] there is no CORS.
- [ ] **Abuse:** rate limits and account lockout are in place (4.9).
- [ ] **Validation and SQL:**
  - [ ] all input goes through the PHP validators (4.12);
  - [ ] SQL runs only through PDO prepared statements with bound parameters (`ATTR_EMULATE_PREPARES = false`);
  - [ ] no SQL is built from request strings; sort and column names come from allow-lists.
- [ ] **Uploads:**
  - [ ] type is checked by content and size is capped;
  - [ ] images are re-encoded and SVG is never accepted;
  - [ ] private files are opened only through permission-checked requests (`X-Accel-Redirect`);
  - [ ] nothing under `storage/` is ever run as PHP.
- [ ] **Payments:**
  - [ ] the signature is verified both in the browser callback and in the webhook;
  - [ ] the amount is re-checked against Razorpay;
  - [ ] webhook events are processed once.
- [ ] **Money logic:**
  - [ ] totals are always recomputed on the server;
  - [ ] `expectedTotalPaise` protects buyers from surprise totals;
  - [ ] stock is decremented with conditional updates.
- [ ] **Append-only records:** `audit_logs` and `stock_movements` can't be changed or deleted: triggers refuse it, and the app's database user has no rights to do it (database.md §7).
- [ ] **PHP settings:**
  - [ ] `display_errors = Off`, `expose_php = Off`;
  - [ ] `allow_url_fopen = Off` (cURL is used instead);
  - [ ] `open_basedir` limited to the app folders;
  - [ ] OPcache on;
  - [ ] PHP's own `session.*` is unused (sessions are ours, 5.1).
- [ ] **Security headers** (set in Nginx, for both the API and the Next.js pages):
  - [ ] `Strict-Transport-Security`;
  - [ ] `Content-Security-Policy` (self, plus `checkout.razorpay.com` and `api.razorpay.com` for script and frame; product photos are same-origin under `/media/`);
  - [ ] `X-Content-Type-Options: nosniff`;
  - [ ] `Referrer-Policy: strict-origin-when-cross-origin`;
  - [ ] `frame-ancestors 'none'`;
  - [ ] a minimal `Permissions-Policy`.
- [ ] **Logs** never contain passwords, OTPs, tokens, full PAN or full GSTIN of individuals, or card/UPI details. PAN is masked (`ABCDE****F`).
- [ ] **Secrets:**
  - [ ] they live only in the server's `.env` files (mode `600`, outside the web root), never in the repo;
  - [ ] each environment has its own;
  - [ ] live Razorpay keys exist only on production.
- [ ] **Dependencies:** `composer audit` and `npm audit` run in CI, and Dependabot keeps them updated.
- [ ] **Before launch:** an external review of authentication, payments and file access.

---

## 13. Logs and monitoring

- **JSON-lines logs** in `storage/logs/app-YYYY-MM-DD.log`, written by our `Logger`. `logrotate` compresses them, and they are kept for 30 days.
  - Each request logs `{ requestId, method, route, status, ms, actor: "user:<id>" | "staff:<id>" | "visitor" }`.
  - Each error logs its code and stack trace.
- **PHP's own errors** go to `storage/logs/php-error.log`. `display_errors` is off, so nothing technical ever reaches a browser.
- **Sentry** (optional) gets unexpected errors (`INTERNAL`, job failures) with the request ID.
- **Uptime:** a check on `/api/v1/health` and on the home page every minute, with alerts to the owner's email and phone.
- **Staff alerts:** the staff alert email (`settings.notifications.staffAlertEmails`) receives job failures, payments needing a refund, and reconcile mismatches.

---

## 14. Configuration

Secrets and server-specific values live in `.env` files that are never in git. `backend/.env.example` and `frontend/.env.example` list every name with a harmless example value.

**Backend** (`backend/.env`, read once at start-up by our `Env` loader). The API refuses to start if a value is missing or malformed.

| Variable | Example / note |
|---|---|
| `APP_ENV` | `production`, `staging` or `local` |
| `APP_ORIGIN` | `https://siddhivinayak.cloud` (origin check, links in emails) |
| `DB_HOST`, `DB_PORT`, `DB_NAME` | `127.0.0.1`, `3306`, `sv_store` |
| `DB_USER`, `DB_PASS` | The app user `sv_app` (database.md §7.1) |
| `MIGRATE_DB_USER`, `MIGRATE_DB_PASS` | `sv_owner`, used only by `bin/migrate.php` |
| `COOKIE_SECURE` | `true`. Set to `false` only for local `http://localhost` (5.1). |
| `OTP_SECRET` | 32+ random bytes (OTP HMAC) |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Test or live keys per environment |
| `SMS_PROVIDER_KEY`, `SMS_SENDER_ID`, `SMS_TEMPLATE_IDS` (JSON) | DLT sender and template IDs |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` | Transactional email |
| `STORAGE_PATH` | Absolute path of the `storage/` folder, e.g. `/var/www/sv/shared/storage` |
| `MEDIA_BASE_URL` | `/media` |
| `NEXT_REVALIDATE_URL`, `REVALIDATE_SECRET` | `http://127.0.0.1:3000/internal/revalidate`. The secret is 32+ random bytes, the same value as the frontend's. |
| `TRUSTED_PROXIES` | `127.0.0.1`. The client IP is read from `X-Forwarded-For` only when the request comes from one of these addresses. |
| `SENTRY_DSN` | Optional |
| `SEED_OWNER_EMAIL`, `SEED_OWNER_NAME` | First Owner (seed only) |
| `LOG_LEVEL` | `info` in production |

**Frontend** (`frontend/.env.local` in development, `frontend/.env.production` on the server):
- `BACKEND_INTERNAL_URL`: `http://127.0.0.1:8080`;
- `APP_ORIGIN`;
- `REVALIDATE_SECRET`.

The Razorpay key ID reaches the browser in the place-order response (7.4), so the frontend needs no Razorpay variable.

On the server both files are owned by the app user with mode `600`, outside the web root, and each environment has its own values.

---

## 15. Testing

| Level | What | How |
|---|---|---|
| **Unit** | GST maths and rounding; GSTIN check digit; PAN↔GSTIN; incl/excl conversion; `ViewerProduct` DTO (one price, never the cost price); order and retailer status transitions; settings rules | PHPUnit, no database, plus every case in `contract/` |
| **Integration** | Every service against a **real MySQL 8.4** test database:<br>• place order, including two buyers racing for the last unit<br>• cancel and expire<br>• `markPaid` in every state<br>• receive purchase, adjust stock<br>• dispatch, with invoice numbers gapless under parallel dispatches<br>• retailer approve/suspend (sessions revoked)<br>• idempotency replay<br>• the append-only triggers | PHPUnit. `bin/test-db.php` drops and re-creates `sv_test`, then runs every migration and the seed. Races use two PHP processes started with `proc_open`, each with its own connection. |
| **Permission matrix** | A table-driven test built from section 8: every CRM endpoint called by each default role. It must return 2xx for roles that have the permission and `403` for the rest. Store endpoints are called with no session, the wrong user and an application session. | PHPUnit calling the router in-process |
| **Webhooks** | Valid signature, bad signature, duplicate event ID, out-of-order events | Fixture payloads |
| **Contract** | The `contract/*.json` cases pass in both PHPUnit and Vitest. The API's JSON for the main screens matches the TypeScript types in `frontend/src/shared/types`. | PHPUnit + Vitest; the shapes are checked in the E2E suite |
| **E2E** | The 10 flows in info.md §12 (frontend.md §17) | Playwright against Next.js + PHP + a seeded MySQL, Razorpay test mode |

**CI** runs on GitHub Actions with an Ubuntu runner. PHP 8.4 and MySQL 8.4 are installed directly on the runner, with no service containers and no Docker.
- **On every push:**
  - backend: `php -l`, PHPStan, PHP-CS-Fixer (check mode), PHPUnit, the permission matrix and `composer audit`;
  - frontend: lint, type-check, Vitest and `next build`.
- **On main and before each release:** E2E.

---

## 16. Deployment (no Docker)

**Server:** one Hostinger VPS (KVM), Ubuntu 24.04 LTS, in an Indian data centre if offered. The domain is already at Hostinger. Shared web hosting is not enough, because the Next.js server needs Node.js running all the time.

**Installed directly on the server**, each kept up to date with `apt`:

| Software | Role |
|---|---|
| Nginx | TLS, HTTP→HTTPS, gzip, security headers. Routes `/api/` to PHP, `/media/` to disk and the rest to Next.js. |
| Certbot | Free Let's Encrypt certificates, renewed automatically |
| PHP 8.4-FPM | Runs `backend/public/index.php`. Use Ondřej Surý's PHP package archive if Ubuntu's own PHP is older. |
| MySQL 8.4 LTS | From MySQL's own APT repository. Listens on `127.0.0.1` only. |
| Node.js 24 LTS | Runs the Next.js server as a **systemd** service `sv-web` (`Restart=always`, user `www-data`, `127.0.0.1:3000`) |
| cron | `bin/cron.php` every minute, and the nightly backup |
| ufw, fail2ban | Only ports 22 (SSH, key login only), 80 and 443 are open |

**Nginx** has two server blocks:
- **Public, for `siddhivinayak.cloud`:**
  - `location /api/` → PHP-FPM, with `SCRIPT_FILENAME` fixed to `backend/public/index.php`;
  - `location /media/` → `alias …/storage/public/`, with no PHP;
  - `location /_protected/` → `internal`, `alias …/storage/private/` (for `X-Accel-Redirect`, 7.10);
  - `location /internal/` → `return 404` (the revalidate endpoint is for the server only);
  - everything else → `proxy_pass http://127.0.0.1:3000`, with `X-Forwarded-For` set to `$remote_addr`, so it can't be faked.
- **Internal, on `127.0.0.1:8080`:** serves only `/api/` to PHP-FPM, for Next.js server rendering.

**Folders:**
- `/var/www/sv/releases/<date-time>/` holds `frontend/` and `backend/` for each release.
- `/var/www/sv/current` is a symlink to the live release.
- `/var/www/sv/shared/` holds `backend/.env`, `frontend/.env.production` and `storage/`. Each release links to them.

**Environments:**
- **production:** `siddhivinayak.cloud`;
- **staging:** `staging.siddhivinayak.cloud`, on the same VPS with its own folders, database (`sv_staging`), ports (3001 and 8081), Razorpay test mode and seeded demo data. If the VPS is small, use a second VPS;
- **local:** §16.1.

**Release steps** (a shell script, `deploy.sh`, run over SSH from CI or by hand):
1. Copy the tagged code into a new `releases/<date-time>/` folder and link the shared files.
2. `composer install --no-dev --classmap-authoritative` in `backend/`.
3. `npm ci` and `npm run build` in `frontend/` (Next.js `output: "standalone"`).
4. `php bin/migrate.php` (as `sv_owner`), then `php bin/seed.php` (adds new permissions).
5. Point `current` at the new release. Run `systemctl reload php8.4-fpm` (this clears OPcache) and `systemctl restart sv-web`.
6. **Health check:** `/api/v1/health` and the home page must answer `200`. If not, point `current` back at the previous release and restart. Migrations are written so that the previous release still works (database.md §13).
7. Keep the last 5 releases and delete older ones.

**Backups:** the nightly `mysqldump` and `storage/` copy from cron (database.md §12), plus a monthly restore test.

### 16.1 Local development (Windows, no Docker)

**Install these directly:**
- **Node.js 24 LTS** with npm;
- **PHP 8.4** for Windows (the zip from windows.php.net), with the extensions in §2 switched on in `php.ini`;
- **Composer**;
- **MySQL 8.4 Community Server** (MySQL Installer or the ZIP), listening on `127.0.0.1:3306`.

XAMPP is on the development computer today, but don't use it for this project. It has PHP 8.2, whose security support ends on 31 Dec 2026, and MariaDB 10.4 instead of MySQL.

**Steps:**
1. Create the database (database.md §5) and the `sv_app` and `sv_owner` users.
2. `cd backend`, then `composer install`. Copy `.env.example` to `.env` and fill it in (`APP_ENV=local`, `COOKIE_SECURE=false`).
3. Run `php bin/migrate.php`, `php bin/seed.php` and `php bin/seed-demo.php`.
4. **Start the API** with PHP's built-in server: `php -S 127.0.0.1:8080 -t public public/index.php`. In local mode `index.php` also serves `/media/` from `storage/public/`.
5. **Start the frontend** in a second terminal: `cd frontend`, `npm install`, `npm run dev`.
   - In development, `next.config.ts` forwards `/api/*` and `/media/*` to `http://127.0.0.1:8080` with Next.js `rewrites`.
   - So the browser sees one origin, `http://localhost:3000`, just like production.
6. **Cron jobs:** run `php bin/cron.php` by hand when needed, or schedule it with Windows Task Scheduler.

---

## 17. Backend build order

Each step follows the team loop: build → `php -l`, PHPStan and PHP-CS-Fixer → check in the browser with the matching screen → fix → architecture and security review → next.

1. **Foundation:**
   - Composer and autoload, `Env`, `Db`, `bin/migrate.php` with `0001_init.sql`, and the seed;
   - router and pipeline, errors, request ID, origin check, rate limits, idempotency, logging, `/health`;
   - the local setup (§16.1), with the frontend's `rewrites` pointing at it.
2. **Catalogue (read):** categories, brands, listing with facets, product detail with viewer prices, search, and cart preview.
   - Switch the frontend from its sample data to these endpoints, one page at a time.
   - Delete `frontend/src/app/api/v1/` and the sample services once nothing uses them.
3. **Auth:** OTP, sign-up (customer; retailer with uploads), login, sessions, password reset/change, retailer application endpoints. Staff login.
4. **Cart and checkout:** cart, merge, quote, place order (stock, PRICE_CHANGED), Razorpay create/verify/webhook/retry, expiry job.
5. **Orders:** status steps, dispatch with invoices (numbering + PDF), cancel, payments received, refunds, returns, buyer order pages.
6. **CRM catalogue:** product, variant, price, image and spec editing; publish checks; cache revalidation.
7. **Stock:** inventory list, movements, adjustments, vendors, purchases (draft → receive).
8. **People:** customers, retailer review queue and actions, staff, roles, permissions, settings, activity log, dashboard.
9. **Notifications:** outbox cron job, SMS and email templates, staff alerts.
10. **Hardening:** permission-matrix test, webhook tests, Nginx security headers, backups and a restore test, a load test of place order, an external security review.
