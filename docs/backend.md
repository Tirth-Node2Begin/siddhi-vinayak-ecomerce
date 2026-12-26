# Backend: Siddhi Vinayak Power Solutions Store + CRM

The API, business logic, background jobs and integrations. This document follows from:
- [info.md](info.md): business rules, roles and flows;
- [frontend.md](frontend.md): screens, routes and what each one calls;
- [database.md](database.md): tables, constraints and transactions.

Last updated: 25 Dec 2026.

---

## 1. Overview

```
 Browser (store / CRM)                Razorpay            SMS / Email
        │  HTTPS, same origin             │ webhooks          ▲
        ▼                                 ▼                   │
 ┌──────────────────────── Next.js app (Node.js runtime) ─────┼─────────┐
 │  Server components ──┐                                      │         │
 │  /api/v1 route handlers ──► route() wrapper ──► services ──► Prisma ──┼──► PostgreSQL
 │     (auth, permission, validation, idempotency, errors)     │         │       ▲
 └─────────────────────────────────────────────────────────────┼─────────┘       │
                                                                │                 │
 ┌──────────────────────── Worker process (pg-boss) ───────────┴─────────┐       │
 │  expire unpaid orders · send notifications · render invoices · cleanup ├───────┘
 └────────────────────────────────────────────────────────────────────────┘
        Files: S3-compatible storage — private bucket (documents, invoices) + public bucket/CDN (product photos)
```

- **One codebase.** The API lives in the same Next.js app as the store and CRM, under `/api/v1` (Route Handlers). A separate **worker** process runs background jobs; it uses the same services and database.
- **Services are the only door to data.** Route handlers and server components both call services. Permission checks, validation and business rules live in the services, so no entry point can skip them.
- **Runtime:** Node.js, not Edge. Prisma, argon2, sharp and PDF rendering need it.

---

## 2. Stack and libraries

| Need | Choice |
|---|---|
| Runtime | Node.js 22 LTS or newer |
| HTTP layer | Next.js Route Handlers (`src/app/api/v1/**/route.ts`) |
| Database | PostgreSQL 16+ through **Prisma 7** with the `@prisma/adapter-pg` driver adapter: `new PrismaClient({ adapter: new PrismaPg({ connectionString }) })`, one shared client per process |
| Validation | **Zod**, with schemas shared with the frontend (`src/shared/schemas`) |
| Passwords | **argon2id** via `@node-rs/argon2` (memory 19 MiB, 2 iterations, parallelism 1, as OWASP recommends) |
| Jobs / scheduling | **pg-boss** (queue stored in Postgres; no Redis needed) |
| Rate limiting | **rate-limiter-flexible**, stored in Postgres |
| Payments | **Razorpay** Orders API + Checkout + webhooks |
| SMS | **MSG91** (or another Indian provider) with DLT-registered templates |
| Email | Transactional email API (e.g. Resend) or SMTP from the domain's mail host |
| File storage | S3-compatible: **Cloudflare R2** or **AWS S3 (ap-south-1, Mumbai)**, via `@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner` |
| Image processing | **sharp** (re-encode, strip EXIF/GPS, resize) |
| File type detection | **file-type** (reads the file's first bytes) |
| PDF (invoice, packing slip) | **@react-pdf/renderer** (no headless browser on the server) |
| Logging | **pino** (JSON logs) |
| Error tracking | Sentry (optional, recommended) |
| Tests | Vitest (unit + integration against a real Postgres), Playwright (E2E, see frontend.md §17) |

---

## 3. Folder structure

```
src/
  app/api/v1/                     # route handlers — thin: parse → service → respond
    auth/…  retailer-application/…  store/…  account/…  crm/…  webhooks/razorpay/  health/
  server/
    db.ts                         # Prisma client (adapter-pg), transaction helper
    http/
      route.ts                    # route() wrapper (section 4.11)
      errors.ts                   # AppError + error codes → HTTP status
      origin.ts  rate-limit.ts  idempotency.ts  request-id.ts
    auth/
      sessions.ts                 # create / read / rotate / revoke sessions (store + staff)
      passwords.ts  otp.ts  viewer.ts  cookies.ts
    rbac/
      can.ts                      # can(actor, key), assertCan(actor, key)
    services/
      catalog.service.ts  search.service.ts  pricing.service.ts  tax.service.ts
      cart.service.ts  checkout.service.ts  order.service.ts  payment.service.ts
      invoice.service.ts  stock.service.ts  purchase.service.ts  vendor.service.ts
      retailer.service.ts  customer.service.ts  account.service.ts
      staff.service.ts  role.service.ts  settings.service.ts
      upload.service.ts  notification.service.ts  audit.service.ts  dashboard.service.ts
    dto/                          # map DB rows → API shapes (toViewerProduct, toCrmOrder…)
    integrations/
      razorpay.ts  sms.ts  email.ts  storage.ts
      pdf/invoice.tsx  pdf/packing-slip.tsx
    jobs/                         # job handlers used by the worker
  worker/index.ts                 # starts pg-boss, registers jobs and schedules
  shared/                         # used by frontend AND backend
    schemas/  permissions.ts  constants.ts  money.ts  gst.ts
  generated/prisma/               # Prisma client output (git-ignored)
prisma/
  schema.prisma  migrations/  seed.ts  seed-demo.ts
prisma.config.ts
```

Every file under `src/server/**` starts with `import "server-only"`.

---

## 4. API conventions

### 4.1 Base URL: where the API starts

| Environment | API base URL |
|---|---|
| Production | `https://siddhivinayak.cloud/api/v1` |
| Staging | `https://staging.siddhivinayak.cloud/api/v1` |
| Local | `http://localhost:3000/api/v1` |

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
| `VALIDATION_FAILED` | 422 | Body or query fails the Zod schema or a business rule about a field |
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

### 4.11 The `route()` wrapper

Every handler is wrapped. The wrapper does, in order:
1. Request ID.
2. Origin check.
3. Rate limit.
4. Load the session and check the access level.
5. Check the permission.
6. Parse and validate params, query and body with Zod.
7. Idempotency.
8. Call the handler.
9. Map `AppError`s to the error shape.
10. Log the outcome.

```ts
// src/app/api/v1/crm/orders/[id]/status/route.ts
export const POST = route(
  {
    access: { staff: "orders.update_status" },
    params: z.object({ id: z.string().uuid() }),
    body: orderStatusChangeSchema,            // from src/shared/schemas/orders.ts
  },
  async ({ actor, params, body, ctx }) => orderService.changeStatus(actor, params.id, body, ctx),
);
```

Services check permissions again with `assertCan(actor, "orders.update_status")`. That way a server component, a job or a future endpoint calling the service can't skip the check.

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

```ts
// server/auth/viewer.ts
type Viewer =
  | { kind: "VISITOR"; buyerType: "CUSTOMER" }
  | { kind: "USER"; userId: string; buyerType: "CUSTOMER" | "RETAILER"; name: string };

// buyerType is "RETAILER" only when ALL are true:
//   user.type = RETAILER, user.status = ACTIVE, retailer_profiles.status = APPROVED, session.scope = FULL.
// It is re-read from the database on every request (never trusted from a cookie or the client).
```

---

## 6. Authorization (RBAC)

### 6.1 Permission keys

Defined once in `src/shared/permissions.ts`, seeded into `permissions` ([database.md §10](database.md)), and used in section 8.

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
- **Every check happens on the server:** in the `route()` wrapper and again in the service (`assertCan`).
- **Permission caching:** a staff member's permissions are loaded with the session on each request (one indexed query). Role edits take effect on the next request, and a role change on a staff member revokes their sessions.
- **Owner safety:** the Owner role (`isSystem`) can't be edited or deleted. The last active Owner can't be deactivated, demoted or have their role changed.
- **Self-protection:** staff can't change their own role or deactivate themselves.
- **Buyer ownership:** buyer endpoints only ever touch the caller's own records. Order lookups use `orderNumber` **and** `userId`; a mismatch gives `404`, not `403`.

---

## 7. Business logic

### 7.1 Pricing (`pricing.service.ts`)
- Stored prices **exclude GST** (database.md §1).
- **Price for a viewer:** `buyerType === "RETAILER" ? retailerPricePaise : customerPricePaise`. A variant with no price set yet is not purchasable and is never shown on the store.
- **Price including GST:** `ex + roundHalfUp(ex × gstRateBp / 10000)`.
- **Display:** `settings.pricing.customerDisplay` / `retailerDisplay` (`INCL_GST` or `PLUS_GST`) gives the `ViewerPrice` shape in frontend.md §6.4. `retailComparePaise` is filled only for approved retailers. `mrpPaise` is sent only if it is above the customer price, converted the same way as the display price.
- **Viewer DTO rule:** `toViewerProduct()` is the only function that turns a variant into an API/page shape for the store. It outputs exactly one price and never `costPricePaise` or the other buyer type's price. Unit tests check this with snapshots.
- **CRM "enter incl. GST" helper:**
  1. Compute `ex₀ = round(incl × 10000 / (10000 + rate))`.
  2. Pick whichever of `ex₀ − 1`, `ex₀`, `ex₀ + 1` gives back exactly the typed incl. figure.
  3. If none does, use `ex₀` and warn ("Customer will pay ₹999.01").

### 7.2 GST (`tax.service.ts`)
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
- `roundHalfUp(n) = Math.floor(n + 0.5)` for non-negative values. Every product of paise × basis points stays far below 2^53, so plain JS numbers are exact.
- All of this lives in `src/shared/gst.ts` with table-driven unit tests: 0/5/18/40%, odd paise, intra/inter, round-off.

### 7.3 Cart (`cart.service.ts`)
- **The cart stores only variant and quantity.** Prices are computed on every read for the current viewer.
- **Each line returns a notice:**
  - `PRICE_CHANGED` (the price differs from `seenUnitPricePaise`, which is then updated);
  - `OUT_OF_STOCK`;
  - `ONLY_N_LEFT`;
  - `UNAVAILABLE` (unpublished, archived or no price).
- **Quantity:** 1 to 9,999, and never above current stock (it is capped, and the line gets a notice).
- **Merge** (`POST /store/cart/merge`): add the guest quantities to the server cart, cap them, skip unavailable variants, and report what was skipped.
- **Preview** (`POST /store/cart/preview`): prices a guest cart for the current viewer **without saving anything**.

### 7.4 Checkout and placing an order (`checkout.service.ts`)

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
1. Decrease stock per line with the conditional `UPDATE … WHERE "stockOnHand" >= qty RETURNING`, in variant-ID order. If any line fails, abort with `OUT_OF_STOCK` and the available quantities.
2. Re-read the variants and products (published, not archived, active, priced) and compute lines and totals (sections 7.1–7.2).
3. If `total ≠ expectedTotalPaise`, abort with `PRICE_CHANGED` and a fresh quote.
4. Insert:
   - the order (`SV-` + `nextval('order_number_seq')`, zero-padded to 6) with copies of the address, GSTIN and tax type;
   - the items;
   - stock movements (`ORDER_PLACED`, with `stockAfter`);
   - order event(s).
5. Set the status by payment method:
   - **ONLINE:** `AWAITING_PAYMENT`, `paymentDueBy = now + settings.payments.paymentWindowMinutes` (30).
   - **COD:** `PLACED`, `placedAt = now`, notifications `order.placed` (buyer) and the staff alert.
6. Empty the cart.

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

### 7.5 Payments: Razorpay (`payment.service.ts`)

**Create:**
1. Call `POST /v1/orders` with `{ amount: totalPaise, currency: "INR", receipt: orderNumber, notes: { orderId } }`.
2. Save a `payments` row (`CREATED`, `providerOrderId`).
3. Set the Checkout `timeout` to the seconds left until `paymentDueBy` minus 2 minutes, so the payment window closes before the order expires.
4. **Automatic capture** must be on in the Razorpay dashboard.

**Verify** (`POST /store/orders/{orderNumber}/payment/verify` 🔁, called by the browser after Checkout succeeds):
1. Check that the order belongs to the caller and that `razorpayOrderId` matches its payment row.
2. Check the signature: `HMAC_SHA256(razorpayOrderId + "|" + razorpayPaymentId, RAZORPAY_KEY_SECRET)` against `razorpaySignature`, with a constant-time compare.
3. Fetch the payment from Razorpay and confirm `status = captured` and `amount = totalPaise`.
4. Call `markPaid()`.

**Webhook** (`POST /webhooks/razorpay`):
1. Read the **raw** body and check `X-Razorpay-Signature` = `HMAC_SHA256(rawBody, RAZORPAY_WEBHOOK_SECRET)`.
2. Insert into `payment_webhook_events` keyed by the `x-razorpay-event-id` header. If the event is already there, answer `200` and do nothing.
3. Handle the event:

   | Event | Action |
   |---|---|
   | `payment.captured`, `order.paid` | `markPaid()` |
   | `payment.failed` | Mark the payment row `FAILED` with the reason; the order stays awaiting payment until expiry |
   | `refund.processed` | Add a staff-only order event ("Refund rfnd_… processed in Razorpay; record it") unless it is already recorded |
4. Answer `200` when done, or `500` on failure so Razorpay retries.

**`markPaid(providerOrderId, providerPaymentId)`**, in one transaction, with the order locked (`FOR UPDATE`):

| Order state found | What happens |
|---|---|
| `AWAITING_PAYMENT` | Payment `CAPTURED`; order `PLACED` with `placedAt`; `paymentStatus = PAID`; event; notifications `order.placed` + staff alert |
| Already `PAID` with this payment | Nothing (repeat call) |
| Already `PAID` with **another** payment (paid twice) | Record the new payment as `CAPTURED`; order event "Duplicate payment pay_…: refund it" (staff only); staff alert email |
| `CANCELLED` (paid after expiry) | Record the payment `CAPTURED`; `paymentStatus = REFUND_PENDING`; staff-only event and staff alert "Payment received for cancelled order: refund it". Stock is **not** taken again. |

**Refunds in v1:** made by staff in the Razorpay dashboard, then recorded in the CRM (section 7.7). Automatic refunds through the API are a phase 2 item.

### 7.6 Order status steps (`order.service.ts`)

`POST /crm/orders/{id}/status` with `{ "from": "PACKED", "to": "DISPATCHED", "note": "…", "delivery": { … } }`.

| From → To | Who | Required in the request | Side effects (same transaction) |
|---|---|---|---|
| `AWAITING_PAYMENT` → `PLACED` | system only (`markPaid`) | — | see 7.5 |
| `PLACED` → `CONFIRMED` | `orders.update_status` | — | `confirmedAt`; notify buyer `order.confirmed` |
| `CONFIRMED` → `PACKED` | `orders.update_status` | — | `packedAt` |
| `PACKED` → `DISPATCHED` | `orders.update_status` | `delivery.method`; `carrierName` + `trackingNumber` for COURIER/TRANSPORT; `vehicleNumber` for OWN_VEHICLE; `expectedDeliveryDate`; `ewayBillNumber` (12 digits) when the consignment is over ₹50,000 | `dispatchedAt`; **invoice number taken** (7.8); delivery details saved on the order and in the event; job `invoice.render`; notify buyer `order.dispatched` with tracking |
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

### 7.8 GST invoices (`invoice.service.ts`)

**When:** on `DISPATCHED`, in the same transaction:
1. Compute the financial year in IST (April–March, e.g. `2026-27`).
2. Lock `document_sequences["INVOICE:2026-27"]`, take `nextValue` and increment it.
3. Insert the `invoices` row, numbered `{prefix}/{yy-yy}/{seq:5}` (e.g. `SV/26-27/00001`, ≤ 16 characters).

The numbers are gapless because the sequence row is updated in the dispatch transaction.

**Rendering:**
- The `invoice.render` job builds the PDF with @react-pdf/renderer, stores it in the private bucket and sets `invoices.pdfUploadId`.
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

### 7.9 Stock and purchases (`stock.service.ts`, `purchase.service.ts`)
- **Stock changes** only through the functions in this service, which always write the movement row in the same transaction (database.md §8). Nobody updates `stockOnHand` directly anywhere else, and a lint rule bans the field name outside `stock.service.ts`.
- **Manual adjustment** (`POST /crm/inventory/adjustments` 🔁):
  - Body: `{ variantId, quantityChange, reason, note }`. `quantityChange` is not 0, and stock can't go below 0.
  - A reason is required, and `note` is required when the reason is `OTHER`.
  - Written to the audit log.
- **Purchases:**
  - **Draft:** fully editable, and totals are recomputed on save.
  - **Receive** (🔁): lock the draft; for each item, raise stock, set the variant's `costPricePaise`, and write a `PURCHASE_RECEIVED` movement; mark it `RECEIVED`; write the audit log. After that the purchase can't be edited.
  - **Cancel:** drafts only.
  - **Duplicates:** the same vendor invoice number twice for a vendor gives `409 CONFLICT`.

### 7.10 Uploads and files (`upload.service.ts`)

| Purpose | Allowed types (by content) | Max size | Bucket | Who can upload | Who can open |
|---|---|---|---|---|---|
| `RETAILER_DOCUMENT` | PDF, JPEG, PNG | 5 MB | private | `verification` (sign-up) or `application` (re-submit) | `customers.view` |
| `PRODUCT_IMAGE` | JPEG, PNG, WebP | 10 MB | public | `catalog.edit` | everyone |
| `PRODUCT_DATASHEET` | PDF | 10 MB | public | `catalog.edit` | everyone |
| `CATEGORY_IMAGE`, `BRAND_LOGO` | JPEG, PNG, WebP (**no SVG**: it can carry script) | 5 MB | public | `catalog.edit` | everyone |
| `PURCHASE_INVOICE` | PDF, JPEG, PNG | 10 MB | private | `purchases.manage` | `purchases.view` |
| `DELIVERY_PROOF` | JPEG, PNG | 10 MB | private | `orders.update_status` | `orders.view` |
| `INVOICE_PDF` | made by the server | — | private | worker | `orders.view`; the buyer of that order |
| `COMPANY_LOGO` | PNG, JPEG | 2 MB | public | `settings.manage` | everyone |

**Processing:**
1. Stream the upload with a size cap and detect the type from the first bytes (`file-type`). A file whose content doesn't match is refused (`415`).
2. **Images** are re-encoded with sharp, which removes EXIF and GPS data. Product images are resized to at most 2400 px and saved as WebP.
3. **PDFs** must start with `%PDF-`.
4. Compute the SHA-256.
5. Store under `{public|private}/{purpose}/{yyyy}/{mm}/{uuid}.{ext}`. The original file name is kept only as metadata.
6. Create an `uploads` row with `status = TEMP` and `expiresAt = now + 24 h`.
7. When a record links the file (product images, a retailer submission, a purchase), the row turns `ATTACHED` in that same transaction.

**Private files:** opened through `GET /crm/files/{uploadId}` (or the buyer's invoice endpoint).
1. Check the permission for the file's purpose (table above).
2. Answer `302` to a presigned GET URL that expires in **5 minutes** and has `Content-Disposition: attachment` for PDFs.

Private bucket URLs are never stored or sent anywhere else.

**Malware scan** (ClamAV) for uploaded documents is a phase 2 item.

### 7.11 Retailer sign-up and review (`retailer.service.ts`)

**Sign-up** (`POST /auth/signup/retailer`):
1. Validate the whole body with the shared schema (frontend.md §10). In particular:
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

**GSTIN check digit** (in `src/shared/gst.ts`):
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

### 7.12 Notifications (`notification.service.ts`)
- **The outbox:**
  - Business transactions insert `notifications` rows.
  - The worker sends them, retrying up to 5 times (1, 5, 15, 60 and 240 minutes), then marks them `FAILED` and emails the staff alert address.
  - OTP SMS is the only message sent directly.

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

### 7.13 Activity log (`audit.service.ts`)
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

### 7.14 Settings and page cache
- `settings.service` validates each key with its Zod schema (database.md §6) and writes the audit log.
- After commit it calls `revalidateTag("settings:public")`.
- Catalogue writes call `revalidateTag("product:<id>")`, `"categories"`, `"brands"` and so on **after** the transaction commits (frontend.md §4.2).

### 7.15 Listing, filters and search (`catalog.service.ts`, `search.service.ts`)
- **Base set:** published, not archived, in the category (including its subcategories) or brand, with at least one active, priced variant.
- **Price filter and price sort** use the **viewer's** price column: the lowest active variant price per product, for the viewer's buyer type.
- **Spec filters:** `opt.Wattage=70 W&opt.Wattage=100 W` means OR within one spec and AND across specs. Matching uses `options @> '{"Wattage":"70 W"}'` on variants.
- **Facets**, computed over the filtered set (ignoring each facet's own filter):
  - brand counts;
  - spec value counts (`jsonb_each_text(options)`);
  - the price range for this viewer.

  Values with a count of 0 are left out.
- **Search:** `searchText ILIKE '%q%'` or `word_similarity(q, searchText) > 0.3`, ranked by similarity, then published date. **Suggest** returns at most 5 products, 2 categories and 2 brands.

---

## 8. API endpoints

Base URL: section 4.1. 🔁 means the endpoint requires an `Idempotency-Key` header (section 4.5).

### 8.1 System

| Method | Path | Access | What it does |
|---|---|---|---|
| GET | `/health` | public | `{ status: "ok", db: "ok", version }`. Used by uptime checks and the deploy script. |
| GET | `/store/settings/public` | public | Company contact, WhatsApp number, price display modes, payment methods, delivery rules, buyer cancel reasons |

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
| GET | `/account/orders/{orderNumber}/invoice` | buyer | — | `302` to a 5-minute signed PDF link (from Dispatched onwards) |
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
| GET | `/crm/files/{uploadId}` | staff with the view permission for the file's purpose (7.10) | — | `302` to a 5-minute signed link |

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
| GET | `/crm/orders/{id}/invoice` | `staff:orders.view` | — | `302` to the signed invoice PDF |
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

## 10. Background jobs (worker)

`src/worker/index.ts` runs as its own process, with pg-boss in schema `pgboss`.

| Job | Schedule | What it does |
|---|---|---|
| `orders.expire-unpaid` | every minute | For `AWAITING_PAYMENT` orders past `paymentDueBy` + 2 min grace: ask Razorpay for the order's payments. If one is captured, `markPaid()`; otherwise cancel (`SYSTEM`), put stock back, and notify the buyer. |
| `notifications.dispatch` | every 15 s | Sends `QUEUED` notifications that are due, with retries and back-off (7.12) |
| `invoice.render` | on demand (queued at dispatch) | Renders and stores the invoice PDF |
| `cleanup.temp-uploads` | hourly | Deletes `TEMP` uploads past `expiresAt` (file + row) |
| `cleanup.daily` | 03:00 IST | Old sessions, OTP challenges, idempotency keys, sent notifications > 90 days, webhook events > 2 years |
| `payments.reconcile` | 02:30 IST | Compares yesterday's captured Razorpay payments with `payments` rows and emails staff about any mismatch |

Every job:
- is safe to run twice (idempotent);
- logs its start, end and counts;
- emails the staff alert address after 3 failed runs in a row.

---

## 11. Integrations

| Service | Setup |
|---|---|
| **Razorpay** | Test keys on local and staging, live keys on production. Turn on automatic capture. Webhook URL `https://siddhivinayak.cloud/api/v1/webhooks/razorpay` with events `payment.captured`, `payment.failed`, `order.paid`, `refund.processed` and its own secret. The policy pages (frontend.md §5.1) must be live before activation. |
| **SMS (MSG91 or similar)** | DLT entity + sender ID + templates for every SMS template in 7.12. OTP route set to transactional. |
| **Email** | Sender `no-reply@siddhivinayak.cloud` with SPF, DKIM and DMARC records on the domain (Hostinger DNS). Replies go to `info@siddhivinayak.cloud`. |
| **Storage** | Two buckets: `sv-public` (served through `https://cdn.siddhivinayak.cloud`; add it to `next.config` `images.remotePatterns`) and `sv-private` (no public access, versioning on). Access keys can only reach these two buckets. |

---

## 12. Security checklist

- [ ] **Permissions:** checked on the server for every request (wrapper + service). Each CRM endpoint's permission matches section 8, and an automated test confirms it (section 15).
- [ ] **Prices:** the retailer price is only ever produced by `toViewerProduct` / the pricing service, and an E2E test confirms that customer responses never contain it.
- [ ] **Passwords and tokens:**
  - [ ] passwords are argon2id;
  - [ ] session and verification tokens are random, and only their hashes are stored;
  - [ ] OTPs are HMAC'd, expire, and allow limited attempts.
- [ ] **Cookies and CSRF:**
  - [ ] cookies are `__Host-`, `HttpOnly`, `Secure` and `SameSite=Lax`;
  - [ ] non-GET requests need a same-origin `Origin` header;
  - [ ] there is no CORS.
- [ ] **Abuse:** rate limits and account lockout are in place (4.9).
- [ ] **Validation:** all input goes through Zod, with no raw SQL built from strings (Prisma, or `$queryRaw` tagged templates only).
- [ ] **Uploads:**
  - [ ] type is checked by content and size is capped;
  - [ ] images are re-encoded and SVG is never accepted;
  - [ ] private files are opened only through permission-checked 5-minute signed links.
- [ ] **Payments:**
  - [ ] the signature is verified both in the browser callback and in the webhook;
  - [ ] the amount is re-checked against Razorpay;
  - [ ] webhook events are processed once.
- [ ] **Money logic:**
  - [ ] totals are always recomputed on the server;
  - [ ] `expectedTotalPaise` protects buyers from surprise totals;
  - [ ] stock is decremented with conditional updates.
- [ ] **Append-only records:** `audit_logs` and `stock_movements` can't be changed by the app's database user (database.md §7.1).
- [ ] **Security headers** (set in `next.config` / the reverse proxy):
  - [ ] `Strict-Transport-Security`;
  - [ ] `Content-Security-Policy` (self, plus `checkout.razorpay.com` and `api.razorpay.com` for script and frame, plus the CDN for images);
  - [ ] `X-Content-Type-Options: nosniff`;
  - [ ] `Referrer-Policy: strict-origin-when-cross-origin`;
  - [ ] `frame-ancestors 'none'`;
  - [ ] a minimal `Permissions-Policy`.
- [ ] **Logs** never contain passwords, OTPs, tokens, full PAN or full GSTIN of individuals, or card/UPI details. PAN is masked (`ABCDE****F`).
- [ ] **Secrets:**
  - [ ] they live only in environment variables, not in the repo;
  - [ ] each environment has its own;
  - [ ] live Razorpay keys exist only on production.
- [ ] **Dependencies:** `pnpm audit` runs in CI, and Renovate or Dependabot keeps them updated.
- [ ] **Before launch:** an external review of authentication, payments and file access.

---

## 13. Logs and monitoring

- **pino JSON logs.** Each request logs `{ requestId, method, route, status, ms, actor: "user:<id>" | "staff:<id>" | "visitor" }`, and each error logs its code and stack.
- Sentry (optional) gets unexpected errors (`INTERNAL`, job failures) with the request ID.
- An uptime check on `/api/v1/health` every minute, with alerts to the owner's email and phone.
- The staff alert email (`settings.notifications.staffAlertEmails`) receives job failures, payments needing a refund, and reconcile mismatches.

---

## 14. Configuration (environment variables)

| Variable | Example / note |
|---|---|
| `APP_ORIGIN` | `https://siddhivinayak.cloud` (origin check, links in emails) |
| `DATABASE_URL` | App connection (`sv_app` user) |
| `MIGRATE_DATABASE_URL` | Migration connection (`sv_owner` user), used by `prisma.config.ts` in CI/CD only |
| `SESSION_SECRET` | 32+ random bytes (cookie signing where used) |
| `OTP_SECRET` | 32+ random bytes (OTP HMAC) |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Test or live keys per environment |
| `NEXT_PUBLIC_RAZORPAY_KEY_ID` | Same key ID, for the browser (never the secret) |
| `SMS_PROVIDER_KEY`, `SMS_SENDER_ID`, `SMS_TEMPLATE_IDS` (JSON) | DLT sender and template IDs |
| `EMAIL_API_KEY` or `SMTP_URL`, `EMAIL_FROM` | Transactional email |
| `S3_ENDPOINT`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PUBLIC_BUCKET`, `S3_PRIVATE_BUCKET`, `PUBLIC_FILES_BASE_URL` | Storage |
| `SENTRY_DSN` | Optional |
| `SEED_OWNER_EMAIL`, `SEED_OWNER_NAME` | First Owner (seed only) |
| `LOG_LEVEL` | `info` in production |

All variables are checked with a Zod schema at start-up. The app refuses to start if one is missing or wrong.

---

## 15. Testing

| Level | What | How |
|---|---|---|
| **Unit** | GST maths and rounding; GSTIN check digit; PAN↔GSTIN; incl/excl conversion; `toViewerProduct` (snapshot: one price, no cost); order and retailer status transitions; settings schemas | Vitest, no database |
| **Integration** | Every service against a **real Postgres**: place order (incl. two buyers racing for the last unit), cancel, expire, `markPaid` in every state, receive purchase, adjust stock, dispatch (invoice numbers gapless under parallel dispatches), retailer approve/suspend (sessions revoked), idempotency replay | Vitest + Testcontainers / Docker Postgres, migrated and seeded per run |
| **Permission matrix** | A table-driven test built from section 8: every CRM endpoint called by each default role. It must return 2xx for roles that have the permission and `403` for the rest. Store endpoints are called with no session, the wrong user and an application session. | Vitest + HTTP calls to route handlers |
| **Webhooks** | Valid signature, bad signature, duplicate event ID, out-of-order events | Fixture payloads |
| **E2E** | The 10 flows in info.md §12 (frontend.md §17) | Playwright on staging-like data, Razorpay test mode |

CI (GitHub Actions) runs lint, type-check, unit, integration, the permission matrix and a build on every push. E2E runs on main and before each release.

---

## 16. Deployment

- **Target:** a Hostinger VPS (the domain is already at Hostinger), or a similar Linux VM in India.
- **Docker Compose services:**
  - `web`: `next build` → `next start`, Node.js;
  - `worker`: `node dist/worker`;
  - `postgres`: Postgres 16 with a persistent volume (or a managed Postgres in India);
  - `caddy`: TLS certificates, HTTP→HTTPS, gzip/brotli and security headers.
- **Environments:** local (Docker Postgres), staging (`staging.siddhivinayak.cloud`, Razorpay test mode, seeded demo data) and production.
- **Release steps:**
  1. CI builds the image.
  2. `prisma migrate deploy` (as `sv_owner`).
  3. Seed (idempotent; adds new permissions).
  4. Start the new `web` and `worker`.
  5. Health check.
  6. Switch traffic.
  7. Keep the previous image for a fast rollback.
- **Backups:** nightly `pg_dump` from cron (database.md §12) plus a monthly restore test.

---

## 17. Backend build order

CRM work follows the order in [crm-plan.md](crm-plan.md) instead.

Each step follows the team loop: build → lint/type-check → check in the browser with the matching screen → fix → architecture and security review → next.

1. **Foundation:** env schema, Prisma + migrations + hand-written SQL + seed, `route()` wrapper, errors, request ID, origin check, rate limits, idempotency, logging, `/health`.
2. **Auth:** OTP, sign-up (customer; retailer with uploads), login, sessions, password reset/change, retailer application endpoints. Staff login.
3. **Catalogue:** categories, brands, products, variants, prices (CRM) + public listing, facets, search, product detail (viewer prices).
4. **Cart and checkout:** cart, merge, preview, quote, place order (stock, PRICE_CHANGED), Razorpay create/verify/webhook/retry, expiry job.
5. **Orders:** status steps, dispatch + invoices (numbering + PDF), cancel, payments received, refunds, returns, buyer order pages.
6. **Stock:** inventory list, movements, adjustments, vendors, purchases (draft → receive).
7. **People:** customers, retailer review queue + actions, staff, roles, permissions, settings, activity log, dashboard.
8. **Notifications:** outbox worker, SMS/email templates, staff alerts.
9. **Hardening:** permission-matrix test, webhook tests, security headers, backups and restore test, load test of place order, external security review.
