# Database — Siddhi Vinayak Power Solutions Store + CRM

The data model for the store and the CRM. Built from [info.md](info.md) (business rules) and [frontend.md](frontend.md) (screens and data each screen needs). [backend.md](backend.md) explains how the PHP API reads and writes this data. Only the PHP backend connects to the database; the Next.js frontend never does.

Last updated: 26 Dec 2026.

---

## 1. Decisions

| Topic | Decision |
|---|---|
| Database | **MySQL 8.4 LTS** (Community Server), InnoDB tables only. CHECK constraints need MySQL 8.0.16 or newer; 8.0 itself is out of support, so use 8.4. |
| Installation | Installed **directly** on the server and on each developer's computer. **No Docker** or other containers (backend.md §16). |
| Access from code | Plain **PDO** (`pdo_mysql`) with prepared statements and bound parameters. **No ORM** and no query builder library. |
| Migrations | Numbered plain SQL files in `backend/database/migrations/` (`0001_init.sql`, `0002_…sql`), applied in order by `php bin/migrate.php`, which records each file and its checksum in `schema_migrations` (§13). |
| IDs | **UUID v7 stored as `BINARY(16)`**: sortable by time (so inserts stay fast), not guessable, and compact. PHP makes them (`Uuid::v7()` in `backend/src/Db/Uuid.php`) and converts them to the 36-character text form at the API edge. To query by hand in MySQL: `WHERE id = UUID_TO_BIN('0193f…')`, and `BIN_TO_UUID(id)` to read. Human-facing numbers are separate (§2.3). |
| Table and column names | `snake_case`, tables plural (`product_variants.stock_on_hand`). The API maps them to `camelCase` JSON (backend.md §4.2). |
| Text | The database default is `utf8mb4` with `utf8mb4_0900_ai_ci`. Codes (IDs as text, slugs, SKUs, mobiles, token hashes, storage keys) use the `ascii` character set. GSTIN and PAN use `ascii_bin`, so the upper-case pattern checks are case-sensitive. |
| Money | **Whole paise in `INT`** (₹1,180.00 = `118000`). Never `FLOAT`, never `DECIMAL` in app code. A signed 32-bit integer holds up to ₹2.14 crore per value, which is above any single price or order here; the API rejects anything larger. PHP integers are 64-bit, so paise × basis points never overflows. |
| GST rates | Basis points in `INT` (18% = `1800`) |
| Quantities | Whole numbers (`INT`) in the product's unit (piece, metre, coil, set) |
| Time | `DATETIME(3)` holding **UTC**. Every connection runs `SET time_zone = '+00:00'`, so `CURRENT_TIMESTAMP(3)` defaults are UTC too. The frontend shows IST. Calendar-only values (invoice date, expected delivery) use `DATE`. `TIMESTAMP` is not used (it stops in 2038). |
| Booleans | `BOOLEAN` (`TINYINT(1)`): 1 or 0 |
| Fixed lists | MySQL `ENUM` columns with the values in §3. Adding a value is a migration. |
| Mobile numbers | `+91XXXXXXXXXX` (13 characters), unique per account |
| Emails | Stored lower-case in a `utf8mb4_bin` column, unique per account. A CHECK refuses upper-case. |
| State | 2-digit GST state code (`"24"` = Gujarat), checked against the list in the backend (`backend/src/Support/IndianStates.php`) |
| Deleting | Business records (orders, purchases, stock movements, invoices, audit log) are **never deleted**. Products, variants, vendors and staff are archived or deactivated instead. |
| Copies on orders | Order lines copy name, SKU, HSN, price, GST rate and tax amounts, and orders copy the address and GSTIN, so old orders never change when the catalogue does. |

### 1.1 Connection settings

Set once in `backend/src/Db/Db.php` for every connection (web requests, cron, scripts):

| Setting | Value | Why |
|---|---|---|
| DSN | `mysql:host=127.0.0.1;port=3306;dbname=sv_store;charset=utf8mb4` | Full Unicode, including ₹ |
| `PDO::ATTR_ERRMODE` | `PDO::ERRMODE_EXCEPTION` | A failed query always throws |
| `PDO::ATTR_EMULATE_PREPARES` | `false` | Real server-side prepared statements |
| `PDO::ATTR_DEFAULT_FETCH_MODE` | `PDO::FETCH_ASSOC` | |
| `PDO::MYSQL_ATTR_FOUND_ROWS` | `true` | `rowCount()` counts matched rows, so "0 rows" always means "no row matched" (§8) |
| `SET time_zone` | `'+00:00'` | All times in UTC |
| `SET SESSION TRANSACTION ISOLATION LEVEL` | `READ COMMITTED` | Fewer gap locks; every rule in §8 is written for it |
| `SET SESSION sql_mode` | `STRICT_ALL_TABLES,NO_ZERO_DATE,NO_ZERO_IN_DATE,ERROR_FOR_DIVISION_BY_ZERO,ONLY_FULL_GROUP_BY,NO_ENGINE_SUBSTITUTION` | Bad data is an error, never silently truncated |
| `SET SESSION innodb_lock_wait_timeout` | `10` | A stuck lock fails in 10 s instead of 50 |

---

## 2. Overview

### 2.1 Areas and tables

| Area | Tables |
|---|---|
| Store accounts | `users`, `retailer_profiles`, `retailer_documents`, `retailer_review_events`, `addresses`, `user_sessions`, `otp_challenges` |
| Files | `uploads` (the files themselves are on the server's disk; backend.md §7.10) |
| Catalogue | `categories`, `brands`, `products`, `product_images`, `product_specs`, `product_variants`, `variant_options`, `slug_redirects` |
| Cart | `carts`, `cart_items` (guest carts live in the browser only; see frontend.md §11.3) |
| Orders and money | `orders`, `order_items`, `order_events`, `payments`, `refunds`, `payment_webhook_events`, `invoices`, `document_sequences`, `order_number_seq` |
| Stock and buying | `stock_movements`, `vendors`, `purchases`, `purchase_items`, `purchase_number_seq` |
| Staff and access | `staff`, `staff_sessions`, `roles`, `permissions`, `role_permissions` |
| System | `audit_logs`, `notifications`, `cache_revalidations`, `idempotency_keys`, `settings`, `rate_limits`, `job_runs` |
| Created by the migration runner | `schema_migrations` (file name, checksum, applied at) |

### 2.2 Relationships

```mermaid
erDiagram
  USERS ||--o| RETAILER_PROFILES : "has (retailers)"
  RETAILER_PROFILES ||--o{ RETAILER_DOCUMENTS : uploads
  RETAILER_PROFILES ||--o{ RETAILER_REVIEW_EVENTS : history
  USERS ||--o{ ADDRESSES : saves
  USERS ||--o| CARTS : has
  CARTS ||--o{ CART_ITEMS : holds
  USERS ||--o{ ORDERS : places
  ORDERS ||--|{ ORDER_ITEMS : contains
  ORDERS ||--o{ ORDER_EVENTS : timeline
  ORDERS ||--o{ PAYMENTS : "paid by"
  ORDERS ||--o{ REFUNDS : "refunded by"
  ORDERS ||--o| INVOICES : "billed by"
  CATEGORIES ||--o{ CATEGORIES : "parent of"
  CATEGORIES ||--o{ PRODUCTS : groups
  BRANDS ||--o{ PRODUCTS : makes
  PRODUCTS ||--o{ PRODUCT_VARIANTS : "sold as"
  PRODUCTS ||--o{ PRODUCT_IMAGES : shows
  PRODUCTS ||--o{ PRODUCT_SPECS : describes
  PRODUCT_VARIANTS ||--o{ VARIANT_OPTIONS : "picked by"
  PRODUCT_VARIANTS ||--o{ CART_ITEMS : "in carts"
  PRODUCT_VARIANTS ||--o{ ORDER_ITEMS : "ordered as"
  PRODUCT_VARIANTS ||--o{ STOCK_MOVEMENTS : moves
  VENDORS ||--o{ PURCHASES : supplies
  PURCHASES ||--|{ PURCHASE_ITEMS : contains
  PURCHASE_ITEMS }o--|| PRODUCT_VARIANTS : restocks
  ROLES ||--o{ STAFF : "assigned to"
  ROLES ||--o{ ROLE_PERMISSIONS : grants
  PERMISSIONS ||--o{ ROLE_PERMISSIONS : "granted in"
  STAFF ||--o{ AUDIT_LOGS : "acted in"
```

### 2.3 Human-facing numbers

MySQL has no sequences, so numbers come from small helper tables.

| Number | Format | Source | Gaps allowed? |
|---|---|---|---|
| Order | `SV-000123` | `INSERT INTO order_number_seq () VALUES ()`, then `LAST_INSERT_ID()` | Yes (an AUTO_INCREMENT value is not given back on rollback) |
| Purchase | `PUR-000045` | the same, with `purchase_number_seq` | Yes |
| GST invoice | `SV/26-27/00001` (≤ 16 characters, as GST rules require) | `document_sequences` row per financial year (April–March, IST), taken with `SELECT … FOR UPDATE` | **No.** Invoice numbers must be continuous within a financial year. |

---

## 3. Fixed lists (ENUM values)

| List | Values | Used in |
|---|---|---|
| User type | `CUSTOMER`, `RETAILER` | `users.type`, `orders.buyer_type` |
| Account status | `ACTIVE`, `DISABLED` | `users.status` |
| Retailer status | `PENDING`, `APPROVED`, `REJECTED`, `SUSPENDED` | `retailer_profiles.status` |
| Business type | `RETAIL_SHOP`, `ELECTRICAL_CONTRACTOR`, `PANEL_BUILDER`, `OTHER` | |
| Retailer document kind | `GST_CERTIFICATE`, `PAN_CARD`, `SHOP_PHOTO`, `UDYAM_OR_LICENCE` | |
| Session scope | `FULL` (normal login), `RETAILER_APPLICATION` (pending/rejected retailer: may only view and re-submit the application) | `user_sessions.scope` |
| OTP purpose | `SIGNUP`, `PASSWORD_RESET` | |
| Upload purpose | `RETAILER_DOCUMENT`, `PRODUCT_IMAGE`, `PRODUCT_DATASHEET`, `CATEGORY_IMAGE`, `BRAND_LOGO`, `PURCHASE_INVOICE`, `DELIVERY_PROOF`, `INVOICE_PDF`, `COMPANY_LOGO` | |
| Upload status | `TEMP` (uploaded, not yet linked), `ATTACHED`, `DELETED` | |
| Product unit | `PIECE`, `METRE`, `COIL`, `SET` | |
| Sale mode | `CART` (bought from the cart), `QUOTE` (made to order: "Price on request", no variants or prices; info.md Q3) | `products.sale_mode` |
| Slug entity | `PRODUCT`, `CATEGORY`, `BRAND` | |
| Stock movement type | `PURCHASE_RECEIVED`, `ORDER_PLACED`, `ORDER_CANCELLED`, `RETURN`, `ADJUSTMENT` | |
| Adjustment reason | `DAMAGED`, `COUNT_CORRECTION`, `SAMPLE`, `OTHER` | |
| Purchase status | `DRAFT`, `RECEIVED`, `CANCELLED` | |
| Order status | `AWAITING_PAYMENT`, `PLACED`, `CONFIRMED`, `PACKED`, `DISPATCHED`, `OUT_FOR_DELIVERY`, `DELIVERED`, `CANCELLED` | |
| Order event kind | `STATUS_CHANGE`, `NOTE`, `PAYMENT`, `REFUND`, `RETURN`, `DELIVERY_UPDATE` | |
| Payment method | `ONLINE`, `COD` | |
| Order payment status | `UNPAID`, `PAID`, `REFUND_PENDING`, `REFUNDED` | |
| Payment provider | `RAZORPAY`, `MANUAL` (COD cash or bank transfer recorded by staff) | |
| Payment status | `CREATED`, `CAPTURED`, `FAILED` | |
| Delivery method | `OWN_VEHICLE`, `COURIER`, `TRANSPORT` | |
| Tax type | `INTRA_STATE` (CGST + SGST), `INTER_STATE` (IGST) | |
| Actor type | `USER`, `STAFF`, `SYSTEM` | |
| Staff status | `ACTIVE`, `DEACTIVATED` | |
| Notification channel | `EMAIL`, `SMS`, `WHATSAPP` | |
| Notification status | `QUEUED`, `SENT`, `FAILED` | |

The PHP backend keeps the same values as PHP enums (`backend/src/Domain/Enums/*.php`), and the API sends them unchanged (backend.md §4.2).

---

## 4. Tables in plain words

These are the rules that matter most. The exact columns are in the schema in §5.

**users:** customers and retailers.
- `type` never changes after sign-up.
- Login needs `status = ACTIVE`. Retailers also need `retailer_profiles.status = APPROVED` for a `FULL` session.
- `mobile` and `email` may be empty only after the account is anonymised (§11).

**retailer_profiles:** one per retailer user.
- `gstin` is unique across all retailers (one GSTIN, one account).
- `pan` must equal characters 3–12 of `gstin` (checked in the API and by a database CHECK).
- `status` follows info.md §3.2.
- Every status change also writes a `retailer_review_events` row and an `audit_logs` row.

**retailer_documents:** links uploads to a retailer.
- On re-submission the old document of the same kind gets `superseded_at`, and the new one becomes active.
- Only one active document per kind (a unique index on a generated column; §7).

**addresses:** a user's saved delivery addresses. At most one default per user (a unique index on a generated column; §7).

**user_sessions / staff_sessions:** server-side sessions.
- Only the SHA-256 hash of the cookie token is stored.
- Staff and store sessions are separate tables with separate cookies.

**otp_challenges:** one row per OTP sent.
- The code is stored as an HMAC.
- After a correct code, a one-time **verification token** (hashed) is issued. Sign-up and password reset must show it. Sign-up uploads hang off this row until the account exists.

**uploads:** every file anyone uploads.
- `is_private = 1` for retailer documents, vendor invoices, delivery proofs and invoice PDFs. These files live in `backend/storage/private/`, outside the website, and open only through a permission-checked API request (backend.md §7.10).
- `storage_key` is the path under `storage/public/` or `storage/private/`. The original file name is kept only as metadata and is never used as a path.
- `TEMP` files that are never attached are deleted after `expires_at` (24 h).

**categories:** two levels at most (enforced by the API). `slug` is unique. `description` is the short line shown under the name on the store.

**brands:** `name` and `slug` are unique.

**products:** the item a buyer sees.
- `is_published` is the "Show on website" switch. The API allows it only when the product has at least one image and, for `CART` products, at least one active variant with both prices (backend.md §7.1).
- `sale_mode = QUOTE` marks made-to-order items (panels). They have no variants or prices; `lead_time` is required and `quote_types` lists the types shown as chips ("LT panel", "HT panel").
- `archived_at` hides the product everywhere without deleting it.
- `search_text` is rebuilt by the API on every save: name, brand, model, category, SKUs and variant labels, lower-cased. A FULLTEXT index makes search fast (§9).
- `version` increases on every save; edits must send the version they loaded (optimistic locking, frontend.md §7.4).
- HSN code and GST rate live on the product and apply to all its variants (info.md §5.2).

**product_variants:** what is actually bought and stocked.
- `stock_on_hand` is the current stock. It changes **only** together with a `stock_movements` row, in the same transaction.
- **Prices can be empty until set.** Store staff can add variants without `prices.edit`, so the customer and retailer prices may be empty until a manager sets them. An unpriced variant can't be bought or published.
- CHECKs:
  - the customer and retailer prices are set together (both empty or both set);
  - when set, both are above 0;
  - the retailer price is less than or equal to the customer price;
  - the MRP, when set, is at least the customer price;
  - stock is never below 0.

**variant_options:** the picker values of a variant, one row each: (`Wattage`, `70 W`), (`Colour temperature`, `5700 K`). They drive the variant picker and the spec filters and their counts on listings. The API returns them as an `options` object (`{"Wattage": "70 W"}`). Saving a variant replaces its rows in the same transaction.

**product_images:** ordered photos. `variant_id` is set when a photo belongs to one variant only (frontend.md §6.3).

**product_specs:** free name/value rows in display order.

**slug_redirects:** old slugs kept after a rename, so old links redirect with a 308.

**carts / cart_items:** one server cart per logged-in user.
- Prices are worked out when the cart is read. The only price kept is `seen_unit_price_paise`, the price the buyer last saw, used to show "Price updated" (frontend.md §6.5). It is never used for charging.
- One row per variant in a cart.

**orders:**
- **Copies at order time:** buyer type, delivery address, invoice GSTIN, tax type and every total.
- **Current delivery details** (carrier, tracking/LR number, vehicle, e-way bill number, expected date) sit on the order; the full history is in `order_events`.
- `payment_due_by` is set while the order is `AWAITING_PAYMENT` (a CHECK makes sure).
- Each lifecycle time (`placed_at`, `confirmed_at` …) is set once when that step happens.

**order_items:** an exact copy of what was sold and at what price and tax.

**order_events:** the order timeline.
- One row per status change, plus staff notes, delivery corrections and payment/refund events.
- `visible_to_buyer` decides what appears on the buyer's tracking page.

**payments:** one row per Razorpay order attempt, or per manual payment recorded by staff.
- A captured payment is unique per `provider_payment_id`.

**refunds:** in v1, refunds made in the Razorpay dashboard and recorded by staff, with the gateway refund ID.

**payment_webhook_events:** every Razorpay webhook, unique by the event ID, so a repeated delivery is processed only once.

**invoices:** one GST invoice per order, created when the order is dispatched. The number comes from `document_sequences` (gapless, per financial year).

**document_sequences:** `seq_key` such as `INVOICE:2026-27` with the next value. It is locked with `SELECT … FOR UPDATE` inside the dispatch transaction.

**stock_movements:** the stock ledger, append-only (triggers refuse UPDATE and DELETE; §7).
- `quantity_change` is signed.
- `stock_after` is the variant stock right after this movement, so history is readable without sums.
- Each row links to the order, purchase or staff member that caused it.

**vendors:** companies stock is bought from. `gstin` is unique when present.

**purchases / purchase_items:** stock purchase entries.
- A `vendor_invoice_number` can appear only once per vendor among non-cancelled purchases (a unique index on a generated column; §7).
- A received purchase is locked.

**staff / roles / permissions / role_permissions:** RBAC.
- `permissions` is seeded from the backend's permission list (`backend/src/Rbac/Permissions.php`) and never edited in the UI.
- `roles.is_system = 1` marks the Owner role, which can't be edited or deleted.

**audit_logs:** append-only history of sensitive actions (who, what, before/after, when). Triggers refuse UPDATE and DELETE (§7).

**notifications:** an outbox.
- Rows are written in the same transaction as the business change (e.g. order dispatched).
- The cron job sends them and records the result, so a crash never loses or double-sends a message.

**cache_revalidations:** an outbox of Next.js cache tags to clear (`product:<id>`, `categories`, `settings:public`). Written in the same transaction as a catalogue or settings change; the backend sends them to the frontend after commit, and cron retries any that fail (backend.md §7.14).

**idempotency_keys:** stores the response of POSTs that carry an `Idempotency-Key`, so a retried request returns the first result instead of acting twice. Kept for 24 h.

**settings:** key → JSON value (§6).

**rate_limits:** one counter per bucket (e.g. "OTP sends for this mobile") with the end of its time window (backend.md §4.9).

**job_runs:** when each cron job last ran, whether it worked, and how many times in a row it failed (backend.md §10).

---

## 5. Schema (MySQL)

Create the database once (as an admin user):

```sql
CREATE DATABASE sv_store CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
```

The first migration is below, exactly as it goes into `backend/database/migrations/0001_init.sql`.

**Checked on 26 Dec 2026:** MySQL isn't installed on the development computer yet, so the file was loaded into a throwaway MariaDB 10.4 (the one bundled with XAMPP). All 44 tables, 4 triggers and the CHECKs were created. Then 23 writes that break a rule were tried, and each was refused:
- bad mobile, upper-case email, missing contact;
- a second default address, a bad pincode;
- PAN not matching the GSTIN, a lower-case GSTIN, a rejection without a reason, a second active document of the same kind;
- a quote product without a lead time, a bad HSN code;
- prices out of order or half set, a duplicate SKU in other letter case, stock below 0, an adjustment without a reason;
- an UPDATE or DELETE on either append-only table;
- a duplicate live vendor invoice;
- a cart quantity of 0.

The valid writes were all accepted, including a re-used invoice number whose first purchase was cancelled. **Load it into MySQL 8.4 itself before the first release**, because MariaDB and MySQL differ in small ways.

```sql
-- backend/database/migrations/0001_init.sql
-- MySQL 8.4 LTS · InnoDB · the database default is utf8mb4 / utf8mb4_0900_ai_ci (§1).
-- IDs: UUID v7 in BINARY(16). Times: DATETIME(3) in UTC. Money: INT paise. GST: INT basis points.

-- ───────────────────────── Staff and access ─────────────────────────

CREATE TABLE roles (
  id          BINARY(16)   NOT NULL,
  name        VARCHAR(60)  NOT NULL,
  description VARCHAR(200) NULL,
  is_system   BOOLEAN      NOT NULL DEFAULT FALSE,          -- Owner: locked
  version     INT          NOT NULL DEFAULT 1,
  created_at  DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at  DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_roles_name (name)
) ENGINE=InnoDB;

CREATE TABLE permissions (
  perm_key    VARCHAR(60)  CHARACTER SET ascii NOT NULL,    -- "orders.update_status"
  module      VARCHAR(40)  NOT NULL,                        -- groups the role editor
  label       VARCHAR(120) NOT NULL,                        -- plain words shown in the CRM
  description VARCHAR(200) NULL,
  sort_order  INT          NOT NULL DEFAULT 0,
  PRIMARY KEY (perm_key)
) ENGINE=InnoDB;

CREATE TABLE role_permissions (
  role_id  BINARY(16)  NOT NULL,
  perm_key VARCHAR(60) CHARACTER SET ascii NOT NULL,
  PRIMARY KEY (role_id, perm_key),
  CONSTRAINT fk_rperm_role FOREIGN KEY (role_id)  REFERENCES roles (id) ON DELETE CASCADE,
  CONSTRAINT fk_rperm_perm FOREIGN KEY (perm_key) REFERENCES permissions (perm_key) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE staff (
  id                   BINARY(16)   NOT NULL,
  name                 VARCHAR(120) NOT NULL,
  email                VARCHAR(254) COLLATE utf8mb4_bin NOT NULL,   -- stored lower-case
  mobile               CHAR(13)     CHARACTER SET ascii NULL,
  password_hash        VARCHAR(255) CHARACTER SET ascii NOT NULL,   -- argon2id
  must_change_password BOOLEAN      NOT NULL DEFAULT TRUE,
  role_id              BINARY(16)   NOT NULL,
  status               ENUM('ACTIVE','DEACTIVATED') NOT NULL DEFAULT 'ACTIVE',
  failed_login_count   INT          NOT NULL DEFAULT 0,
  locked_until         DATETIME(3)  NULL,
  last_login_at        DATETIME(3)  NULL,
  deactivated_at       DATETIME(3)  NULL,
  created_at           DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at           DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_staff_email (email),
  KEY ix_staff_role (role_id),
  CONSTRAINT fk_staff_role FOREIGN KEY (role_id) REFERENCES roles (id),
  CONSTRAINT ck_staff_email_lower CHECK (email = LOWER(email))
) ENGINE=InnoDB;

CREATE TABLE staff_sessions (
  id           BINARY(16)   NOT NULL,
  staff_id     BINARY(16)   NOT NULL,
  token_hash   CHAR(64)     CHARACTER SET ascii NOT NULL,   -- SHA-256 of the cookie value
  created_at   DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  last_seen_at DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  expires_at   DATETIME(3)  NOT NULL,                       -- absolute limit (12 h)
  revoked_at   DATETIME(3)  NULL,
  ip           VARCHAR(45)  CHARACTER SET ascii NULL,
  user_agent   VARCHAR(300) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_staff_sessions_token (token_hash),
  KEY ix_staff_sessions_staff (staff_id, revoked_at),
  KEY ix_staff_sessions_expires (expires_at),
  CONSTRAINT fk_staff_sessions_staff FOREIGN KEY (staff_id) REFERENCES staff (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ───────────────────────── Store accounts ─────────────────────────

CREATE TABLE users (
  id                  BINARY(16)   NOT NULL,
  type                ENUM('CUSTOMER','RETAILER') NOT NULL,             -- never changes after sign-up
  name                VARCHAR(120) NOT NULL,
  mobile              CHAR(13)     CHARACTER SET ascii NULL,            -- +91XXXXXXXXXX; NULL only after anonymising
  mobile_verified_at  DATETIME(3)  NULL,
  email               VARCHAR(254) COLLATE utf8mb4_bin NULL,            -- lower-case; NULL only after anonymising
  email_verified_at   DATETIME(3)  NULL,
  password_hash       VARCHAR(255) CHARACTER SET ascii NOT NULL,        -- argon2id
  password_changed_at DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  status              ENUM('ACTIVE','DISABLED') NOT NULL DEFAULT 'ACTIVE',
  failed_login_count  INT          NOT NULL DEFAULT 0,
  locked_until        DATETIME(3)  NULL,
  last_login_at       DATETIME(3)  NULL,
  anonymised_at       DATETIME(3)  NULL,                                -- §11, account deletion request
  created_at          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_mobile (mobile),
  UNIQUE KEY uq_users_email (email),
  KEY ix_users_type_created (type, created_at),
  CONSTRAINT ck_users_contact     CHECK (anonymised_at IS NOT NULL OR (mobile IS NOT NULL AND email IS NOT NULL)),
  CONSTRAINT ck_users_mobile      CHECK (mobile REGEXP '^[+]91[6-9][0-9]{9}$'),
  CONSTRAINT ck_users_email_lower CHECK (email = LOWER(email))
) ENGINE=InnoDB;

CREATE TABLE otp_challenges (
  id                      BINARY(16)  NOT NULL,
  mobile                  CHAR(13)    CHARACTER SET ascii NOT NULL,
  purpose                 ENUM('SIGNUP','PASSWORD_RESET') NOT NULL,
  code_hash               CHAR(64)    CHARACTER SET ascii NOT NULL,   -- HMAC-SHA256(code, OTP_SECRET)
  attempts                INT         NOT NULL DEFAULT 0,
  expires_at              DATETIME(3) NOT NULL,                       -- code valid 10 min
  verified_at             DATETIME(3) NULL,
  verification_token_hash CHAR(64)    CHARACTER SET ascii NULL,       -- issued after a correct code
  token_expires_at        DATETIME(3) NULL,                           -- 60 min sign-up, 15 min reset
  token_used_at           DATETIME(3) NULL,
  ip                      VARCHAR(45) CHARACTER SET ascii NULL,
  created_at              DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_otp_token (verification_token_hash),
  KEY ix_otp_mobile (mobile, purpose, created_at)
) ENGINE=InnoDB;

CREATE TABLE uploads (
  id                   BINARY(16)   NOT NULL,
  purpose              ENUM('RETAILER_DOCUMENT','PRODUCT_IMAGE','PRODUCT_DATASHEET','CATEGORY_IMAGE','BRAND_LOGO',
                            'PURCHASE_INVOICE','DELIVERY_PROOF','INVOICE_PDF','COMPANY_LOGO') NOT NULL,
  status               ENUM('TEMP','ATTACHED','DELETED') NOT NULL DEFAULT 'TEMP',
  is_private           BOOLEAN      NOT NULL,
  storage_key          VARCHAR(300) CHARACTER SET ascii NOT NULL,     -- path under storage/public or storage/private
  original_name        VARCHAR(200) NOT NULL,                         -- metadata only, never used as a path
  mime_type            VARCHAR(100) CHARACTER SET ascii NOT NULL,     -- detected from the content, not the name
  size_bytes           INT          NOT NULL,
  sha256               CHAR(64)     CHARACTER SET ascii NOT NULL,
  width                INT          NULL,
  height               INT          NULL,
  uploaded_by_staff_id BINARY(16)   NULL,
  uploaded_by_user_id  BINARY(16)   NULL,
  otp_challenge_id     BINARY(16)   NULL,                              -- sign-up documents, before the account exists
  expires_at           DATETIME(3)  NULL,                              -- TEMP files are deleted after this
  created_at           DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_uploads_storage_key (storage_key),
  KEY ix_uploads_status (status, expires_at),
  CONSTRAINT fk_uploads_staff FOREIGN KEY (uploaded_by_staff_id) REFERENCES staff (id),
  CONSTRAINT fk_uploads_user  FOREIGN KEY (uploaded_by_user_id)  REFERENCES users (id),
  CONSTRAINT fk_uploads_otp   FOREIGN KEY (otp_challenge_id)     REFERENCES otp_challenges (id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE retailer_profiles (
  id               BINARY(16)   NOT NULL,
  user_id          BINARY(16)   NOT NULL,
  business_name    VARCHAR(160) NOT NULL,
  business_type    ENUM('RETAIL_SHOP','ELECTRICAL_CONTRACTOR','PANEL_BUILDER','OTHER') NOT NULL,
  gstin            CHAR(15)     CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  pan              CHAR(10)     CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  address_line1    VARCHAR(160) NOT NULL,
  address_line2    VARCHAR(160) NULL,
  city             VARCHAR(80)  NOT NULL,
  state_code       CHAR(2)      CHARACTER SET ascii NOT NULL,
  pincode          CHAR(6)      CHARACTER SET ascii NOT NULL,
  status           ENUM('PENDING','APPROVED','REJECTED','SUSPENDED') NOT NULL DEFAULT 'PENDING',
  rejection_reason VARCHAR(500) NULL,
  submitted_at     DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  submission_count INT          NOT NULL DEFAULT 1,
  reviewed_at      DATETIME(3)  NULL,
  reviewed_by_id   BINARY(16)   NULL,
  created_at       DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at       DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_rp_user (user_id),
  UNIQUE KEY uq_rp_gstin (gstin),                                        -- one GSTIN, one account
  KEY ix_rp_queue (status, submitted_at),
  CONSTRAINT fk_rp_user        FOREIGN KEY (user_id)        REFERENCES users (id),
  CONSTRAINT fk_rp_reviewed_by FOREIGN KEY (reviewed_by_id) REFERENCES staff (id),
  CONSTRAINT ck_rp_gstin       CHECK (gstin REGEXP '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$'),
  CONSTRAINT ck_rp_pan_gstin   CHECK (pan = SUBSTRING(gstin, 3, 10)),
  CONSTRAINT ck_rp_pincode     CHECK (pincode REGEXP '^[1-9][0-9]{5}$'),
  CONSTRAINT ck_rp_rejection   CHECK (status <> 'REJECTED' OR rejection_reason IS NOT NULL)
) ENGINE=InnoDB;

CREATE TABLE retailer_documents (
  id                  BINARY(16)  NOT NULL,
  retailer_profile_id BINARY(16)  NOT NULL,
  kind                ENUM('GST_CERTIFICATE','PAN_CARD','SHOP_PHOTO','UDYAM_OR_LICENCE') NOT NULL,
  upload_id           BINARY(16)  NOT NULL,
  superseded_at       DATETIME(3) NULL,
  created_at          DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  active_kind         VARCHAR(20) GENERATED ALWAYS AS (IF(superseded_at IS NULL, kind, NULL)) STORED,
  PRIMARY KEY (id),
  UNIQUE KEY uq_rd_upload (upload_id),
  UNIQUE KEY uq_rd_one_active_kind (retailer_profile_id, active_kind),  -- one active document per kind
  CONSTRAINT fk_rd_profile FOREIGN KEY (retailer_profile_id) REFERENCES retailer_profiles (id),
  CONSTRAINT fk_rd_upload  FOREIGN KEY (upload_id)           REFERENCES uploads (id)
) ENGINE=InnoDB;

CREATE TABLE retailer_review_events (
  id                  BINARY(16)   NOT NULL,
  retailer_profile_id BINARY(16)   NOT NULL,
  from_status         ENUM('PENDING','APPROVED','REJECTED','SUSPENDED') NULL,
  to_status           ENUM('PENDING','APPROVED','REJECTED','SUSPENDED') NOT NULL,
  reason              VARCHAR(500) NULL,
  staff_id            BINARY(16)   NULL,                                -- NULL when the retailer re-submitted
  created_at          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_rre_profile (retailer_profile_id, created_at),
  CONSTRAINT fk_rre_profile FOREIGN KEY (retailer_profile_id) REFERENCES retailer_profiles (id),
  CONSTRAINT fk_rre_staff   FOREIGN KEY (staff_id)            REFERENCES staff (id)
) ENGINE=InnoDB;

CREATE TABLE addresses (
  id           BINARY(16)   NOT NULL,
  user_id      BINARY(16)   NOT NULL,
  label        VARCHAR(40)  NULL,                                       -- "Factory", "Shop"
  contact_name VARCHAR(120) NOT NULL,
  mobile       CHAR(13)     CHARACTER SET ascii NOT NULL,
  line1        VARCHAR(160) NOT NULL,
  line2        VARCHAR(160) NULL,
  landmark     VARCHAR(120) NULL,
  city         VARCHAR(80)  NOT NULL,
  state_code   CHAR(2)      CHARACTER SET ascii NOT NULL,
  pincode      CHAR(6)      CHARACTER SET ascii NOT NULL,
  is_default   BOOLEAN      NOT NULL DEFAULT FALSE,
  created_at   DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at   DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  default_flag TINYINT      GENERATED ALWAYS AS (IF(is_default, 1, NULL)) STORED,
  PRIMARY KEY (id),
  UNIQUE KEY uq_addr_one_default (user_id, default_flag),               -- at most one default per user
  CONSTRAINT fk_addr_user    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT ck_addr_pincode CHECK (pincode REGEXP '^[1-9][0-9]{5}$')
) ENGINE=InnoDB;

CREATE TABLE user_sessions (
  id           BINARY(16)   NOT NULL,
  user_id      BINARY(16)   NOT NULL,
  scope        ENUM('FULL','RETAILER_APPLICATION') NOT NULL DEFAULT 'FULL',
  token_hash   CHAR(64)     CHARACTER SET ascii NOT NULL,               -- SHA-256 of the cookie value
  created_at   DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  last_seen_at DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  expires_at   DATETIME(3)  NOT NULL,                                   -- sliding; never past the 90-day hard limit
  revoked_at   DATETIME(3)  NULL,
  ip           VARCHAR(45)  CHARACTER SET ascii NULL,
  user_agent   VARCHAR(300) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_user_sessions_token (token_hash),
  KEY ix_user_sessions_user (user_id, revoked_at),
  KEY ix_user_sessions_expires (expires_at),
  CONSTRAINT fk_user_sessions_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ───────────────────────── Catalogue ─────────────────────────

CREATE TABLE categories (
  id              BINARY(16)   NOT NULL,
  parent_id       BINARY(16)   NULL,                                    -- two levels at most (checked by the API)
  name            VARCHAR(80)  NOT NULL,
  slug            VARCHAR(100) CHARACTER SET ascii NOT NULL,
  description     VARCHAR(500) NULL,                                    -- the short line under the name
  image_upload_id BINARY(16)   NULL,
  sort_order      INT          NOT NULL DEFAULT 0,
  is_active       BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_categories_slug (slug),
  UNIQUE KEY uq_categories_image (image_upload_id),
  KEY ix_categories_parent (parent_id, sort_order),
  CONSTRAINT fk_categories_parent FOREIGN KEY (parent_id)       REFERENCES categories (id),
  CONSTRAINT fk_categories_image  FOREIGN KEY (image_upload_id) REFERENCES uploads (id)
) ENGINE=InnoDB;

CREATE TABLE brands (
  id             BINARY(16)   NOT NULL,
  name           VARCHAR(80)  NOT NULL,
  slug           VARCHAR(100) CHARACTER SET ascii NOT NULL,
  logo_upload_id BINARY(16)   NULL,
  sort_order     INT          NOT NULL DEFAULT 0,
  is_active      BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at     DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at     DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_brands_name (name),
  UNIQUE KEY uq_brands_slug (slug),
  UNIQUE KEY uq_brands_logo (logo_upload_id),
  CONSTRAINT fk_brands_logo FOREIGN KEY (logo_upload_id) REFERENCES uploads (id)
) ENGINE=InnoDB;

CREATE TABLE products (
  id                  BINARY(16)    NOT NULL,
  name                VARCHAR(200)  NOT NULL,
  slug                VARCHAR(220)  CHARACTER SET ascii NOT NULL,
  brand_id            BINARY(16)    NOT NULL,
  category_id         BINARY(16)    NOT NULL,
  model_number        VARCHAR(80)   NULL,
  short_description   VARCHAR(300)  NULL,
  description         TEXT          NULL,                               -- plain text with line breaks; no HTML
  hsn_code            VARCHAR(8)    CHARACTER SET ascii NOT NULL,       -- 4, 6 or 8 digits
  gst_rate_bp         INT           NOT NULL,                           -- 1800 = 18%
  unit                ENUM('PIECE','METRE','COIL','SET') NOT NULL,
  sale_mode           ENUM('CART','QUOTE') NOT NULL DEFAULT 'CART',     -- QUOTE: made to order, "Price on request"
  quote_types         JSON          NULL,                               -- QUOTE only: ["LT panel", "HT panel"]
  lead_time           VARCHAR(60)   NULL,                               -- QUOTE only: "Usually 3–4 weeks"
  quote_note          VARCHAR(120)  NULL,                               -- QUOTE only: "Site survey and drawing included"
  is_featured         BOOLEAN       NOT NULL DEFAULT FALSE,             -- shown on the home page
  is_published        BOOLEAN       NOT NULL DEFAULT FALSE,             -- "Show on website"
  published_at        DATETIME(3)   NULL,
  archived_at         DATETIME(3)   NULL,
  datasheet_upload_id BINARY(16)    NULL,
  search_text         VARCHAR(2000) NOT NULL DEFAULT '',                -- rebuilt by the API on every save
  version             INT           NOT NULL DEFAULT 1,
  updated_by_id       BINARY(16)    NULL,
  created_at          DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at          DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_products_slug (slug),
  UNIQUE KEY uq_products_datasheet (datasheet_upload_id),
  KEY ix_products_category (category_id, is_published),
  KEY ix_products_brand (brand_id, is_published),
  KEY ix_products_featured (is_featured, is_published),
  FULLTEXT KEY ft_products_search (search_text),
  CONSTRAINT fk_products_brand      FOREIGN KEY (brand_id)            REFERENCES brands (id),
  CONSTRAINT fk_products_category   FOREIGN KEY (category_id)         REFERENCES categories (id),
  CONSTRAINT fk_products_datasheet  FOREIGN KEY (datasheet_upload_id) REFERENCES uploads (id),
  CONSTRAINT fk_products_updated_by FOREIGN KEY (updated_by_id)       REFERENCES staff (id),
  CONSTRAINT ck_products_gst   CHECK (gst_rate_bp BETWEEN 0 AND 4000),
  CONSTRAINT ck_products_hsn   CHECK (hsn_code REGEXP '^[0-9]{4}([0-9]{2}){0,2}$'),
  CONSTRAINT ck_products_quote CHECK (sale_mode = 'CART' OR lead_time IS NOT NULL)
) ENGINE=InnoDB;

CREATE TABLE product_variants (
  id                   BINARY(16)   NOT NULL,
  product_id           BINARY(16)   NOT NULL,
  sku                  VARCHAR(40)  CHARACTER SET ascii NOT NULL,
  label                VARCHAR(120) NOT NULL,              -- "70 W · 5700 K", "1.5 sq mm · Red · 90 m coil"
  mrp_paise            INT          NULL,
  customer_price_paise INT          NULL,                  -- excluding GST; empty until a manager sets it
  retailer_price_paise INT          NULL,                  -- excluding GST, ≤ customer price; set together with it
  cost_price_paise     INT          NULL,                  -- latest purchase cost, excluding GST
  stock_on_hand        INT          NOT NULL DEFAULT 0,    -- changed ONLY by StockService, with a stock_movements row
  low_stock_level      INT          NOT NULL DEFAULT 0,
  is_active            BOOLEAN      NOT NULL DEFAULT TRUE,
  sort_order           INT          NOT NULL DEFAULT 0,
  version              INT          NOT NULL DEFAULT 1,
  created_at           DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at           DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_variants_sku (sku),
  KEY ix_variants_product (product_id, sort_order),
  CONSTRAINT fk_variants_product FOREIGN KEY (product_id) REFERENCES products (id),
  CONSTRAINT ck_pv_prices_together     CHECK ((customer_price_paise IS NULL) = (retailer_price_paise IS NULL)),
  CONSTRAINT ck_pv_prices_positive     CHECK (customer_price_paise IS NULL OR (customer_price_paise > 0 AND retailer_price_paise > 0)),
  CONSTRAINT ck_pv_retailer_le_customer CHECK (retailer_price_paise <= customer_price_paise),
  CONSTRAINT ck_pv_mrp                 CHECK (mrp_paise IS NULL OR mrp_paise >= customer_price_paise),
  CONSTRAINT ck_pv_stock               CHECK (stock_on_hand >= 0),
  CONSTRAINT ck_pv_low_stock           CHECK (low_stock_level >= 0),
  CONSTRAINT ck_pv_cost                CHECK (cost_price_paise IS NULL OR cost_price_paise >= 0)
) ENGINE=InnoDB;

CREATE TABLE variant_options (
  variant_id BINARY(16)  NOT NULL,
  name       VARCHAR(60) NOT NULL,                         -- "Wattage"
  value      VARCHAR(80) NOT NULL,                         -- "70 W"
  sort_order INT         NOT NULL DEFAULT 0,
  PRIMARY KEY (variant_id, name),
  KEY ix_variant_options_filter (name, value, variant_id), -- spec filters and facet counts
  CONSTRAINT fk_variant_options_variant FOREIGN KEY (variant_id) REFERENCES product_variants (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE product_images (
  id         BINARY(16)   NOT NULL,
  product_id BINARY(16)   NOT NULL,
  variant_id BINARY(16)   NULL,                            -- set if the photo shows one variant only
  upload_id  BINARY(16)   NOT NULL,
  alt        VARCHAR(200) NULL,
  sort_order INT          NOT NULL DEFAULT 0,              -- the lowest is the main photo
  PRIMARY KEY (id),
  UNIQUE KEY uq_product_images_upload (upload_id),
  KEY ix_product_images_product (product_id, sort_order),
  CONSTRAINT fk_product_images_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE,
  CONSTRAINT fk_product_images_variant FOREIGN KEY (variant_id) REFERENCES product_variants (id) ON DELETE SET NULL,
  CONSTRAINT fk_product_images_upload  FOREIGN KEY (upload_id)  REFERENCES uploads (id)
) ENGINE=InnoDB;

CREATE TABLE product_specs (
  id         BINARY(16)   NOT NULL,
  product_id BINARY(16)   NOT NULL,
  name       VARCHAR(80)  NOT NULL,
  value      VARCHAR(200) NOT NULL,
  sort_order INT          NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY ix_product_specs_product (product_id, sort_order),
  CONSTRAINT fk_product_specs_product FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE slug_redirects (
  id         BINARY(16)   NOT NULL,
  entity     ENUM('PRODUCT','CATEGORY','BRAND') NOT NULL,
  old_slug   VARCHAR(220) CHARACTER SET ascii NOT NULL,
  entity_id  BINARY(16)   NOT NULL,
  created_at DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_slug_redirects (entity, old_slug)
) ENGINE=InnoDB;

-- ───────────────────────── Cart ─────────────────────────

CREATE TABLE carts (
  id         BINARY(16)  NOT NULL,
  user_id    BINARY(16)  NOT NULL,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_carts_user (user_id),
  CONSTRAINT fk_carts_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE cart_items (
  id                    BINARY(16)  NOT NULL,
  cart_id               BINARY(16)  NOT NULL,
  variant_id            BINARY(16)  NOT NULL,
  quantity              INT         NOT NULL,
  seen_unit_price_paise INT         NULL,     -- price the buyer last saw: only for the "Price updated" notice, never for charging
  added_at              DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_cart_items_line (cart_id, variant_id),
  KEY ix_cart_items_variant (variant_id),
  CONSTRAINT fk_cart_items_cart    FOREIGN KEY (cart_id)    REFERENCES carts (id) ON DELETE CASCADE,
  CONSTRAINT fk_cart_items_variant FOREIGN KEY (variant_id) REFERENCES product_variants (id) ON DELETE CASCADE,
  CONSTRAINT ck_cart_items_qty CHECK (quantity BETWEEN 1 AND 9999)
) ENGINE=InnoDB;

-- ───────────────────────── Orders and money ─────────────────────────

-- Number sources for SV-000123 and PUR-000045 (MySQL has no sequences). Gaps are allowed.
CREATE TABLE order_number_seq    (n BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, PRIMARY KEY (n)) ENGINE=InnoDB;
CREATE TABLE purchase_number_seq (n BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, PRIMARY KEY (n)) ENGINE=InnoDB;

CREATE TABLE orders (
  id                         BINARY(16)   NOT NULL,
  order_number               VARCHAR(20)  CHARACTER SET ascii NOT NULL,   -- SV-000123
  user_id                    BINARY(16)   NOT NULL,
  buyer_type                 ENUM('CUSTOMER','RETAILER') NOT NULL,        -- copy at order time
  status                     ENUM('AWAITING_PAYMENT','PLACED','CONFIRMED','PACKED','DISPATCHED',
                                  'OUT_FOR_DELIVERY','DELIVERED','CANCELLED') NOT NULL,
  payment_method             ENUM('ONLINE','COD') NOT NULL,
  payment_status             ENUM('UNPAID','PAID','REFUND_PENDING','REFUNDED') NOT NULL DEFAULT 'UNPAID',
  payment_due_by             DATETIME(3)  NULL,                           -- AWAITING_PAYMENT only

  -- Totals in paise (copies, never recalculated)
  subtotal_paise             INT          NOT NULL,                       -- sum of item taxable values
  delivery_charge_paise      INT          NOT NULL DEFAULT 0,             -- taxable
  delivery_gst_rate_bp       INT          NOT NULL DEFAULT 0,
  cgst_paise                 INT          NOT NULL DEFAULT 0,
  sgst_paise                 INT          NOT NULL DEFAULT 0,
  igst_paise                 INT          NOT NULL DEFAULT 0,
  round_off_paise            INT          NOT NULL DEFAULT 0,             -- may be negative
  total_paise                INT          NOT NULL,
  tax_type                   ENUM('INTRA_STATE','INTER_STATE') NOT NULL,
  place_of_supply_state_code CHAR(2)      CHARACTER SET ascii NOT NULL,

  -- Delivery address (copy)
  ship_name                  VARCHAR(120) NOT NULL,
  ship_mobile                CHAR(13)     CHARACTER SET ascii NOT NULL,
  ship_line1                 VARCHAR(160) NOT NULL,
  ship_line2                 VARCHAR(160) NULL,
  ship_landmark              VARCHAR(120) NULL,
  ship_city                  VARCHAR(80)  NOT NULL,
  ship_state_code            CHAR(2)      CHARACTER SET ascii NOT NULL,
  ship_pincode               CHAR(6)      CHARACTER SET ascii NOT NULL,

  -- Invoice details (copy)
  invoice_gstin              CHAR(15)     CHARACTER SET ascii COLLATE ascii_bin NULL,
  invoice_business_name      VARCHAR(160) NULL,
  customer_note              VARCHAR(500) NULL,

  -- Lifecycle
  placed_at                  DATETIME(3)  NULL,
  confirmed_at               DATETIME(3)  NULL,
  packed_at                  DATETIME(3)  NULL,
  dispatched_at              DATETIME(3)  NULL,
  out_for_delivery_at        DATETIME(3)  NULL,
  delivered_at               DATETIME(3)  NULL,
  cancelled_at               DATETIME(3)  NULL,
  cancelled_by               ENUM('USER','STAFF','SYSTEM') NULL,
  cancel_reason              VARCHAR(300) NULL,

  -- Current delivery details (history in order_events)
  delivery_method            ENUM('OWN_VEHICLE','COURIER','TRANSPORT') NULL,
  carrier_name               VARCHAR(80)  NULL,
  tracking_number            VARCHAR(60)  NULL,                           -- tracking / LR / docket
  vehicle_number             VARCHAR(20)  NULL,
  eway_bill_number           CHAR(12)     CHARACTER SET ascii NULL,       -- required at dispatch above ₹50,000
  expected_delivery_date     DATE         NULL,
  receiver_name              VARCHAR(120) NULL,
  delivery_proof_upload_id   BINARY(16)   NULL,

  version                    INT          NOT NULL DEFAULT 1,
  created_at                 DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at                 DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_orders_number (order_number),
  UNIQUE KEY uq_orders_delivery_proof (delivery_proof_upload_id),
  KEY ix_orders_user (user_id, created_at),
  KEY ix_orders_status (status, created_at),
  KEY ix_orders_payment_status (payment_status, created_at),
  KEY ix_orders_due (status, payment_due_by),
  CONSTRAINT fk_orders_user           FOREIGN KEY (user_id)                  REFERENCES users (id),
  CONSTRAINT fk_orders_delivery_proof FOREIGN KEY (delivery_proof_upload_id) REFERENCES uploads (id),
  CONSTRAINT ck_orders_total     CHECK (total_paise >= 0),
  CONSTRAINT ck_orders_ewaybill  CHECK (eway_bill_number REGEXP '^[0-9]{12}$'),
  CONSTRAINT ck_orders_tax_split CHECK ((tax_type = 'INTRA_STATE' AND igst_paise = 0)
                                     OR (tax_type = 'INTER_STATE' AND cgst_paise = 0 AND sgst_paise = 0)),
  CONSTRAINT ck_orders_cancelled CHECK (status <> 'CANCELLED' OR (cancelled_at IS NOT NULL AND cancelled_by IS NOT NULL)),
  CONSTRAINT ck_orders_due       CHECK (status <> 'AWAITING_PAYMENT' OR payment_due_by IS NOT NULL)
) ENGINE=InnoDB;

CREATE TABLE order_items (
  id                BINARY(16)   NOT NULL,
  order_id          BINARY(16)   NOT NULL,
  variant_id        BINARY(16)   NOT NULL,
  product_name      VARCHAR(200) NOT NULL,
  variant_label     VARCHAR(120) NOT NULL,
  sku               VARCHAR(40)  CHARACTER SET ascii NOT NULL,
  hsn_code          VARCHAR(8)   CHARACTER SET ascii NOT NULL,
  unit              ENUM('PIECE','METRE','COIL','SET') NOT NULL,
  quantity          INT          NOT NULL,
  unit_price_paise  INT          NOT NULL,                  -- excluding GST, for this buyer type
  gst_rate_bp       INT          NOT NULL,
  taxable_paise     INT          NOT NULL,                  -- unit price × quantity
  cgst_paise        INT          NOT NULL DEFAULT 0,
  sgst_paise        INT          NOT NULL DEFAULT 0,
  igst_paise        INT          NOT NULL DEFAULT 0,
  total_paise       INT          NOT NULL,                  -- taxable + taxes
  returned_quantity INT          NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY ix_order_items_order (order_id),
  KEY ix_order_items_variant (variant_id),
  CONSTRAINT fk_order_items_order   FOREIGN KEY (order_id)   REFERENCES orders (id),
  CONSTRAINT fk_order_items_variant FOREIGN KEY (variant_id) REFERENCES product_variants (id),
  CONSTRAINT ck_oi_qty      CHECK (quantity > 0),
  CONSTRAINT ck_oi_returned CHECK (returned_quantity BETWEEN 0 AND quantity),
  CONSTRAINT ck_oi_math     CHECK (taxable_paise = unit_price_paise * quantity)
) ENGINE=InnoDB;

CREATE TABLE order_events (
  id               BINARY(16)   NOT NULL,
  order_id         BINARY(16)   NOT NULL,
  kind             ENUM('STATUS_CHANGE','NOTE','PAYMENT','REFUND','RETURN','DELIVERY_UPDATE') NOT NULL,
  from_status      ENUM('AWAITING_PAYMENT','PLACED','CONFIRMED','PACKED','DISPATCHED',
                        'OUT_FOR_DELIVERY','DELIVERED','CANCELLED') NULL,
  to_status        ENUM('AWAITING_PAYMENT','PLACED','CONFIRMED','PACKED','DISPATCHED',
                        'OUT_FOR_DELIVERY','DELIVERED','CANCELLED') NULL,     -- NULL for notes and payment events
  note             VARCHAR(500) NULL,
  data             JSON         NULL,                                         -- e.g. delivery details at dispatch
  visible_to_buyer BOOLEAN      NOT NULL DEFAULT TRUE,
  actor_type       ENUM('USER','STAFF','SYSTEM') NOT NULL,
  staff_id         BINARY(16)   NULL,
  user_id          BINARY(16)   NULL,
  created_at       DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_order_events_order (order_id, created_at),
  CONSTRAINT fk_order_events_order FOREIGN KEY (order_id) REFERENCES orders (id),
  CONSTRAINT fk_order_events_staff FOREIGN KEY (staff_id) REFERENCES staff (id),
  CONSTRAINT fk_order_events_user  FOREIGN KEY (user_id)  REFERENCES users (id)
) ENGINE=InnoDB;

CREATE TABLE payments (
  id                  BINARY(16)   NOT NULL,
  order_id            BINARY(16)   NOT NULL,
  provider            ENUM('RAZORPAY','MANUAL') NOT NULL,                   -- MANUAL: cash / bank transfer recorded by staff
  provider_order_id   VARCHAR(40)  CHARACTER SET ascii NULL,                -- Razorpay order_…
  provider_payment_id VARCHAR(40)  CHARACTER SET ascii NULL,                -- Razorpay pay_…
  amount_paise        INT          NOT NULL,
  status              ENUM('CREATED','CAPTURED','FAILED') NOT NULL,
  method              VARCHAR(20)  NULL,                                    -- upi, card, netbanking, cash, bank_transfer
  failure_reason      VARCHAR(300) NULL,
  captured_at         DATETIME(3)  NULL,
  recorded_by_id      BINARY(16)   NULL,                                    -- MANUAL payments
  reference           VARCHAR(80)  NULL,                                    -- UTR / receipt number for MANUAL
  created_at          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_payments_provider_order (provider_order_id),
  UNIQUE KEY uq_payments_provider_payment (provider_payment_id),
  KEY ix_payments_order (order_id),
  KEY ix_payments_status (status, created_at),
  CONSTRAINT fk_payments_order       FOREIGN KEY (order_id)       REFERENCES orders (id),
  CONSTRAINT fk_payments_recorded_by FOREIGN KEY (recorded_by_id) REFERENCES staff (id),
  CONSTRAINT ck_payments_amount CHECK (amount_paise > 0)
) ENGINE=InnoDB;

CREATE TABLE refunds (
  id                BINARY(16)   NOT NULL,
  order_id          BINARY(16)   NOT NULL,
  payment_id        BINARY(16)   NULL,
  amount_paise      INT          NOT NULL,
  gateway_refund_id VARCHAR(40)  CHARACTER SET ascii NULL,                  -- Razorpay rfnd_…
  note              VARCHAR(300) NULL,
  recorded_by_id    BINARY(16)   NOT NULL,
  created_at        DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_refunds_gateway (gateway_refund_id),
  KEY ix_refunds_order (order_id),
  CONSTRAINT fk_refunds_order       FOREIGN KEY (order_id)       REFERENCES orders (id),
  CONSTRAINT fk_refunds_payment     FOREIGN KEY (payment_id)     REFERENCES payments (id),
  CONSTRAINT fk_refunds_recorded_by FOREIGN KEY (recorded_by_id) REFERENCES staff (id),
  CONSTRAINT ck_refunds_amount CHECK (amount_paise > 0)
) ENGINE=InnoDB;

CREATE TABLE payment_webhook_events (
  id           BINARY(16)   NOT NULL,
  provider     ENUM('RAZORPAY','MANUAL') NOT NULL,
  event_id     VARCHAR(80)  CHARACTER SET ascii NOT NULL,                   -- x-razorpay-event-id
  event_type   VARCHAR(60)  CHARACTER SET ascii NOT NULL,
  payload      JSON         NOT NULL,
  received_at  DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  processed_at DATETIME(3)  NULL,
  error        VARCHAR(500) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_webhook_event (event_id),
  KEY ix_webhook_processed (processed_at)
) ENGINE=InnoDB;

CREATE TABLE invoices (
  id             BINARY(16)  NOT NULL,
  order_id       BINARY(16)  NOT NULL,
  invoice_number VARCHAR(16) CHARACTER SET ascii NOT NULL,                  -- SV/26-27/00001
  financial_year CHAR(7)     CHARACTER SET ascii NOT NULL,                  -- 2026-27
  seq_no         INT         NOT NULL,
  invoice_date   DATE        NOT NULL,
  pdf_upload_id  BINARY(16)  NULL,                                          -- filled by the cron job after rendering
  created_at     DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_invoices_order (order_id),
  UNIQUE KEY uq_invoices_number (invoice_number),
  UNIQUE KEY uq_invoices_fy_seq (financial_year, seq_no),
  UNIQUE KEY uq_invoices_pdf (pdf_upload_id),
  CONSTRAINT fk_invoices_order FOREIGN KEY (order_id)      REFERENCES orders (id),
  CONSTRAINT fk_invoices_pdf   FOREIGN KEY (pdf_upload_id) REFERENCES uploads (id)
) ENGINE=InnoDB;

CREATE TABLE document_sequences (
  seq_key    VARCHAR(40) CHARACTER SET ascii NOT NULL,                      -- INVOICE:2026-27
  next_value INT         NOT NULL DEFAULT 1,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (seq_key)
) ENGINE=InnoDB;

-- ───────────────────────── Stock and buying ─────────────────────────

CREATE TABLE vendors (
  id             BINARY(16)   NOT NULL,
  name           VARCHAR(160) NOT NULL,
  contact_person VARCHAR(120) NULL,
  mobile         CHAR(13)     CHARACTER SET ascii NULL,
  email          VARCHAR(254) NULL,
  gstin          CHAR(15)     CHARACTER SET ascii COLLATE ascii_bin NULL,
  address_line1  VARCHAR(160) NULL,
  city           VARCHAR(80)  NULL,
  state_code     CHAR(2)      CHARACTER SET ascii NULL,
  pincode        CHAR(6)      CHARACTER SET ascii NULL,
  notes          VARCHAR(500) NULL,
  is_active      BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at     DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at     DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_vendors_gstin (gstin),
  KEY ix_vendors_name (name)
) ENGINE=InnoDB;

CREATE TABLE purchases (
  id                    BINARY(16)   NOT NULL,
  purchase_number       VARCHAR(20)  CHARACTER SET ascii NOT NULL,          -- PUR-000045
  vendor_id             BINARY(16)   NOT NULL,
  vendor_invoice_number VARCHAR(40)  NOT NULL,
  vendor_invoice_date   DATE         NOT NULL,
  status                ENUM('DRAFT','RECEIVED','CANCELLED') NOT NULL DEFAULT 'DRAFT',
  subtotal_paise        INT          NOT NULL DEFAULT 0,
  tax_paise             INT          NOT NULL DEFAULT 0,
  total_paise           INT          NOT NULL DEFAULT 0,
  invoice_upload_id     BINARY(16)   NULL,
  notes                 VARCHAR(500) NULL,
  created_by_id         BINARY(16)   NOT NULL,
  received_by_id        BINARY(16)   NULL,
  received_at           DATETIME(3)  NULL,
  cancelled_at          DATETIME(3)  NULL,
  version               INT          NOT NULL DEFAULT 1,
  created_at            DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at            DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  active_invoice_number VARCHAR(40)  GENERATED ALWAYS AS (IF(status <> 'CANCELLED', vendor_invoice_number, NULL)) STORED,
  PRIMARY KEY (id),
  UNIQUE KEY uq_purchases_number (purchase_number),
  UNIQUE KEY uq_purchases_invoice_file (invoice_upload_id),
  UNIQUE KEY uq_purchases_vendor_invoice (vendor_id, active_invoice_number),  -- once per vendor, ignoring cancelled
  KEY ix_purchases_status (status, created_at),
  KEY ix_purchases_vendor (vendor_id, created_at),
  CONSTRAINT fk_purchases_vendor      FOREIGN KEY (vendor_id)         REFERENCES vendors (id),
  CONSTRAINT fk_purchases_invoice     FOREIGN KEY (invoice_upload_id) REFERENCES uploads (id),
  CONSTRAINT fk_purchases_created_by  FOREIGN KEY (created_by_id)     REFERENCES staff (id),
  CONSTRAINT fk_purchases_received_by FOREIGN KEY (received_by_id)    REFERENCES staff (id)
) ENGINE=InnoDB;

CREATE TABLE purchase_items (
  id               BINARY(16) NOT NULL,
  purchase_id      BINARY(16) NOT NULL,
  variant_id       BINARY(16) NOT NULL,
  quantity         INT        NOT NULL,
  cost_price_paise INT        NOT NULL,                                     -- per unit, excluding GST
  gst_rate_bp      INT        NOT NULL,
  taxable_paise    INT        NOT NULL,
  tax_paise        INT        NOT NULL,
  total_paise      INT        NOT NULL,
  PRIMARY KEY (id),
  KEY ix_purchase_items_purchase (purchase_id),
  KEY ix_purchase_items_variant (variant_id),
  CONSTRAINT fk_purchase_items_purchase FOREIGN KEY (purchase_id) REFERENCES purchases (id) ON DELETE CASCADE,
  CONSTRAINT fk_purchase_items_variant  FOREIGN KEY (variant_id)  REFERENCES product_variants (id),
  CONSTRAINT ck_pi_qty  CHECK (quantity > 0),
  CONSTRAINT ck_pi_cost CHECK (cost_price_paise >= 0)
) ENGINE=InnoDB;

CREATE TABLE stock_movements (
  id                BINARY(16)   NOT NULL,
  variant_id        BINARY(16)   NOT NULL,
  type              ENUM('PURCHASE_RECEIVED','ORDER_PLACED','ORDER_CANCELLED','RETURN','ADJUSTMENT') NOT NULL,
  quantity_change   INT          NOT NULL,                                   -- + in, − out; never 0
  stock_after       INT          NOT NULL,                                   -- variant stock right after this row
  adjustment_reason ENUM('DAMAGED','COUNT_CORRECTION','SAMPLE','OTHER') NULL,
  note              VARCHAR(300) NULL,
  order_id          BINARY(16)   NULL,
  purchase_id       BINARY(16)   NULL,
  staff_id          BINARY(16)   NULL,
  created_at        DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_stock_movements_variant (variant_id, created_at),
  KEY ix_stock_movements_order (order_id),
  KEY ix_stock_movements_purchase (purchase_id),
  CONSTRAINT fk_stock_movements_variant  FOREIGN KEY (variant_id)  REFERENCES product_variants (id),
  CONSTRAINT fk_stock_movements_order    FOREIGN KEY (order_id)    REFERENCES orders (id),
  CONSTRAINT fk_stock_movements_purchase FOREIGN KEY (purchase_id) REFERENCES purchases (id),
  CONSTRAINT fk_stock_movements_staff    FOREIGN KEY (staff_id)    REFERENCES staff (id),
  CONSTRAINT ck_sm_nonzero CHECK (quantity_change <> 0),
  CONSTRAINT ck_sm_after   CHECK (stock_after >= 0),
  CONSTRAINT ck_sm_reason  CHECK (type <> 'ADJUSTMENT' OR adjustment_reason IS NOT NULL)
) ENGINE=InnoDB;

-- ───────────────────────── System ─────────────────────────

CREATE TABLE audit_logs (
  id          BINARY(16)   NOT NULL,
  actor_type  ENUM('USER','STAFF','SYSTEM') NOT NULL,
  staff_id    BINARY(16)   NULL,
  user_id     BINARY(16)   NULL,
  action      VARCHAR(60)  CHARACTER SET ascii NOT NULL,      -- "variant.prices_changed"
  entity_type VARCHAR(40)  CHARACTER SET ascii NOT NULL,      -- "product_variant"
  entity_id   VARCHAR(40)  CHARACTER SET ascii NOT NULL,
  before_json JSON         NULL,                              -- only the changed fields
  after_json  JSON         NULL,
  ip          VARCHAR(45)  CHARACTER SET ascii NULL,
  user_agent  VARCHAR(300) NULL,
  request_id  VARCHAR(40)  CHARACTER SET ascii NULL,
  created_at  DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_audit_entity (entity_type, entity_id, created_at),
  KEY ix_audit_staff (staff_id, created_at),
  KEY ix_audit_created (created_at),
  CONSTRAINT fk_audit_staff FOREIGN KEY (staff_id) REFERENCES staff (id),
  CONSTRAINT fk_audit_user  FOREIGN KEY (user_id)  REFERENCES users (id)
) ENGINE=InnoDB;

CREATE TABLE notifications (
  id         BINARY(16)   NOT NULL,
  channel    ENUM('EMAIL','SMS','WHATSAPP') NOT NULL,
  template   VARCHAR(60)  CHARACTER SET ascii NOT NULL,       -- "order.dispatched"
  recipient  VARCHAR(254) NOT NULL,                           -- email or +91 mobile
  user_id    BINARY(16)   NULL,
  order_id   BINARY(16)   NULL,
  payload    JSON         NOT NULL,
  status     ENUM('QUEUED','SENT','FAILED') NOT NULL DEFAULT 'QUEUED',
  attempts   INT          NOT NULL DEFAULT 0,
  last_error VARCHAR(500) NULL,
  send_after DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  sent_at    DATETIME(3)  NULL,
  created_at DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_notifications_due (status, send_after),
  CONSTRAINT fk_notifications_user  FOREIGN KEY (user_id)  REFERENCES users (id),
  CONSTRAINT fk_notifications_order FOREIGN KEY (order_id) REFERENCES orders (id)
) ENGINE=InnoDB;

CREATE TABLE cache_revalidations (
  tag        VARCHAR(200) CHARACTER SET ascii NOT NULL,       -- "product:<id>", "categories", "settings:public"
  attempts   INT          NOT NULL DEFAULT 0,
  created_at DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (tag)
) ENGINE=InnoDB;

CREATE TABLE idempotency_keys (
  scope           VARCHAR(120) CHARACTER SET ascii NOT NULL,  -- "user:<id>:POST /store/orders"
  idem_key        VARCHAR(80)  CHARACTER SET ascii NOT NULL,  -- UUID sent by the client
  request_hash    CHAR(64)     CHARACTER SET ascii NOT NULL,  -- same key + different body = error
  response_status INT          NULL,                          -- NULL while the first request is still running
  response_body   JSON         NULL,
  created_at      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  expires_at      DATETIME(3)  NOT NULL,                      -- 24 h
  PRIMARY KEY (scope, idem_key),
  KEY ix_idempotency_expires (expires_at)
) ENGINE=InnoDB;

CREATE TABLE settings (
  setting_key   VARCHAR(60) CHARACTER SET ascii NOT NULL,
  value         JSON        NOT NULL,
  updated_by_id BINARY(16)  NULL,
  updated_at    DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (setting_key),
  CONSTRAINT fk_settings_updated_by FOREIGN KEY (updated_by_id) REFERENCES staff (id)
) ENGINE=InnoDB;

CREATE TABLE rate_limits (
  bucket         VARCHAR(190) CHARACTER SET ascii NOT NULL,   -- "otp_send:mobile:+919998320254"
  hits           INT          NOT NULL DEFAULT 0,
  window_ends_at DATETIME(3)  NOT NULL,
  PRIMARY KEY (bucket),
  KEY ix_rate_limits_window (window_ends_at)
) ENGINE=InnoDB;

CREATE TABLE job_runs (
  job_name             VARCHAR(60)  CHARACTER SET ascii NOT NULL,   -- "orders.expire-unpaid"
  last_started_at      DATETIME(3)  NULL,
  last_finished_at     DATETIME(3)  NULL,
  last_status          ENUM('OK','FAILED') NULL,
  consecutive_failures INT          NOT NULL DEFAULT 0,
  last_error           VARCHAR(500) NULL,
  PRIMARY KEY (job_name)
) ENGINE=InnoDB;

-- ───────────────────────── Append-only tables ─────────────────────────
-- Single-statement triggers (no BEGIN … END), so the migration runner can split on ';'.

CREATE TRIGGER tr_audit_logs_no_update BEFORE UPDATE ON audit_logs FOR EACH ROW
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'audit_logs is append-only';
CREATE TRIGGER tr_audit_logs_no_delete BEFORE DELETE ON audit_logs FOR EACH ROW
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'audit_logs is append-only';
CREATE TRIGGER tr_stock_movements_no_update BEFORE UPDATE ON stock_movements FOR EACH ROW
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'stock_movements is append-only';
CREATE TRIGGER tr_stock_movements_no_delete BEFORE DELETE ON stock_movements FOR EACH ROW
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'stock_movements is append-only';
```

---

## 6. Settings (`settings` table)

Each key holds one JSON object. Its shape is checked on every save by its PHP rules class in `backend/src/Validation/` (backend.md §4.12).

| Key | Shape (example values) | Who can see it |
|---|---|---|
| `company` | `{ legalName: "Siddhi Vinayak Power Solutions Pvt. Ltd.", gstin, pan, stateCode: "24", address: {...}, phone: "+919998320254", whatsapp: "+919998320254", email: "info@siddhivinayak.cloud", bank: { name, accountNumber, ifsc, branch }, logoUploadId }` | Public: name, address, phone, email. The WhatsApp number is stored for notifications only; the store shows no WhatsApp button (frontend.md §6). Bank details: invoices and CRM only. |
| `invoice` | `{ prefix: "SV", footerNote, terms }` | CRM |
| `pricing` | `{ customerDisplay: "INCL_GST", retailerDisplay: "PLUS_GST", allowedGstRatesBp: [0, 500, 1800, 4000] }` (info.md Q1; GST rates to be confirmed by the accountant) | Public: display modes |
| `delivery` | `{ flatChargePaise: 0, freeAboveTaxablePaise: 0, gstRateBp: 1800, serviceablePincodePrefixes: [] }` (empty list = all India; info.md Q4) | Public |
| `payments` | `{ onlineEnabled: true, codEnabled: false, codPincodePrefixes: ["394", "395"], paymentWindowMinutes: 30 }` (info.md Q2) | Public: enabled methods |
| `orders` | `{ buyerCanCancelUntil: "CONFIRMED", buyerCancelReasons: [...], staffCancelReasons: [...], roundTotalToRupee: true }` | Public: buyer reasons |
| `retailers` | `{ rejectReasons: ["GST certificate is not clear", "PAN does not match GSTIN", ...] }` | CRM |
| `notifications` | `{ smsEnabled: true, whatsappEnabled: false, staffAlertEmails: [] }` (info.md Q7) | CRM |

The frontend caches the public part with the `settings:public` tag (frontend.md §4.2). Every change is written to `audit_logs` and queues a `settings:public` revalidation.

---

## 7. What MySQL can't say directly, and how this schema handles it

| Need | MySQL answer used here |
|---|---|
| **"Unique, but only for some rows"** (PostgreSQL's partial index) | A `STORED` generated column that is `NULL` for the rows to ignore, plus a normal unique index. A unique index allows any number of `NULL`s. Three places: `retailer_documents.active_kind` (one active document per kind), `addresses.default_flag` (one default per user) and `purchases.active_invoice_number` (one live purchase per vendor invoice). |
| **Sequences** | `order_number_seq` and `purchase_number_seq` (one AUTO_INCREMENT row per number; gaps are fine). The invoice number uses a locked `document_sequences` row, because it must have no gaps. |
| **Append-only tables** | Triggers on `audit_logs` and `stock_movements` refuse every UPDATE and DELETE, for every database user. The app user also has no `DROP` right, so it can't `TRUNCATE` them (TRUNCATE skips triggers). |
| **`UPDATE … RETURNING`** | Doesn't exist. Update with a condition, check `rowCount()`, then read the row again inside the same transaction; the row is already locked by the update (§8). |
| **Trigram search** | A `FULLTEXT` index on `products.search_text`, searched in boolean mode with a `*` after each word, plus a `LIKE 'prefix%'` match on SKU and model number. Set `innodb_ft_min_token_size = 2` in the MySQL config **before** the index is built, so 2-character words such as "70" are indexed. There is no typo tolerance in v1. |
| **Spec filters on JSON** | Not used. Options are rows in `variant_options` with an index on `(name, value, variant_id)`, so filters and facet counts are plain `JOIN`s and `GROUP BY`s. |
| **CHECK constraints** | Supported from MySQL 8.0.16. A CHECK can't use a column that has a foreign-key `CASCADE` or `SET NULL` action, so the schema keeps CHECKs off those columns. |

**Rules for writing migrations** (the runner splits each file on `;` at the end of a line):
- don't use `DELIMITER` or `BEGIN … END` blocks; keep triggers to one statement, like the four in §5;
- name constraints `ck_<table>_<rule>`, unique keys `uq_…`, plain indexes `ix_…`, foreign keys `fk_…` and triggers `tr_…`, so they're easy to find. CHECK names must be unique across the whole database in MySQL.

### 7.1 Database users

| DB user | Rights | Used by |
|---|---|---|
| `sv_owner` | All rights on `sv_store` (creates tables, indexes, triggers) | `php bin/migrate.php` during a release only |
| `sv_app` | `SELECT, INSERT, UPDATE, DELETE` on each app table, **except** `audit_logs` and `stock_movements`, which get `SELECT, INSERT` only | The PHP API and the cron jobs |
| `sv_backup` | `SELECT, SHOW VIEW, TRIGGER, LOCK TABLES` | Nightly backups, ad-hoc reports |

MySQL can't remove one table from a database-wide grant, so `sv_app` is granted **table by table**. `php bin/grants.php` prints the `GRANT` statements from the live table list. Run it after every migration that adds a table:

```sql
CREATE USER 'sv_app'@'localhost' IDENTIFIED BY '<from the server .env>';
GRANT SELECT, INSERT, UPDATE, DELETE ON sv_store.orders TO 'sv_app'@'localhost';
-- … one line per table, printed by bin/grants.php …
GRANT SELECT, INSERT ON sv_store.audit_logs      TO 'sv_app'@'localhost';
GRANT SELECT, INSERT ON sv_store.stock_movements TO 'sv_app'@'localhost';
```

All three users connect from `localhost` only. MySQL listens on `127.0.0.1` and is never open to the internet. With binary logging on (the MySQL 8.4 default), creating triggers may need `log_bin_trust_function_creators = 1` in the server config.

The triggers stop changes to the two ledgers even from `sv_owner`. The grants are a second layer.

---

## 8. Transactions and locking

Each of these happens in **one transaction**, through `Db::transaction(function (Db $tx) { … })` at READ COMMITTED (§1.1). If any step throws, everything rolls back and nothing is saved. The step-by-step logic is in [backend.md §7](backend.md).

| Operation | Locking rule |
|---|---|
| **Place order** | For each line, sorted by variant ID to avoid deadlocks: `UPDATE product_variants SET stock_on_hand = stock_on_hand - :qty, version = version + 1 WHERE id = :id AND is_active = 1 AND stock_on_hand >= :qty`. **`rowCount()` of 0 = out of stock → roll back.** Then `SELECT stock_on_hand FROM product_variants WHERE id = :id` gives `stock_after` (the row is already locked by the update). The order number, order, items, stock movements, order event, notification rows and the cart clear-out are written in the same transaction. |
| **Cancel order** | `SELECT … FROM orders WHERE id = :id FOR UPDATE`, check the status can be cancelled, add stock back per line with `ORDER_CANCELLED` movements, write the event and notifications. |
| **Expire unpaid order** | Same as cancel, with `AND status = 'AWAITING_PAYMENT' AND payment_due_by < UTC_TIMESTAMP(3)` in the locked select. |
| **Payment captured** | Lock the order. Move it from `AWAITING_PAYMENT` to `PLACED` only if it is still awaiting payment; otherwise record the payment and flag a refund (backend.md §7.5). |
| **Dispatch** | Lock the order. `INSERT IGNORE` the `document_sequences` row for the current financial year (so it exists), then `SELECT next_value … FOR UPDATE`, take it, increment it, insert the `invoices` row, update the order, write the event and notifications. |
| **Stock adjustment** | `UPDATE product_variants SET stock_on_hand = stock_on_hand + :change WHERE id = :id AND stock_on_hand + :change >= 0`. 0 rows → refuse. Then read `stock_after`, write the movement row and the audit log. |
| **Receive purchase** | `SELECT … FROM purchases WHERE id = :id AND status = 'DRAFT' FOR UPDATE` (no row = already received or cancelled). Then per item: stock up, `cost_price_paise` updated, movement row. Then mark it received and write the audit log. |
| **Approve / reject / suspend retailer** | Lock the retailer profile; check the allowed transition; update it; review event + audit log + notification. Suspension also revokes all the user's sessions in the same transaction. |
| **Product / variant edit** | Optimistic: `UPDATE … SET …, version = version + 1 WHERE id = :id AND version = :expected`. 0 rows → `409 VERSION_CONFLICT`. |
| **Order status step** | `UPDATE orders SET status = :to … WHERE id = :id AND status = :from` stops double clicks and two staff members moving the same order. |

**Deadlocks and lock waits:**
- **Deadlock** (MySQL error 1213): InnoDB has already rolled the whole transaction back. `Db::transaction()` runs the closure again, at most 2 more times. This is safe only because closures do nothing outside the database: no HTTP calls and no file writes. Those happen after commit.
- **Lock wait timeout** (error 1205, after 10 s): no retry. The API answers "Please try again".

---

## 9. Indexes for the main screens

| Screen / query | Served by |
|---|---|
| Store listing by category or brand, published only | `products (category_id, is_published)`, `products (brand_id, is_published)` |
| Spec filters (e.g. Wattage = 70 W) and their counts | `variant_options (name, value, variant_id)` |
| Search box and suggestions | FULLTEXT `products (search_text)` plus `product_variants.sku` (unique index, for `LIKE 'prefix%'`) |
| Home featured products | `products (is_featured, is_published)` |
| My orders | `orders (user_id, created_at)` |
| CRM orders by status / date | `orders (status, created_at)` |
| Unpaid orders to expire | `orders (status, payment_due_by)` |
| Retailer queue (Pending first) | `retailer_profiles (status, submitted_at)` |
| Stock history of a variant | `stock_movements (variant_id, created_at)` |
| Low-stock list | A full scan of `product_variants` is fine at this size (< 50k rows). If it grows, add a generated column `is_low_stock` (`stock_on_hand <= low_stock_level`) with an index. |
| Activity feed for one record | `audit_logs (entity_type, entity_id, created_at)` |
| Outbox (cron) | `notifications (status, send_after)` |
| Cleanup jobs | `uploads (status, expires_at)`, `*_sessions (expires_at)`, `idempotency_keys (expires_at)`, `rate_limits (window_ends_at)` |

Check a slow query with `EXPLAIN` before adding an index. Every list endpoint is paged (backend.md §4.3), so no screen reads a whole table.

---

## 10. Seed data (`php bin/seed.php`)

Run once per environment. It is safe to run again: every insert is an upsert (`INSERT … ON DUPLICATE KEY UPDATE`).

1. **Permissions**, from `backend/src/Rbac/Permissions.php`:

   | Key | Label (shown in the role editor) |
   |---|---|
   | `dashboard.view` | See the dashboard |
   | `catalog.view` | View products and stock |
   | `catalog.edit` | Add and edit products, categories and brands; show or hide on the website |
   | `prices.edit` | Change customer and retailer prices |
   | `cost_price.view` | See cost prices |
   | `stock.adjust` | Make manual stock adjustments |
   | `purchases.view` | View vendors and purchases |
   | `purchases.manage` | Add vendors; create and receive purchases |
   | `orders.view` | View orders |
   | `orders.update_status` | Move orders to the next step and add delivery details |
   | `orders.cancel` | Cancel orders |
   | `payments.record` | Record payments received and refunds |
   | `customers.view` | View customers, retailers and their documents |
   | `retailers.approve` | Approve, reject and suspend retailers |
   | `activity.view` | View the activity log |
   | `staff.manage` | Manage staff and roles |
   | `settings.manage` | Change settings |

2. **Roles** (from the matrix in [info.md §6](info.md)):

   | Role | Permissions |
   |---|---|
   | Owner (`is_system`) | all 17 |
   | Manager | all except `staff.manage`, `settings.manage` |
   | Sales / Orders | `dashboard.view`, `catalog.view`, `orders.view`, `orders.update_status`, `orders.cancel`, `customers.view` |
   | Store / Inventory | `dashboard.view`, `catalog.view`, `catalog.edit`, `stock.adjust`, `purchases.view`, `purchases.manage`, `orders.view`, `orders.update_status` |
   | Accounts | `dashboard.view`, `catalog.view`, `cost_price.view`, `purchases.view`, `orders.view`, `payments.record`, `customers.view` |

3. **First Owner** from `SEED_OWNER_EMAIL` and `SEED_OWNER_NAME`. A random temporary password is printed once, and `must_change_password` is `1`.
4. **Settings** with the defaults in §6 and the company details from info.md §1.
5. **Document sequence** for the current financial year (`INVOICE:2026-27`, `next_value: 1`).
6. **Starter categories** (from the Instagram analysis in info.md §1.1). The client can change them later.
   - Wires & Cables
   - Lighting: Street lights, Flood lights, Sensors
   - Fans & Ventilation: Air circulators, Exhaust fans
   - Cooling: Air coolers
   - Panels & Distribution
7. **Starter brands:** Finolex, Polycab, Crompton, Philips, Schneider Electric, Almonard, Bharat Bijlee, Yaskawa, 3M, Secure and Siddhi Vinayak (the client confirms the list, info.md Q11).

`php bin/seed-demo.php` (development and E2E tests only; it refuses to run when `APP_ENV=production`) adds:
- the sample products the frontend uses today (`frontend/src/server/catalog/sample-data.ts`), including the two quote-only panels;
- one customer, one approved retailer and one pending retailer;
- one staff member per role.

---

## 11. Keeping and removing data

| Data | Keep for | Then |
|---|---|---|
| Orders, order items, invoices, payments, refunds, purchases, stock movements | **At least 8 years.** GST records must be kept about 6 years after the annual return due date; confirm with the accountant. | Archive; never delete in the app |
| Audit log | 8 years (same as the records it explains) | Archive |
| Retailer documents | While the account exists, plus the period the accountant advises | Delete the file, keep the metadata row with `status = DELETED` |
| Sessions | Until 30 days after expiry or revocation | Delete (daily cron job) |
| OTP challenges | 7 days | Delete (daily cron job) |
| Idempotency keys, rate-limit buckets | 24 hours / once the window has passed | Delete (daily cron job) |
| TEMP uploads | 24 hours | Delete the file and row (hourly cron job) |
| Notifications (outbox) | 90 days | Delete (daily cron job) |
| Webhook events | 2 years | Delete |

**Personal data (India DPDP Act):** the data kept is only what the flows need. If a buyer asks to delete their account:
- the user row is anonymised: the name is replaced, `mobile` and `email` are set to `NULL`, `anonymised_at` is set, and sessions, addresses and the cart are removed;
- orders and invoices are kept, because the law requires them.

---

## 12. Backups and restore

- **Nightly `mysqldump`** from cron, as `sv_backup`:
  - run it as `mysqldump --single-transaction --quick --triggers --no-tablespaces sv_store`;
  - compress it, then encrypt it with `gpg --symmetric` (the passphrase is kept outside the server);
  - copy it to a **separate** account or provider from the server (e.g. with `rclone`).
- **Files:** the database holds only file metadata, so the `backend/storage/` folder (retailer documents, invoices, product photos) is copied off the server every night as well, also encrypted.
- **Keep:** 7 daily, 4 weekly and 12 monthly copies.
- **Restore test** once a month, and **before launch**, into a scratch database on another machine. Check that the row counts and the latest order match.
- **Point-in-time recovery:** MySQL 8.4 keeps a binary log by default. Once the store takes regular orders, set `binlog_expire_logs_seconds` to 7 days and copy the binary logs off the server every hour. A crash can then be recovered to the minute.

---

## 13. Rules for changing the schema

1. **Add a new numbered file**, `backend/database/migrations/NNNN_short_name.sql`. Never edit a file that has run anywhere: `bin/migrate.php` stores each file's SHA-256 and refuses to run if an applied file has changed.
2. **One change per file.** MySQL commits each `CREATE`, `ALTER` and `DROP` on its own, so a file can't be rolled back halfway. Keep files small, and run each migration on a copy of the production data (restored from a backup) before the release.
3. **Destructive changes** (drop or rename a column) take two releases: first stop using the column, then drop it.
4. **New `NOT NULL` columns** need a default or a backfill step in the same file.
5. **Large tables:** use `ALTER TABLE … ALGORITHM=INSTANT` or `INPLACE` where MySQL allows it, so the table isn't locked during the release.
6. **Permissions:** update the seed when new permissions are added. Existing roles don't get new permissions automatically; the Owner decides. Re-run `php bin/grants.php` if a table was added.
