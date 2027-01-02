# Database — Siddhi Vinayak Power Solutions Store + CRM

The data model for the store and the CRM. Built from [info.md](info.md) (business rules) and [frontend.md](frontend.md) (screens and data each screen needs). [backend.md](backend.md) explains how the PHP API reads and writes this data.

Last updated: 2 Jan 2027.

---

## 1. Decisions

The website and CRM PHP backends share one database per environment and one numbered migration history. Use MySQL or compatible MariaDB for development, tests and production. SQLite is prohibited. The [integration prompt](storefront-integration-prompt.md) describes the cutover from disposable storefront data and the [catalogue guide](instagram-catalogue.md) identifies proposed schema changes.

| Topic | Decision |
|---|---|
| Database | **MySQL 8.0+ or MariaDB 10.6+**, InnoDB, `utf8mb4`, managed in phpMyAdmin. The live server runs **MySQL 5.7.44** (seen 2-1-2027). It ignores every CHECK rule and shows no triggers, so there only the PHP code protects the data: ask the host for MySQL 8 or MariaDB. Migrations 001 to 007 are on it. The SQL must run on both, since XAMPP ships MariaDB: the migrations, the demo data and the tests pass on MariaDB 10.11 and on MySQL 8.0.46. |
| Access from PHP | PDO with prepared statements; no ORM |
| Migrations | Numbered `.sql` files in `backend/database/migrations`, tracked in `schema_migrations` (§13) |
| IDs | UUID v7 in `CHAR(36)`, made in PHP before the insert: sortable by time and not guessable. Human-facing numbers are separate (§2.3). |
| Table names | `snake_case`, plural (`product_variants`), always typed in lower case: table names are case-sensitive on Bluehost (Linux) but not in XAMPP on Windows |
| Column names | camelCase (`stockOnHand`). Reserved words such as `key` and `to` go in backticks. |
| Money | **Whole paise in a signed `INT`** (₹1,180.00 = `118000`). Never `float`, never `decimal` in app code. A 32-bit integer holds up to ₹2.14 crore per value, which is above any single price or order here; the API rejects anything larger. Prices of variants (customer, retailer, cost, MRP) are kept **without GST**. |
| GST rates | Basis points in `INT` (18% = `1800`) |
| Quantities | Whole numbers (`INT`) in the product's unit (piece, metre, coil, set) |
| Time | `DATETIME(6)`, always UTC, shown in IST by the frontend. PHP sets every connection to UTC, because the server's own time zone may differ. Calendar-only values (invoice date, expected delivery) use `DATE`. |
| Mobile numbers | `+91XXXXXXXXXX` (13 characters), unique per account |
| Emails | Stored lower-case, unique per account |
| State | 2-digit GST state code (`"24"` = Gujarat), checked by the PHP API against its list; the frontend keeps a copy for its forms |
| Deleting | Business records (orders, purchases, stock movements, invoices, audit log) are **never deleted**. Products, variants, vendors and staff are archived or deactivated instead. |
| Copies on orders | Order lines copy name, SKU, HSN, price, GST rate and tax amounts, and orders copy the address and GSTIN, so old orders never change when the catalogue does. |

---

## 2. Overview

### 2.1 Areas and tables

| Area | Tables |
|---|---|
| Store accounts | `users`, `retailer_profiles`, `retailer_documents`, `retailer_review_events`, `addresses`, `user_sessions`, `otp_challenges` |
| Files | `uploads` |
| Catalogue | `categories`, `brands`, `products`, `product_images`, `product_specs`, `product_variants`, `product_sources`, `slug_redirects` |
| Cart | `carts`, `cart_items` (guest carts live in the browser only; see frontend.md §11.3) |
| Orders and money | `orders`, `order_items`, `order_events`, `payments`, `refunds`, `payment_webhook_events`, `invoices`, `document_sequences` |
| Stock and buying | `stock_movements`, `vendors`, `purchases`, `purchase_items` |
| Enquiries from the website | `enquiries`, `enquiry_events` |
| Staff and access | `staff`, `staff_sessions`, `roles`, `permissions`, `role_permissions` |
| System | `audit_logs`, `notifications`, `idempotency_keys`, `settings`, `rate_limits`, `schema_migrations` |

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
  PRODUCTS ||--|{ PRODUCT_VARIANTS : "sold as"
  PRODUCTS ||--o{ PRODUCT_IMAGES : shows
  PRODUCTS ||--o{ PRODUCT_SPECS : describes
  PRODUCTS ||--o| PRODUCT_SOURCES : "imported from"
  STAFF ||--o{ PRODUCT_SOURCES : confirmed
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

| Number | Format | Source | Gaps allowed? |
|---|---|---|---|
| Order | `SV-000123` | `document_sequences` row `ORDER`, taken with a row lock | Yes |
| Purchase | `PUR-000045` | `document_sequences` row `PURCHASE`, taken with a row lock | Yes |
| Enquiry | `ENQ-000012` | `document_sequences` row `ENQUIRY`, taken with a row lock | Yes |
| GST invoice | `SV/26-27/00001` (≤ 16 characters, as GST rules require) | `document_sequences` row per financial year (April–March, IST), taken with a row lock | **No.** Invoice numbers must be continuous within a financial year. |

---

## 3. Enums

| Enum | Values |
|---|---|
| `UserType` | `CUSTOMER`, `RETAILER` |
| `AccountStatus` | `ACTIVE`, `DISABLED` |
| `RetailerStatus` | `PENDING`, `APPROVED`, `REJECTED`, `SUSPENDED` |
| `BusinessType` | `RETAIL_SHOP`, `ELECTRICAL_CONTRACTOR`, `PANEL_BUILDER`, `OTHER` |
| `RetailerDocumentKind` | `GST_CERTIFICATE`, `PAN_CARD`, `SHOP_PHOTO`, `UDYAM_OR_LICENCE` |
| `SessionScope` | `FULL` (normal login), `RETAILER_APPLICATION` (pending/rejected retailer: may only view and re-submit the application) |
| `OtpPurpose` | `SIGNUP`, `PASSWORD_RESET` |
| `UploadPurpose` | `RETAILER_DOCUMENT`, `PRODUCT_IMAGE`, `PRODUCT_DATASHEET`, `CATEGORY_IMAGE`, `BRAND_LOGO`, `PURCHASE_INVOICE`, `DELIVERY_PROOF`, `INVOICE_PDF`, `COMPANY_LOGO` |
| `UploadStatus` | `TEMP` (uploaded, not yet linked), `ATTACHED`, `DELETED` |
| `ProductUnit` | `PIECE`, `METRE`, `COIL`, `SET` |
| `SellingMode` | `BUY_ONLINE`, `REQUEST_QUOTE` (no price on the website; buyers send an enquiry) |
| `EnquiryKind` | `MESSAGE` (contact form), `QUOTE` (about a product) |
| `EnquiryStatus` | `NEW`, `IN_PROGRESS`, `QUOTED`, `WON`, `CLOSED` |
| `SlugEntity` | `PRODUCT`, `CATEGORY`, `BRAND` |
| `StockMovementType` | `PURCHASE_RECEIVED`, `ORDER_PLACED`, `ORDER_CANCELLED`, `RETURN`, `ADJUSTMENT` |
| `AdjustmentReason` | `DAMAGED`, `COUNT_CORRECTION`, `SAMPLE`, `OTHER` |
| `PurchaseStatus` | `DRAFT`, `RECEIVED`, `CANCELLED` |
| `OrderStatus` | `AWAITING_PAYMENT`, `PLACED`, `CONFIRMED`, `PACKED`, `DISPATCHED`, `OUT_FOR_DELIVERY`, `DELIVERED`, `CANCELLED` |
| `PaymentMethod` | `ONLINE`, `COD`, `ON_CONFIRMATION` (an order of the website: staff agree with the buyer how it is paid) |
| `OrderPaymentStatus` | `UNPAID`, `PAID`, `REFUND_PENDING`, `REFUNDED` |
| `PaymentProvider` | `RAZORPAY`, `MANUAL` (COD cash or bank transfer recorded by staff) |
| `PaymentStatus` | `CREATED`, `CAPTURED`, `FAILED` |
| `DeliveryMethod` | `OWN_VEHICLE`, `COURIER`, `TRANSPORT` |
| `TaxType` | `INTRA_STATE` (CGST + SGST), `INTER_STATE` (IGST) |
| `ActorType` | `USER`, `STAFF`, `SYSTEM` |
| `StaffStatus` | `ACTIVE`, `DEACTIVATED` |
| `NotificationChannel` | `EMAIL`, `SMS`, `WHATSAPP` |
| `NotificationStatus` | `QUEUED`, `SENT`, `FAILED` |

---

## 4. Tables in plain words

These are the rules that matter most. The exact columns are in the SQL in §5.

**users:** customers and retailers.
- `type` never changes after sign-up.
- Login needs `status = ACTIVE`. Retailers also need `retailer_profiles.status = APPROVED` for a `FULL` session.

**retailer_profiles:** one per retailer user.
- `gstin` is unique across all retailers (one GSTIN, one account).
- `pan` must equal characters 3–12 of `gstin` (checked in the API and by a database CHECK).
- `status` follows info.md §3.2.
- Every status change also writes a `retailer_review_events` row and an `audit_logs` row.

**retailer_documents:** links uploads to a retailer.
- On re-submission the old document of the same kind gets `supersededAt`, and the new one becomes active.
- Only one active document per kind (unique index on a generated column, §7).

**addresses:** a user's saved delivery addresses. At most one default per user (unique index on a generated column, §7).

**user_sessions / staff_sessions:** server-side sessions.
- Only the SHA-256 hash of the cookie token is stored.
- Staff and store sessions are separate tables with separate cookies.

**otp_challenges:** one row per OTP sent.
- The code is stored as an HMAC.
- After a correct code, a one-time **verification token** (hashed) is issued. Sign-up and password reset must show it. Sign-up uploads hang off this row until the account exists.

**uploads:** every file anyone uploads.
- `isPrivate = true` for retailer documents, vendor invoices, delivery proofs and invoice PDFs. These are closed to the web, and PHP sends them only after checking the login and permission. Public files go to `public_html/media/`, where PHP can't run.
- `TEMP` files that are never attached are deleted after `expiresAt` (24 h).

**categories:** two levels at most (enforced by the API). `slug` is unique, `name` is not. Deleted only when no product, archived or not, and no subcategory uses it.

**brands:** `name` and `slug` are unique. Retired with `isActive`, never deleted. The CRM has no page for them since 1 Jan 2027 (backend.md §8.8). The table and its rows stay: products, the website and the activity log use them.

**products:** the item a buyer sees.
- `isPublished` is the "Show on website" switch; it can be true only if the product has at least one image, at least one active variant, and both prices on every active variant (checked by the API before publishing).
- `archivedAt` hides the product everywhere without deleting it.
- `searchText` is rebuilt by the API on every save, and when its category is renamed or moved: name, brand, model, category and the category above it, SKUs and variant labels, lower-cased. Search uses a FULLTEXT index plus `LIKE`, so part of a model number is found. Typing mistakes are not corrected.
- `version` increases on every save; edits must send the version they loaded (optimistic locking, frontend.md §7.4).
- HSN code and GST rate live on the product and apply to all its variants (info.md §5.2).

**product_variants:** what is actually bought and stocked.
- `options` is JSON such as `{"Wattage": "70 W", "Colour temperature": "5700 K"}`. It drives the variant picker and the spec filters on listings.
- `stockOnHand` is the current stock. It changes **only** together with a `stock_movements` row, in the same transaction.
- **Prices can be empty until set.** Store staff can add variants without `prices.edit`, so the customer and retailer prices may be empty until a manager sets them. An unpriced variant can't be bought or published.
- CHECKs:
  - the customer and retailer prices are set together (both empty or both set);
  - when set, both are above 0;
  - the retailer price is less than or equal to the customer price;
  - the MRP, when set, is at least the customer price;
  - stock is never below 0.

**product_images:** ordered photos. `variantId` is set when a photo belongs to one variant only (frontend.md §6.3).

**product_specs:** free name/value rows in display order.

**product_sources:** the Instagram post behind a product that `import-instagram.php` added, with the day and the staff member who confirmed its facts ([instagram-catalogue.md](instagram-catalogue.md)).
- `sourceKey` is unique, and the row stays when the product is edited or archived. So running the import again never adds or changes a product twice.
- Only staff may see it. The website's database user has no right on this table, and products that staff type in themselves have no row.

**slug_redirects:** old slugs kept after a rename, so old links redirect with a 308.

**carts / cart_items:** one server cart per logged-in user.
- Prices are worked out when the cart is read. The only price kept is `seenUnitPricePaise`, the price the buyer last saw, used to show "Price updated" (frontend.md §6.5). It is never used for charging.
- One row per variant in a cart.

**orders:**
- **Copies at order time:** buyer type, delivery address, invoice GSTIN, tax type and every total.
- **Current delivery details** (carrier, tracking/LR number, vehicle, e-way bill number, expected date) sit on the order; the full history is in `order_events`.
- `paymentDueBy` is set while the order is `AWAITING_PAYMENT`.
- Each lifecycle timestamp (`placedAt`, `confirmedAt` …) is set once when that step happens.

**order_items:** an exact copy of what was sold and at what price and tax.

**order_events:** the order timeline.
- One row per status change, plus staff notes and payment/refund events.
- `visibleToBuyer` decides what appears on the buyer's tracking page.

**payments:** one row per Razorpay order attempt, or per manual payment recorded by staff.
- A captured payment is unique per `providerPaymentId`.

**refunds:** in v1, refunds made in the Razorpay dashboard and recorded by staff, with the gateway refund ID.

**payment_webhook_events:** every Razorpay webhook, unique by the event ID, so a repeated delivery is processed only once.

**invoices:** one GST invoice per order, created when the order is dispatched. The PDF is made on the first download, so `companySnapshot` keeps the company's name, address, GSTIN and bank details as they were at dispatch. The number comes from `document_sequences` (gapless, per financial year).

**document_sequences:** `key` is `ORDER`, `PURCHASE` or `INVOICE:2026-27`, with the next value. The row is locked with `SELECT … FOR UPDATE` inside the transaction that uses the number. A missing row for a new financial year is created first.

**stock_movements:** the stock ledger, append-only (triggers refuse UPDATE and DELETE).
- `quantityChange` is signed.
- `stockAfter` is the variant stock right after this movement, so history is readable without sums.
- Each row links to the order, purchase or staff member that caused it.

**vendors:** companies stock is bought from. `gstin` is unique when present.

**purchases / purchase_items:** stock purchase entries.
- A `vendorInvoiceNumber` can appear only once per vendor among non-cancelled purchases (unique index on a generated column, §7).
- A received purchase is locked.
- The lines have no order column: their IDs are given out in the order they were typed.

**staff / roles / permissions / role_permissions:** RBAC.
- `permissions` is seeded from the backend's permission list and never edited in the UI.
- `roles.version` increases on every save (optimistic locking).
- `roles.isSystem = true` marks the Owner role, which can't be edited or deleted.

**enquiries:** messages and quote requests from the website.
- The website only adds rows. Staff change the status and who it is given to; what the visitor wrote stays.
- `productName`, `variantLabel`, `sku` and `unit` are copies from the moment of asking, so later edits to the product don't change them. An enquiry never moves stock.
- `enquiry_events` holds each change of status and each note, with who made it. Notes stay out of `audit_logs`.

**audit_logs:** append-only history of sensitive actions (who, what, before/after, when). Triggers refuse every UPDATE and DELETE (§7). Don't put buyers' names, mobiles or emails in `before`/`after`, because they could never be removed. The audit writer strips credential fields from nested snapshots before comparing them. Pass only the business fields needed for the event.

**notifications:** an outbox.
- Rows are written in the same transaction as the business change (e.g. order dispatched).
- PHP tries to send them right after the commit, and a cron script retries the rest every 15 minutes. Whoever sends first claims the row (§8), so two runs don't send the same message. If PHP stops between sending and recording it, that one message can go out twice, but none is lost.

**idempotency_keys:** stores the response of POSTs that carry an `Idempotency-Key`, so a retried request returns the first result instead of acting twice. Kept for 24 h.

**settings:** key → JSON value (§6).

---

## 5. Tables (SQL)

File `backend/database/migrations/001_tables.sql`. Loaded without errors on MariaDB 10.11 (XAMPP) on 26 Dec 2026; not yet tried on Bluehost.

- PHP fills in `id`, `options` (`{}` when empty, never `[]`) and `searchText`; they have no default.
- `users.mobile` may be empty only for a deleted, anonymised account (§11).
- `gstin` and `pan` on `retailer_profiles` compare case-sensitively, so lower case is refused.
- MySQL returns `SUM()` as text and booleans as 0/1. PHP casts both before sending JSON.

```sql
SET time_zone = '+00:00';

CREATE TABLE `users` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `type` ENUM('CUSTOMER', 'RETAILER') NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `mobile` VARCHAR(13) NULL,
    `mobileVerifiedAt` DATETIME(6) NULL,
    `email` VARCHAR(254) NOT NULL,
    `emailVerifiedAt` DATETIME(6) NULL,
    `passwordHash` VARCHAR(255) NOT NULL,
    `passwordChangedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `status` ENUM('ACTIVE', 'DISABLED') NOT NULL DEFAULT 'ACTIVE',
    `failedLoginCount` INTEGER NOT NULL DEFAULT 0,
    `lockedUntil` DATETIME(6) NULL,
    `lastLoginAt` DATETIME(6) NULL,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),

    UNIQUE INDEX `users_mobile_key`(`mobile`),
    UNIQUE INDEX `users_email_key`(`email`),
    INDEX `users_type_createdAt_idx`(`type`, `createdAt`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `retailer_profiles` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `userId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `businessName` VARCHAR(160) NOT NULL,
    `businessType` ENUM('RETAIL_SHOP', 'ELECTRICAL_CONTRACTOR', 'PANEL_BUILDER', 'OTHER') NOT NULL,
    `gstin` CHAR(15) COLLATE utf8mb4_bin NOT NULL,
    `pan` CHAR(10) COLLATE utf8mb4_bin NOT NULL,
    `addressLine1` VARCHAR(160) NOT NULL,
    `addressLine2` VARCHAR(160) NULL,
    `city` VARCHAR(80) NOT NULL,
    `stateCode` CHAR(2) NOT NULL,
    `pincode` CHAR(6) NOT NULL,
    `status` ENUM('PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED') NOT NULL DEFAULT 'PENDING',
    `rejectionReason` VARCHAR(500) NULL,
    `submittedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `submissionCount` INTEGER NOT NULL DEFAULT 1,
    `reviewedAt` DATETIME(6) NULL,
    `reviewedById` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),

    UNIQUE INDEX `retailer_profiles_userId_key`(`userId`),
    UNIQUE INDEX `retailer_profiles_gstin_key`(`gstin`),
    INDEX `retailer_profiles_status_submittedAt_idx`(`status`, `submittedAt`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `retailer_documents` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `retailerProfileId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `kind` ENUM('GST_CERTIFICATE', 'PAN_CARD', 'SHOP_PHOTO', 'UDYAM_OR_LICENCE') NOT NULL,
    `uploadId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `supersededAt` DATETIME(6) NULL,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    UNIQUE INDEX `retailer_documents_uploadId_key`(`uploadId`),
    INDEX `retailer_documents_retailerProfileId_kind_idx`(`retailerProfileId`, `kind`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `retailer_review_events` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `retailerProfileId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `fromStatus` ENUM('PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED') NULL,
    `toStatus` ENUM('PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED') NOT NULL,
    `reason` VARCHAR(500) NULL,
    `staffId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    INDEX `retailer_review_events_retailerProfileId_createdAt_idx`(`retailerProfileId`, `createdAt`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `addresses` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `userId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `label` VARCHAR(40) NULL,
    `contactName` VARCHAR(120) NOT NULL,
    `mobile` VARCHAR(13) NOT NULL,
    `line1` VARCHAR(160) NOT NULL,
    `line2` VARCHAR(160) NULL,
    `landmark` VARCHAR(120) NULL,
    `city` VARCHAR(80) NOT NULL,
    `stateCode` CHAR(2) NOT NULL,
    `pincode` CHAR(6) NOT NULL,
    `isDefault` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),

    INDEX `addresses_userId_idx`(`userId`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `user_sessions` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `userId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `scope` ENUM('FULL', 'RETAILER_APPLICATION') NOT NULL DEFAULT 'FULL',
    `tokenHash` CHAR(64) NOT NULL,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `lastSeenAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `expiresAt` DATETIME(6) NOT NULL,
    `revokedAt` DATETIME(6) NULL,
    `ip` VARCHAR(45) NULL,
    `userAgent` VARCHAR(300) NULL,

    UNIQUE INDEX `user_sessions_tokenHash_key`(`tokenHash`),
    INDEX `user_sessions_userId_revokedAt_idx`(`userId`, `revokedAt`),
    INDEX `user_sessions_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `otp_challenges` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `mobile` VARCHAR(13) NOT NULL,
    `purpose` ENUM('SIGNUP', 'PASSWORD_RESET') NOT NULL,
    `codeHash` CHAR(64) NOT NULL,
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `expiresAt` DATETIME(6) NOT NULL,
    `verifiedAt` DATETIME(6) NULL,
    `verificationTokenHash` CHAR(64) NULL,
    `tokenExpiresAt` DATETIME(6) NULL,
    `tokenUsedAt` DATETIME(6) NULL,
    `ip` VARCHAR(45) NULL,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    UNIQUE INDEX `otp_challenges_verificationTokenHash_key`(`verificationTokenHash`),
    INDEX `otp_challenges_mobile_purpose_createdAt_idx`(`mobile`, `purpose`, `createdAt`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `uploads` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `purpose` ENUM('RETAILER_DOCUMENT', 'PRODUCT_IMAGE', 'PRODUCT_DATASHEET', 'CATEGORY_IMAGE', 'BRAND_LOGO', 'PURCHASE_INVOICE', 'DELIVERY_PROOF', 'INVOICE_PDF', 'COMPANY_LOGO') NOT NULL,
    `status` ENUM('TEMP', 'ATTACHED', 'DELETED') NOT NULL DEFAULT 'TEMP',
    `isPrivate` BOOLEAN NOT NULL,
    `storageKey` VARCHAR(300) NOT NULL,
    `originalName` VARCHAR(200) NOT NULL,
    `mimeType` VARCHAR(100) NOT NULL,
    `sizeBytes` INTEGER NOT NULL,
    `sha256` CHAR(64) NOT NULL,
    `width` INTEGER NULL,
    `height` INTEGER NULL,
    `uploadedByStaffId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `uploadedByUserId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `otpChallengeId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `expiresAt` DATETIME(6) NULL,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    UNIQUE INDEX `uploads_storageKey_key`(`storageKey`),
    INDEX `uploads_status_expiresAt_idx`(`status`, `expiresAt`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `categories` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `parentId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `name` VARCHAR(80) NOT NULL,
    `slug` VARCHAR(100) NOT NULL,
    `description` VARCHAR(500) NULL,
    `imageUploadId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),

    UNIQUE INDEX `categories_slug_key`(`slug`),
    UNIQUE INDEX `categories_imageUploadId_key`(`imageUploadId`),
    INDEX `categories_parentId_sortOrder_idx`(`parentId`, `sortOrder`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `brands` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `name` VARCHAR(80) NOT NULL,
    `slug` VARCHAR(100) NOT NULL,
    `logoUploadId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),

    UNIQUE INDEX `brands_name_key`(`name`),
    UNIQUE INDEX `brands_slug_key`(`slug`),
    UNIQUE INDEX `brands_logoUploadId_key`(`logoUploadId`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `products` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `name` VARCHAR(200) NOT NULL,
    `slug` VARCHAR(220) NOT NULL,
    `brandId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `categoryId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `modelNumber` VARCHAR(80) NULL,
    `shortDescription` VARCHAR(300) NULL,
    `description` TEXT NULL,
    `hsnCode` VARCHAR(8) NOT NULL,
    `gstRateBp` INTEGER NOT NULL,
    `unit` ENUM('PIECE', 'METRE', 'COIL', 'SET') NOT NULL,
    `isFeatured` BOOLEAN NOT NULL DEFAULT false,
    `isPublished` BOOLEAN NOT NULL DEFAULT false,
    `publishedAt` DATETIME(6) NULL,
    `archivedAt` DATETIME(6) NULL,
    `datasheetUploadId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `searchText` TEXT NOT NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `updatedById` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),

    UNIQUE INDEX `products_slug_key`(`slug`),
    UNIQUE INDEX `products_datasheetUploadId_key`(`datasheetUploadId`),
    INDEX `products_categoryId_isPublished_idx`(`categoryId`, `isPublished`),
    INDEX `products_brandId_isPublished_idx`(`brandId`, `isPublished`),
    INDEX `products_isFeatured_isPublished_idx`(`isFeatured`, `isPublished`),
    FULLTEXT INDEX `products_searchText_idx`(`searchText`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `product_images` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `productId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `variantId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `uploadId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `alt` VARCHAR(200) NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,

    UNIQUE INDEX `product_images_uploadId_key`(`uploadId`),
    INDEX `product_images_productId_sortOrder_idx`(`productId`, `sortOrder`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `product_specs` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `productId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `name` VARCHAR(80) NOT NULL,
    `value` VARCHAR(200) NOT NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,

    INDEX `product_specs_productId_sortOrder_idx`(`productId`, `sortOrder`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `product_variants` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `productId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `sku` VARCHAR(40) NOT NULL,
    `label` VARCHAR(120) NOT NULL,
    `options` JSON NOT NULL,
    `mrpPaise` INTEGER NULL,
    `customerPricePaise` INTEGER NULL,
    `retailerPricePaise` INTEGER NULL,
    `costPricePaise` INTEGER NULL,
    `stockOnHand` INTEGER NOT NULL DEFAULT 0,
    `lowStockLevel` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),

    UNIQUE INDEX `product_variants_sku_key`(`sku`),
    INDEX `product_variants_productId_sortOrder_idx`(`productId`, `sortOrder`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `slug_redirects` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `entity` ENUM('PRODUCT', 'CATEGORY', 'BRAND') NOT NULL,
    `oldSlug` VARCHAR(220) NOT NULL,
    `entityId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    UNIQUE INDEX `slug_redirects_entity_oldSlug_key`(`entity`, `oldSlug`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `carts` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `userId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `updatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),

    UNIQUE INDEX `carts_userId_key`(`userId`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `cart_items` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `cartId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `variantId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `quantity` INTEGER NOT NULL,
    `seenUnitPricePaise` INTEGER NULL,
    `addedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    UNIQUE INDEX `cart_items_cartId_variantId_key`(`cartId`, `variantId`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `orders` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `orderNumber` VARCHAR(20) NOT NULL,
    `userId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `buyerType` ENUM('CUSTOMER', 'RETAILER') NOT NULL,
    `status` ENUM('AWAITING_PAYMENT', 'PLACED', 'CONFIRMED', 'PACKED', 'DISPATCHED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED') NOT NULL,
    `paymentMethod` ENUM('ONLINE', 'COD') NOT NULL,
    `paymentStatus` ENUM('UNPAID', 'PAID', 'REFUND_PENDING', 'REFUNDED') NOT NULL DEFAULT 'UNPAID',
    `paymentDueBy` DATETIME(6) NULL,
    `subtotalPaise` INTEGER NOT NULL,
    `deliveryChargePaise` INTEGER NOT NULL DEFAULT 0,
    `deliveryGstRateBp` INTEGER NOT NULL DEFAULT 0,
    `cgstPaise` INTEGER NOT NULL DEFAULT 0,
    `sgstPaise` INTEGER NOT NULL DEFAULT 0,
    `igstPaise` INTEGER NOT NULL DEFAULT 0,
    `roundOffPaise` INTEGER NOT NULL DEFAULT 0,
    `totalPaise` INTEGER NOT NULL,
    `taxType` ENUM('INTRA_STATE', 'INTER_STATE') NOT NULL,
    `placeOfSupplyStateCode` CHAR(2) NOT NULL,
    `shipName` VARCHAR(120) NOT NULL,
    `shipMobile` VARCHAR(13) NOT NULL,
    `shipLine1` VARCHAR(160) NOT NULL,
    `shipLine2` VARCHAR(160) NULL,
    `shipLandmark` VARCHAR(120) NULL,
    `shipCity` VARCHAR(80) NOT NULL,
    `shipStateCode` CHAR(2) NOT NULL,
    `shipPincode` CHAR(6) NOT NULL,
    `invoiceGstin` CHAR(15) NULL,
    `invoiceBusinessName` VARCHAR(160) NULL,
    `customerNote` VARCHAR(500) NULL,
    `placedAt` DATETIME(6) NULL,
    `confirmedAt` DATETIME(6) NULL,
    `packedAt` DATETIME(6) NULL,
    `dispatchedAt` DATETIME(6) NULL,
    `outForDeliveryAt` DATETIME(6) NULL,
    `deliveredAt` DATETIME(6) NULL,
    `cancelledAt` DATETIME(6) NULL,
    `cancelledBy` ENUM('USER', 'STAFF', 'SYSTEM') NULL,
    `cancelReason` VARCHAR(300) NULL,
    `deliveryMethod` ENUM('OWN_VEHICLE', 'COURIER', 'TRANSPORT') NULL,
    `carrierName` VARCHAR(80) NULL,
    `trackingNumber` VARCHAR(60) NULL,
    `vehicleNumber` VARCHAR(20) NULL,
    `ewayBillNumber` CHAR(12) NULL,
    `expectedDeliveryDate` DATE NULL,
    `receiverName` VARCHAR(120) NULL,
    `deliveryProofUploadId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),

    UNIQUE INDEX `orders_orderNumber_key`(`orderNumber`),
    UNIQUE INDEX `orders_deliveryProofUploadId_key`(`deliveryProofUploadId`),
    INDEX `orders_userId_createdAt_idx`(`userId`, `createdAt`),
    INDEX `orders_createdAt_idx`(`createdAt`),
    INDEX `orders_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `orders_paymentStatus_createdAt_idx`(`paymentStatus`, `createdAt`),
    INDEX `orders_status_paymentDueBy_idx`(`status`, `paymentDueBy`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `order_items` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `orderId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `variantId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `productName` VARCHAR(200) NOT NULL,
    `variantLabel` VARCHAR(120) NOT NULL,
    `sku` VARCHAR(40) NOT NULL,
    `hsnCode` VARCHAR(8) NOT NULL,
    `unit` ENUM('PIECE', 'METRE', 'COIL', 'SET') NOT NULL,
    `quantity` INTEGER NOT NULL,
    `unitPricePaise` INTEGER NOT NULL,
    `gstRateBp` INTEGER NOT NULL,
    `taxablePaise` INTEGER NOT NULL,
    `cgstPaise` INTEGER NOT NULL DEFAULT 0,
    `sgstPaise` INTEGER NOT NULL DEFAULT 0,
    `igstPaise` INTEGER NOT NULL DEFAULT 0,
    `totalPaise` INTEGER NOT NULL,
    `returnedQuantity` INTEGER NOT NULL DEFAULT 0,

    INDEX `order_items_orderId_idx`(`orderId`),
    INDEX `order_items_variantId_idx`(`variantId`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `order_events` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `orderId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `fromStatus` ENUM('AWAITING_PAYMENT', 'PLACED', 'CONFIRMED', 'PACKED', 'DISPATCHED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED') NULL,
    `toStatus` ENUM('AWAITING_PAYMENT', 'PLACED', 'CONFIRMED', 'PACKED', 'DISPATCHED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED') NULL,
    `kind` VARCHAR(30) NOT NULL,
    `note` VARCHAR(500) NULL,
    `data` JSON NULL,
    `visibleToBuyer` BOOLEAN NOT NULL DEFAULT true,
    `actorType` ENUM('USER', 'STAFF', 'SYSTEM') NOT NULL,
    `staffId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `userId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    INDEX `order_events_orderId_createdAt_idx`(`orderId`, `createdAt`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `payments` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `orderId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `provider` ENUM('RAZORPAY', 'MANUAL') NOT NULL,
    `providerOrderId` VARCHAR(40) NULL,
    `providerPaymentId` VARCHAR(40) NULL,
    `amountPaise` INTEGER NOT NULL,
    `status` ENUM('CREATED', 'CAPTURED', 'FAILED') NOT NULL,
    `method` VARCHAR(20) NULL,
    `failureReason` VARCHAR(300) NULL,
    `capturedAt` DATETIME(6) NULL,
    `recordedById` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `reference` VARCHAR(80) NULL,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),

    INDEX `payments_providerOrderId_idx`(`providerOrderId`),
    UNIQUE INDEX `payments_providerPaymentId_key`(`providerPaymentId`),
    INDEX `payments_orderId_idx`(`orderId`),
    INDEX `payments_status_createdAt_idx`(`status`, `createdAt`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `refunds` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `orderId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `paymentId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `amountPaise` INTEGER NOT NULL,
    `gatewayRefundId` VARCHAR(40) NULL,
    `note` VARCHAR(300) NULL,
    `recordedById` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    UNIQUE INDEX `refunds_gatewayRefundId_key`(`gatewayRefundId`),
    INDEX `refunds_orderId_idx`(`orderId`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `payment_webhook_events` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `provider` ENUM('RAZORPAY', 'MANUAL') NOT NULL,
    `eventId` VARCHAR(80) NOT NULL,
    `eventType` VARCHAR(60) NOT NULL,
    `payload` JSON NOT NULL,
    `receivedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `processedAt` DATETIME(6) NULL,
    `error` VARCHAR(500) NULL,

    UNIQUE INDEX `payment_webhook_events_eventId_key`(`eventId`),
    INDEX `payment_webhook_events_processedAt_idx`(`processedAt`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `invoices` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `orderId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `invoiceNumber` VARCHAR(16) NOT NULL,
    `financialYear` CHAR(7) NOT NULL,
    `sequence` INTEGER NOT NULL,
    `invoiceDate` DATE NOT NULL,
    `companySnapshot` JSON NOT NULL,
    `pdfUploadId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    UNIQUE INDEX `invoices_orderId_key`(`orderId`),
    UNIQUE INDEX `invoices_invoiceNumber_key`(`invoiceNumber`),
    UNIQUE INDEX `invoices_pdfUploadId_key`(`pdfUploadId`),
    UNIQUE INDEX `invoices_financialYear_sequence_key`(`financialYear`, `sequence`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `document_sequences` (
    `key` VARCHAR(40) NOT NULL,
    `nextValue` INTEGER NOT NULL DEFAULT 1,
    `updatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),

    PRIMARY KEY (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `stock_movements` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `variantId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `type` ENUM('PURCHASE_RECEIVED', 'ORDER_PLACED', 'ORDER_CANCELLED', 'RETURN', 'ADJUSTMENT') NOT NULL,
    `quantityChange` INTEGER NOT NULL,
    `stockAfter` INTEGER NOT NULL,
    `adjustmentReason` ENUM('DAMAGED', 'COUNT_CORRECTION', 'SAMPLE', 'OTHER') NULL,
    `note` VARCHAR(300) NULL,
    `orderId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `purchaseId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `staffId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    INDEX `stock_movements_variantId_createdAt_idx`(`variantId`, `createdAt`),
    INDEX `stock_movements_orderId_idx`(`orderId`),
    INDEX `stock_movements_purchaseId_idx`(`purchaseId`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `vendors` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `name` VARCHAR(160) NOT NULL,
    `contactPerson` VARCHAR(120) NULL,
    `mobile` VARCHAR(13) NULL,
    `email` VARCHAR(254) NULL,
    `gstin` CHAR(15) NULL,
    `addressLine1` VARCHAR(160) NULL,
    `city` VARCHAR(80) NULL,
    `stateCode` CHAR(2) NULL,
    `pincode` CHAR(6) NULL,
    `notes` VARCHAR(500) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),

    UNIQUE INDEX `vendors_gstin_key`(`gstin`),
    INDEX `vendors_name_idx`(`name`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `purchases` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `purchaseNumber` VARCHAR(20) NOT NULL,
    `vendorId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `vendorInvoiceNumber` VARCHAR(40) NOT NULL,
    `vendorInvoiceDate` DATE NOT NULL,
    `status` ENUM('DRAFT', 'RECEIVED', 'CANCELLED') NOT NULL DEFAULT 'DRAFT',
    `subtotalPaise` INTEGER NOT NULL DEFAULT 0,
    `taxPaise` INTEGER NOT NULL DEFAULT 0,
    `totalPaise` INTEGER NOT NULL DEFAULT 0,
    `invoiceUploadId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `notes` VARCHAR(500) NULL,
    `createdById` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `receivedById` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `receivedAt` DATETIME(6) NULL,
    `cancelledAt` DATETIME(6) NULL,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),

    UNIQUE INDEX `purchases_purchaseNumber_key`(`purchaseNumber`),
    UNIQUE INDEX `purchases_invoiceUploadId_key`(`invoiceUploadId`),
    INDEX `purchases_status_createdAt_idx`(`status`, `createdAt`),
    INDEX `purchases_vendorId_createdAt_idx`(`vendorId`, `createdAt`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `purchase_items` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `purchaseId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `variantId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `quantity` INTEGER NOT NULL,
    `costPricePaise` INTEGER NOT NULL,
    `gstRateBp` INTEGER NOT NULL,
    `taxablePaise` INTEGER NOT NULL,
    `taxPaise` INTEGER NOT NULL,
    `totalPaise` INTEGER NOT NULL,

    INDEX `purchase_items_purchaseId_idx`(`purchaseId`),
    INDEX `purchase_items_variantId_idx`(`variantId`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `staff` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `name` VARCHAR(120) NOT NULL,
    `email` VARCHAR(254) NOT NULL,
    `mobile` VARCHAR(13) NULL,
    `passwordHash` VARCHAR(255) NOT NULL,
    `mustChangePassword` BOOLEAN NOT NULL DEFAULT true,
    `roleId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `status` ENUM('ACTIVE', 'DEACTIVATED') NOT NULL DEFAULT 'ACTIVE',
    `failedLoginCount` INTEGER NOT NULL DEFAULT 0,
    `lockedUntil` DATETIME(6) NULL,
    `lastLoginAt` DATETIME(6) NULL,
    `deactivatedAt` DATETIME(6) NULL,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),

    UNIQUE INDEX `staff_email_key`(`email`),
    INDEX `staff_roleId_idx`(`roleId`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `staff_sessions` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `staffId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `tokenHash` CHAR(64) NOT NULL,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `lastSeenAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `expiresAt` DATETIME(6) NOT NULL,
    `revokedAt` DATETIME(6) NULL,
    `ip` VARCHAR(45) NULL,
    `userAgent` VARCHAR(300) NULL,

    UNIQUE INDEX `staff_sessions_tokenHash_key`(`tokenHash`),
    INDEX `staff_sessions_staffId_revokedAt_idx`(`staffId`, `revokedAt`),
    INDEX `staff_sessions_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `roles` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `name` VARCHAR(60) NOT NULL,
    `description` VARCHAR(200) NULL,
    `isSystem` BOOLEAN NOT NULL DEFAULT false,
    `version` INTEGER NOT NULL DEFAULT 1,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `updatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),

    UNIQUE INDEX `roles_name_key`(`name`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `permissions` (
    `key` VARCHAR(60) NOT NULL,
    `module` VARCHAR(40) NOT NULL,
    `label` VARCHAR(120) NOT NULL,
    `description` VARCHAR(200) NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,

    PRIMARY KEY (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `role_permissions` (
    `roleId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `permissionKey` VARCHAR(60) NOT NULL,

    PRIMARY KEY (`roleId`, `permissionKey`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `audit_logs` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `actorType` ENUM('USER', 'STAFF', 'SYSTEM') NOT NULL,
    `staffId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `userId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `action` VARCHAR(60) NOT NULL,
    `entityType` VARCHAR(40) NOT NULL,
    `entityId` VARCHAR(40) NOT NULL,
    `before` JSON NULL,
    `after` JSON NULL,
    `ip` VARCHAR(45) NULL,
    `userAgent` VARCHAR(300) NULL,
    `requestId` VARCHAR(40) NULL,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    INDEX `audit_logs_entityType_entityId_createdAt_idx`(`entityType`, `entityId`, `createdAt`),
    INDEX `audit_logs_staffId_createdAt_idx`(`staffId`, `createdAt`),
    INDEX `audit_logs_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `notifications` (
    `id` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `channel` ENUM('EMAIL', 'SMS', 'WHATSAPP') NOT NULL,
    `template` VARCHAR(60) NOT NULL,
    `to` VARCHAR(254) NOT NULL,
    `userId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `orderId` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `payload` JSON NOT NULL,
    `status` ENUM('QUEUED', 'SENT', 'FAILED') NOT NULL DEFAULT 'QUEUED',
    `attempts` INTEGER NOT NULL DEFAULT 0,
    `lastError` VARCHAR(500) NULL,
    `sendAfter` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `sentAt` DATETIME(6) NULL,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),

    INDEX `notifications_status_sendAfter_idx`(`status`, `sendAfter`),
    PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `idempotency_keys` (
    `scope` VARCHAR(120) NOT NULL,
    `key` VARCHAR(80) NOT NULL,
    `requestHash` CHAR(64) NOT NULL,
    `responseStatus` INTEGER NULL,
    `responseBody` JSON NULL,
    `createdAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    `expiresAt` DATETIME(6) NOT NULL,

    INDEX `idempotency_keys_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`scope`, `key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `settings` (
    `key` VARCHAR(60) NOT NULL,
    `value` JSON NOT NULL,
    `updatedById` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
    `updatedAt` DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),

    PRIMARY KEY (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `rate_limits` (
    `key` VARCHAR(200) NOT NULL,
    `points` INTEGER NOT NULL,
    `expiresAt` DATETIME(6) NOT NULL,

    INDEX `rate_limits_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `retailer_profiles` ADD CONSTRAINT `retailer_profiles_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE RESTRICT;
ALTER TABLE `retailer_profiles` ADD CONSTRAINT `retailer_profiles_reviewedById_fkey` FOREIGN KEY (`reviewedById`) REFERENCES `staff`(`id`) ON DELETE RESTRICT;
ALTER TABLE `retailer_documents` ADD CONSTRAINT `retailer_documents_retailerProfileId_fkey` FOREIGN KEY (`retailerProfileId`) REFERENCES `retailer_profiles`(`id`) ON DELETE RESTRICT;
ALTER TABLE `retailer_documents` ADD CONSTRAINT `retailer_documents_uploadId_fkey` FOREIGN KEY (`uploadId`) REFERENCES `uploads`(`id`) ON DELETE RESTRICT;
ALTER TABLE `retailer_review_events` ADD CONSTRAINT `retailer_review_events_retailerProfileId_fkey` FOREIGN KEY (`retailerProfileId`) REFERENCES `retailer_profiles`(`id`) ON DELETE RESTRICT;
ALTER TABLE `retailer_review_events` ADD CONSTRAINT `retailer_review_events_staffId_fkey` FOREIGN KEY (`staffId`) REFERENCES `staff`(`id`) ON DELETE RESTRICT;
ALTER TABLE `addresses` ADD CONSTRAINT `addresses_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE RESTRICT;
ALTER TABLE `user_sessions` ADD CONSTRAINT `user_sessions_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE;
ALTER TABLE `uploads` ADD CONSTRAINT `uploads_uploadedByStaffId_fkey` FOREIGN KEY (`uploadedByStaffId`) REFERENCES `staff`(`id`) ON DELETE RESTRICT;
ALTER TABLE `uploads` ADD CONSTRAINT `uploads_uploadedByUserId_fkey` FOREIGN KEY (`uploadedByUserId`) REFERENCES `users`(`id`) ON DELETE RESTRICT;
ALTER TABLE `uploads` ADD CONSTRAINT `uploads_otpChallengeId_fkey` FOREIGN KEY (`otpChallengeId`) REFERENCES `otp_challenges`(`id`) ON DELETE SET NULL;
ALTER TABLE `categories` ADD CONSTRAINT `categories_parentId_fkey` FOREIGN KEY (`parentId`) REFERENCES `categories`(`id`) ON DELETE RESTRICT;
ALTER TABLE `categories` ADD CONSTRAINT `categories_imageUploadId_fkey` FOREIGN KEY (`imageUploadId`) REFERENCES `uploads`(`id`) ON DELETE RESTRICT;
ALTER TABLE `brands` ADD CONSTRAINT `brands_logoUploadId_fkey` FOREIGN KEY (`logoUploadId`) REFERENCES `uploads`(`id`) ON DELETE RESTRICT;
ALTER TABLE `products` ADD CONSTRAINT `products_brandId_fkey` FOREIGN KEY (`brandId`) REFERENCES `brands`(`id`) ON DELETE RESTRICT;
ALTER TABLE `products` ADD CONSTRAINT `products_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `categories`(`id`) ON DELETE RESTRICT;
ALTER TABLE `products` ADD CONSTRAINT `products_datasheetUploadId_fkey` FOREIGN KEY (`datasheetUploadId`) REFERENCES `uploads`(`id`) ON DELETE RESTRICT;
ALTER TABLE `products` ADD CONSTRAINT `products_updatedById_fkey` FOREIGN KEY (`updatedById`) REFERENCES `staff`(`id`) ON DELETE RESTRICT;
ALTER TABLE `product_images` ADD CONSTRAINT `product_images_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `products`(`id`) ON DELETE CASCADE;
ALTER TABLE `product_images` ADD CONSTRAINT `product_images_variantId_fkey` FOREIGN KEY (`variantId`) REFERENCES `product_variants`(`id`) ON DELETE SET NULL;
ALTER TABLE `product_images` ADD CONSTRAINT `product_images_uploadId_fkey` FOREIGN KEY (`uploadId`) REFERENCES `uploads`(`id`) ON DELETE RESTRICT;
ALTER TABLE `product_specs` ADD CONSTRAINT `product_specs_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `products`(`id`) ON DELETE CASCADE;
ALTER TABLE `product_variants` ADD CONSTRAINT `product_variants_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `products`(`id`) ON DELETE RESTRICT;
ALTER TABLE `carts` ADD CONSTRAINT `carts_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE;
ALTER TABLE `cart_items` ADD CONSTRAINT `cart_items_cartId_fkey` FOREIGN KEY (`cartId`) REFERENCES `carts`(`id`) ON DELETE CASCADE;
ALTER TABLE `cart_items` ADD CONSTRAINT `cart_items_variantId_fkey` FOREIGN KEY (`variantId`) REFERENCES `product_variants`(`id`) ON DELETE CASCADE;
ALTER TABLE `orders` ADD CONSTRAINT `orders_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE RESTRICT;
ALTER TABLE `orders` ADD CONSTRAINT `orders_deliveryProofUploadId_fkey` FOREIGN KEY (`deliveryProofUploadId`) REFERENCES `uploads`(`id`) ON DELETE RESTRICT;
ALTER TABLE `order_items` ADD CONSTRAINT `order_items_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE RESTRICT;
ALTER TABLE `order_items` ADD CONSTRAINT `order_items_variantId_fkey` FOREIGN KEY (`variantId`) REFERENCES `product_variants`(`id`) ON DELETE RESTRICT;
ALTER TABLE `order_events` ADD CONSTRAINT `order_events_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE RESTRICT;
ALTER TABLE `order_events` ADD CONSTRAINT `order_events_staffId_fkey` FOREIGN KEY (`staffId`) REFERENCES `staff`(`id`) ON DELETE RESTRICT;
ALTER TABLE `order_events` ADD CONSTRAINT `order_events_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE RESTRICT;
ALTER TABLE `payments` ADD CONSTRAINT `payments_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE RESTRICT;
ALTER TABLE `payments` ADD CONSTRAINT `payments_recordedById_fkey` FOREIGN KEY (`recordedById`) REFERENCES `staff`(`id`) ON DELETE RESTRICT;
ALTER TABLE `refunds` ADD CONSTRAINT `refunds_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE RESTRICT;
ALTER TABLE `refunds` ADD CONSTRAINT `refunds_paymentId_fkey` FOREIGN KEY (`paymentId`) REFERENCES `payments`(`id`) ON DELETE RESTRICT;
ALTER TABLE `refunds` ADD CONSTRAINT `refunds_recordedById_fkey` FOREIGN KEY (`recordedById`) REFERENCES `staff`(`id`) ON DELETE RESTRICT;
ALTER TABLE `invoices` ADD CONSTRAINT `invoices_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE RESTRICT;
ALTER TABLE `invoices` ADD CONSTRAINT `invoices_pdfUploadId_fkey` FOREIGN KEY (`pdfUploadId`) REFERENCES `uploads`(`id`) ON DELETE RESTRICT;
ALTER TABLE `stock_movements` ADD CONSTRAINT `stock_movements_variantId_fkey` FOREIGN KEY (`variantId`) REFERENCES `product_variants`(`id`) ON DELETE RESTRICT;
ALTER TABLE `stock_movements` ADD CONSTRAINT `stock_movements_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE RESTRICT;
ALTER TABLE `stock_movements` ADD CONSTRAINT `stock_movements_purchaseId_fkey` FOREIGN KEY (`purchaseId`) REFERENCES `purchases`(`id`) ON DELETE RESTRICT;
ALTER TABLE `stock_movements` ADD CONSTRAINT `stock_movements_staffId_fkey` FOREIGN KEY (`staffId`) REFERENCES `staff`(`id`) ON DELETE RESTRICT;
ALTER TABLE `purchases` ADD CONSTRAINT `purchases_vendorId_fkey` FOREIGN KEY (`vendorId`) REFERENCES `vendors`(`id`) ON DELETE RESTRICT;
ALTER TABLE `purchases` ADD CONSTRAINT `purchases_invoiceUploadId_fkey` FOREIGN KEY (`invoiceUploadId`) REFERENCES `uploads`(`id`) ON DELETE RESTRICT;
ALTER TABLE `purchases` ADD CONSTRAINT `purchases_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `staff`(`id`) ON DELETE RESTRICT;
ALTER TABLE `purchases` ADD CONSTRAINT `purchases_receivedById_fkey` FOREIGN KEY (`receivedById`) REFERENCES `staff`(`id`) ON DELETE RESTRICT;
ALTER TABLE `purchase_items` ADD CONSTRAINT `purchase_items_purchaseId_fkey` FOREIGN KEY (`purchaseId`) REFERENCES `purchases`(`id`) ON DELETE CASCADE;
ALTER TABLE `purchase_items` ADD CONSTRAINT `purchase_items_variantId_fkey` FOREIGN KEY (`variantId`) REFERENCES `product_variants`(`id`) ON DELETE RESTRICT;
ALTER TABLE `staff` ADD CONSTRAINT `staff_roleId_fkey` FOREIGN KEY (`roleId`) REFERENCES `roles`(`id`) ON DELETE RESTRICT;
ALTER TABLE `staff_sessions` ADD CONSTRAINT `staff_sessions_staffId_fkey` FOREIGN KEY (`staffId`) REFERENCES `staff`(`id`) ON DELETE CASCADE;
ALTER TABLE `role_permissions` ADD CONSTRAINT `role_permissions_roleId_fkey` FOREIGN KEY (`roleId`) REFERENCES `roles`(`id`) ON DELETE CASCADE;
ALTER TABLE `role_permissions` ADD CONSTRAINT `role_permissions_permissionKey_fkey` FOREIGN KEY (`permissionKey`) REFERENCES `permissions`(`key`) ON DELETE CASCADE;
ALTER TABLE `audit_logs` ADD CONSTRAINT `audit_logs_staffId_fkey` FOREIGN KEY (`staffId`) REFERENCES `staff`(`id`) ON DELETE RESTRICT;
ALTER TABLE `audit_logs` ADD CONSTRAINT `audit_logs_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE RESTRICT;
ALTER TABLE `notifications` ADD CONSTRAINT `notifications_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE RESTRICT;
ALTER TABLE `notifications` ADD CONSTRAINT `notifications_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE RESTRICT;
ALTER TABLE `settings` ADD CONSTRAINT `settings_updatedById_fkey` FOREIGN KEY (`updatedById`) REFERENCES `staff`(`id`) ON DELETE RESTRICT;
```

---

## 6. Settings (`settings` table)

Each key holds one JSON object. The PHP API checks each shape on every save. The CRM form checks the same shape with Zod, and both are tested with the shared test cases (backend.md §15).

| Key | Shape (example values) | Who can see it |
|---|---|---|
| `company` | `{ legalName: "Siddhi Vinayak Power Solutions Pvt. Ltd.", gstin, pan, stateCode: "24", address: {...}, phone: "+919998320254", whatsapp: "+919998320254", email: "info@siddhivinayak.cloud", bank: { name, accountNumber, ifsc, branch }, logoUploadId }` | Public: name, address, phone, WhatsApp, email. Bank details: invoices and CRM only. |
| `invoice` | `{ prefix: "SV", footerNote, terms }` | CRM |
| `pricing` | `{ customerDisplay: "INCL_GST", retailerDisplay: "PLUS_GST", allowedGstRatesBp: [0, 500, 1800, 4000] }` (info.md Q1; GST rates to be confirmed by the accountant) | Public: display modes |
| `delivery` | `{ flatChargePaise: 0, freeAboveTaxablePaise: 0, gstRateBp: 1800, serviceablePincodePrefixes: [] }` (empty list = all India; info.md Q4) | Public |
| `payments` | `{ onlineEnabled: true, codEnabled: false, codPincodePrefixes: ["394", "395"], paymentWindowMinutes: 30 }` (info.md Q2) | Public: enabled methods |
| `orders` | `{ buyerCanCancelUntil: "CONFIRMED", buyerCancelReasons: [...], staffCancelReasons: [...], roundTotalToRupee: true }` | Public: buyer reasons |
| `retailers` | `{ rejectReasons: ["GST certificate is not clear", "PAN does not match GSTIN", ...] }` | CRM |
| `notifications` | `{ smsEnabled: true, whatsappEnabled: false, staffAlertEmails: [] }` (info.md Q7) | The staff API only: the CRM has no screen for it since 1 Jan 2027 |
| `website` | `{ heroProduct: "NEWEST" }`, or `BEST_SELLER_DAY`, `BEST_SELLER_WEEK`, `BEST_SELLER_MONTH`, `BEST_SELLER` | Public: only the product it leads to, and why |

The API reads settings from the database on each request; there is no cache to clear. Every change is written to `audit_logs`.

Rules beyond the type of each field (`SettingRules.php` and `schemas/settings.ts`):
- A save sends the whole value of one key. A missing or unknown field is refused, so nothing is lost without a word.
- `company`: with a GSTIN, the PAN and the state must be the ones in it. `bank` is `null` or complete.
- Reasons, GST rates, pincode prefixes and alert emails have no doubles. Reasons keep their order, GST rates are sorted.
- `codPincodePrefixes` can't be empty while `codEnabled` is on. For `serviceablePincodePrefixes` an empty list means all of India.
- `freeAboveTaxablePaise: 0` means that every delivery is free, also with a flat charge.
- `logoUploadId` is a `COMPANY_LOGO` upload (JPG or PNG, up to 2 MB). A new logo releases the old file for the clean-up.

---

## 7. Rules and triggers (SQL)

The database enforces the most important rules itself, so a bug in PHP can't break them.

File `backend/database/migrations/002_rules.sql`:

```sql
-- Which migration files have been run (scripts in backend/database/migrations)
CREATE TABLE schema_migrations (
  name VARCHAR(100) NOT NULL PRIMARY KEY,
  appliedAt DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

-- "Only one" rules. MySQL has no partial unique index, so a generated flag is 1 when the rule
-- applies and NULL when it doesn't. Rows with NULL never clash in a unique index.
ALTER TABLE retailer_documents
  ADD COLUMN activeFlag TINYINT AS (IF(supersededAt IS NULL, 1, NULL)) VIRTUAL,
  ADD UNIQUE INDEX ux_retailer_documents_active_kind (retailerProfileId, kind, activeFlag);
ALTER TABLE addresses
  ADD COLUMN defaultFlag TINYINT AS (IF(isDefault, 1, NULL)) VIRTUAL,
  ADD UNIQUE INDEX ux_addresses_one_default (userId, defaultFlag);
ALTER TABLE purchases
  ADD COLUMN liveFlag TINYINT AS (IF(status <> 'CANCELLED', 1, NULL)) VIRTUAL,
  ADD UNIQUE INDEX ux_purchases_vendor_invoice (vendorId, vendorInvoiceNumber, liveFlag);

-- Users and retailers
ALTER TABLE users ADD CONSTRAINT ck_users_mobile CHECK (mobile REGEXP '^[+]91[6-9][0-9]{9}$');
ALTER TABLE retailer_profiles ADD CONSTRAINT ck_rp_gstin CHECK (gstin REGEXP '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$');
ALTER TABLE retailer_profiles ADD CONSTRAINT ck_rp_pan_matches_gstin CHECK (pan = SUBSTRING(gstin, 3, 10));
ALTER TABLE retailer_profiles ADD CONSTRAINT ck_rp_pincode CHECK (pincode REGEXP '^[1-9][0-9]{5}$');
ALTER TABLE retailer_profiles ADD CONSTRAINT ck_rp_rejection_reason CHECK (status <> 'REJECTED' OR rejectionReason IS NOT NULL);
ALTER TABLE addresses ADD CONSTRAINT ck_addr_pincode CHECK (pincode REGEXP '^[1-9][0-9]{5}$');

-- Catalogue. Prices are either both empty (not priced yet) or both set and above 0.
ALTER TABLE products ADD CONSTRAINT ck_products_gst CHECK (gstRateBp BETWEEN 0 AND 4000);
ALTER TABLE products ADD CONSTRAINT ck_products_hsn CHECK (hsnCode REGEXP '^[0-9]{4}([0-9]{2}){0,2}$');
ALTER TABLE product_variants ADD CONSTRAINT ck_pv_prices_together CHECK ((customerPricePaise IS NULL) = (retailerPricePaise IS NULL));
ALTER TABLE product_variants ADD CONSTRAINT ck_pv_prices_positive CHECK (customerPricePaise IS NULL OR (customerPricePaise > 0 AND retailerPricePaise > 0));
ALTER TABLE product_variants ADD CONSTRAINT ck_pv_retailer_le_customer CHECK (retailerPricePaise <= customerPricePaise);
ALTER TABLE product_variants ADD CONSTRAINT ck_pv_mrp CHECK (mrpPaise IS NULL OR mrpPaise >= customerPricePaise);
ALTER TABLE product_variants ADD CONSTRAINT ck_pv_stock_non_negative CHECK (stockOnHand >= 0);
ALTER TABLE product_variants ADD CONSTRAINT ck_pv_low_stock CHECK (lowStockLevel >= 0);
ALTER TABLE product_variants ADD CONSTRAINT ck_pv_cost CHECK (costPricePaise IS NULL OR costPricePaise >= 0);
ALTER TABLE cart_items ADD CONSTRAINT ck_cart_qty CHECK (quantity BETWEEN 1 AND 9999);

-- Orders and money
ALTER TABLE orders ADD CONSTRAINT ck_orders_total_non_negative CHECK (totalPaise >= 0);
ALTER TABLE orders ADD CONSTRAINT ck_orders_ewaybill CHECK (ewayBillNumber IS NULL OR ewayBillNumber REGEXP '^[0-9]{12}$');
ALTER TABLE orders ADD CONSTRAINT ck_orders_tax_split CHECK (
  (taxType = 'INTRA_STATE' AND igstPaise = 0) OR (taxType = 'INTER_STATE' AND cgstPaise = 0 AND sgstPaise = 0));
ALTER TABLE orders ADD CONSTRAINT ck_orders_cancelled CHECK (status <> 'CANCELLED' OR (cancelledAt IS NOT NULL AND cancelledBy IS NOT NULL));
ALTER TABLE order_items ADD CONSTRAINT ck_oi_qty CHECK (quantity > 0);
ALTER TABLE order_items ADD CONSTRAINT ck_oi_returned CHECK (returnedQuantity BETWEEN 0 AND quantity);
ALTER TABLE order_items ADD CONSTRAINT ck_oi_math CHECK (taxablePaise = unitPricePaise * quantity);
ALTER TABLE payments ADD CONSTRAINT ck_pay_amount CHECK (amountPaise > 0);
ALTER TABLE refunds ADD CONSTRAINT ck_ref_amount CHECK (amountPaise > 0);

-- Stock and purchases
ALTER TABLE stock_movements ADD CONSTRAINT ck_sm_nonzero CHECK (quantityChange <> 0);
ALTER TABLE stock_movements ADD CONSTRAINT ck_sm_after CHECK (stockAfter >= 0);
ALTER TABLE stock_movements ADD CONSTRAINT ck_sm_adjust_reason CHECK (type <> 'ADJUSTMENT' OR adjustmentReason IS NOT NULL);
ALTER TABLE purchase_items ADD CONSTRAINT ck_pi_qty CHECK (quantity > 0);
ALTER TABLE purchase_items ADD CONSTRAINT ck_pi_cost CHECK (costPricePaise >= 0);
```

File `backend/database/migrations/003_append_only.sql`:

```sql
-- Append-only tables: rows can be added but never changed or removed
CREATE TRIGGER tr_audit_logs_no_update BEFORE UPDATE ON audit_logs
  FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'audit_logs is append-only';
CREATE TRIGGER tr_audit_logs_no_delete BEFORE DELETE ON audit_logs
  FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'audit_logs is append-only';
CREATE TRIGGER tr_stock_movements_no_update BEFORE UPDATE ON stock_movements
  FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'stock_movements is append-only';
CREATE TRIGGER tr_stock_movements_no_delete BEFORE DELETE ON stock_movements
  FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'stock_movements is append-only';
```

**Check the triggers on Bluehost first** (crm-plan.md §5):
- Some shared hosts refuse `CREATE TRIGGER` (error 1419). A standard MySQL 8 does too, for every user without administrator rights. `migrate.php` then stops at this file, and nothing in it was saved.
  - Ask Bluehost support to set `log_bin_trust_function_creators = 1`, then run `migrate.php` again.
  - If they can't, only the PHP code protects these two tables. Mark the file as done in phpMyAdmin, or no later migration will run: `INSERT INTO schema_migrations (name) VALUES ('003_append_only.sql');`
- Create them with the migration script, not inside phpMyAdmin. cPanel may open phpMyAdmin as a temporary user, and triggers owned by a user that no longer exists stop working (error 1449). Check the owner with `SHOW TRIGGERS`.

File `backend/database/migrations/004_optional_brand.sql`. It changes `products.brandId` from section 5:

```sql
-- The CRM no longer asks for a brand (client request, 31-12-2026). Products that have one keep it.
ALTER TABLE products MODIFY brandId CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL;
```

File `backend/database/migrations/005_website.sql`. It adds the selling mode to `products` and the two enquiry tables:

```sql
-- What the website needs from the CRM: how a product is sold, and the enquiries that visitors send.
ALTER TABLE products
  ADD COLUMN sellingMode ENUM('BUY_ONLINE', 'REQUEST_QUOTE') NOT NULL DEFAULT 'BUY_ONLINE' AFTER unit,
  ADD COLUMN leadTime VARCHAR(80) NULL AFTER sellingMode;

CREATE TABLE enquiries (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  enquiryNumber VARCHAR(20) NOT NULL,
  kind ENUM('MESSAGE', 'QUOTE') NOT NULL,
  status ENUM('NEW', 'IN_PROGRESS', 'QUOTED', 'WON', 'CLOSED') NOT NULL DEFAULT 'NEW',
  name VARCHAR(120) NOT NULL,
  mobile VARCHAR(13) NOT NULL,
  email VARCHAR(254) NULL,
  message VARCHAR(2000) NOT NULL,
  productId CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  variantId CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  -- as they were when the visitor asked
  productName VARCHAR(200) NULL,
  variantLabel VARCHAR(120) NULL,
  sku VARCHAR(40) NULL,
  unit ENUM('PIECE', 'METRE', 'COIL', 'SET') NULL,
  quantity INTEGER NULL,
  assignedToId CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  createdAt DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updatedAt DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE INDEX enquiries_enquiryNumber_key (enquiryNumber),
  INDEX enquiries_status_createdAt_idx (status, createdAt),
  INDEX enquiries_createdAt_idx (createdAt),
  CONSTRAINT enquiries_productId_fkey FOREIGN KEY (productId) REFERENCES products (id),
  CONSTRAINT enquiries_variantId_fkey FOREIGN KEY (variantId) REFERENCES product_variants (id),
  CONSTRAINT enquiries_assignedToId_fkey FOREIGN KEY (assignedToId) REFERENCES staff (id),
  CONSTRAINT ck_enquiries_mobile CHECK (mobile REGEXP '^[+]91[6-9][0-9]{9}$'),
  CONSTRAINT ck_enquiries_quote CHECK (kind <> 'QUOTE' OR productName IS NOT NULL),
  CONSTRAINT ck_enquiries_quantity CHECK (quantity IS NULL OR quantity > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

-- What staff did with an enquiry, oldest first
CREATE TABLE enquiry_events (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  enquiryId CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  staffId CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  fromStatus ENUM('NEW', 'IN_PROGRESS', 'QUOTED', 'WON', 'CLOSED') NULL,
  toStatus ENUM('NEW', 'IN_PROGRESS', 'QUOTED', 'WON', 'CLOSED') NULL,
  note VARCHAR(1000) NULL,
  createdAt DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  INDEX enquiry_events_enquiryId_createdAt_idx (enquiryId, createdAt),
  CONSTRAINT enquiry_events_enquiryId_fkey FOREIGN KEY (enquiryId) REFERENCES enquiries (id),
  CONSTRAINT enquiry_events_staffId_fkey FOREIGN KEY (staffId) REFERENCES staff (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;
```

File `backend/database/migrations/006_product_sources.sql`. It remembers where an imported product came from:

```sql
-- The Instagram post behind an imported product, and who confirmed the facts. For staff only: the website's database
-- user has no right on this table.
CREATE TABLE product_sources (
  productId CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  -- the key of its row in leads.csv: one row gives one product, once
  sourceKey VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  sourceUrl VARCHAR(300) NOT NULL,
  confirmedOn DATE NOT NULL,
  confirmedById CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  createdAt DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (productId),
  UNIQUE INDEX product_sources_sourceKey_key (sourceKey),
  CONSTRAINT product_sources_productId_fkey FOREIGN KEY (productId) REFERENCES products (id),
  CONSTRAINT product_sources_confirmedById_fkey FOREIGN KEY (confirmedById) REFERENCES staff (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;
```

File `backend/database/migrations/007_website_accounts.sql`. It gives the website's accounts and orders the fields they still needed:

```sql
-- Buyer accounts and orders of the website move into this database. These are the fields that had no place yet.
ALTER TABLE users
  ADD COLUMN businessName VARCHAR(160) NULL AFTER email,
  ADD COLUMN gstin CHAR(15) NULL AFTER businessName,
  -- a small square JPEG as a data: address, made in the buyer's browser
  ADD COLUMN photo MEDIUMTEXT NULL AFTER gstin;

-- what the buyer wrote next to one line, such as how to cut a cable
ALTER TABLE order_items ADD COLUMN note VARCHAR(200) NULL AFTER returnedQuantity;

-- The website takes no payment: staff confirm stock, price and delivery first, and agree there how it is paid.
ALTER TABLE orders MODIFY paymentMethod ENUM('ONLINE', 'COD', 'ON_CONFIRMATION') NOT NULL;
```

### 7.1 Database users

Made in cPanel → MySQL Databases, which adds the account name in front.

| DB user | Rights on this database | Used by |
|---|---|---|
| `sv_owner` | All | Migrations and starting data only |
| `sv_app` | `SELECT, INSERT, UPDATE, DELETE` | The staff API and cron scripts |
| `sv_store` | Only what the website needs, table by table: `STORE_RIGHTS` in `scripts/local.mjs`. It keeps buyers, their sessions, addresses and orders, and changes of a variant only `stockOnHand`. No cost or retailer prices, product sources, staff, purchases, payments or activity log; of a retailer only whether the account is approved | The website API |
| `sv_readonly` | `SELECT, SHOW VIEW, TRIGGER` | Backups, ad-hoc reports |

On a PC, `node scripts/local.mjs grants` gives `sv_store` its rights after each migration. It can read the whole `settings` table, bank details included; `StoreCatalogue.php` names the few company fields it sends.

**On a server that is already running,** run migration 007 (done on the live server on 2-1-2027) and then give `sv_store` these rights, as the owner or in phpMyAdmin's SQL tab. cPanel puts the account name in front of the user. Until it has them, nobody can log in or order on the website:

```sql
GRANT UPDATE (stockOnHand) ON product_variants TO sv_store@localhost;
GRANT SELECT, INSERT, UPDATE ON users TO sv_store@localhost;
GRANT SELECT (userId, status) ON retailer_profiles TO sv_store@localhost;
GRANT SELECT, INSERT, UPDATE ON user_sessions TO sv_store@localhost;
GRANT SELECT, INSERT, UPDATE, DELETE ON addresses TO sv_store@localhost;
GRANT SELECT, INSERT, UPDATE ON orders TO sv_store@localhost;
GRANT SELECT, INSERT ON order_items TO sv_store@localhost;
GRANT SELECT, INSERT ON order_events TO sv_store@localhost;
GRANT INSERT ON stock_movements TO sv_store@localhost;
```

cPanel sets rights for a whole database, not per table, which is why the append-only tables use triggers. For the same reason **Bluehost has to give `sv_store` its table rights by hand**. If they can't, use a second user with the rights of `sv_app`: the website API then protects cost prices only in its PHP code. `sv_app` can't drop tables or triggers. The owner user and phpMyAdmin still can, so few people should have that login.

---

## 8. Transactions and locking

**Every PDO connection** sets: `charset=utf8mb4`, time zone `+00:00`, strict `sql_mode` (`STRICT_TRANS_TABLES`, `ERROR_FOR_DIVISION_BY_ZERO`, `NO_ENGINE_SUBSTITUTION`), `READ COMMITTED`, `innodb_lock_wait_timeout = 5`, errors as exceptions, and real prepared statements (`ATTR_EMULATE_PREPARES = false`). With real prepared statements a named placeholder can't be used twice in one query.

Each operation below happens in **one transaction**. If any step fails, nothing is saved.
- On a deadlock (error 1213) or lock timeout (1205), PHP rolls back and runs the **whole** transaction again, up to 3 times. A lock timeout while inserting an idempotency key is the one exception: it answers `REQUEST_IN_PROGRESS` (backend.md §4.5).
- Locks are always taken in this order: the idempotency key, then the cart, then order or purchase, then variants sorted by ID, then `document_sequences`.
- Emails, SMS and Razorpay calls never happen inside a transaction.
- Stock changes never raise a variant's `version`. Otherwise every order would block staff who are editing that product.

The step-by-step logic is in [backend.md §7](backend.md).

| Operation | Locking rule |
|---|---|
| **Place order** | First expire overdue unpaid orders that hold these variants, each in its own transaction. Lock the cart row and read its lines. Then for each line, sorted by variant ID: `UPDATE product_variants SET stockOnHand = stockOnHand - :qty WHERE id = :id AND isActive = 1 AND stockOnHand >= :need`. **0 rows changed = out of stock → roll back.** Reading `stockOnHand` for that row then gives `stockAfter`, because this transaction holds its lock. Take the order number last, just before inserting the order, since that lock makes other checkouts wait. The order, items, stock movements, order event, notification rows and the cart clear-out are written in the same transaction. |
| **Cancel order** | `SELECT … FROM orders WHERE id = :id FOR UPDATE`, check the status is cancellable, add stock back per line (sorted by variant ID) with `ORDER_CANCELLED` movements, write the event and notifications. |
| **Came back undelivered** | Same as cancel, but only from `DISPATCHED` or `OUT_FOR_DELIVERY`. The invoice is kept. |
| **Expire unpaid order** | Same as cancel, with the extra condition `status = 'AWAITING_PAYMENT' AND paymentDueBy < :limit` in the locked select. Razorpay is asked before the transaction starts (backend.md §10). |
| **Payment captured** | Lock the order. Move it from `AWAITING_PAYMENT` to `PLACED` only if it is still awaiting payment; otherwise record the payment and flag a refund (backend.md §7.5). |
| **Record payment, refund or return** | Lock the order, add up the existing rows, check the limit, insert. A return also puts stock back per line, sorted by variant ID. |
| **Dispatch** | Lock the order. Refuse if the company GSTIN is blank. Make sure the `document_sequences` row for the current financial year exists, lock it (`SELECT … FOR UPDATE`), take `nextValue`, increment it, insert the `invoices` row, update the order, write the event and notifications. |
| **Stock adjustment** | `UPDATE … SET stockOnHand = stockOnHand + :change WHERE id = :id AND stockOnHand + :change2 >= 0`. 0 rows = refused. Then read `stockOnHand`, write the movement row and the audit log. |
| **Receive purchase** | `SELECT … FROM purchases WHERE id = :id AND status = 'DRAFT' FOR UPDATE` (no row = already received or cancelled). Then per item, sorted by variant ID: stock up, `costPricePaise` updated, movement row. Then mark it received and write the audit log. |
| **Approve / reject / suspend retailer** | Lock the retailer profile; check the allowed transition; update it; review event + audit log + notification. Suspension also revokes all the user's sessions in the same transaction. |
| **Product, variant, purchase or role edit** | Optimistic: `UPDATE … SET …, version = version + 1 WHERE id = :id AND version = :expected`. 0 rows → `409 VERSION_CONFLICT`. |
| **Order status step** | `UPDATE orders SET status = :to … WHERE id = :id AND status = :from` stops double clicks and two staff members moving the same order. |
| **Send a notification** | Claim it first: `UPDATE notifications SET attempts = attempts + 1, sendAfter = :retryAt WHERE id = :id AND status = 'QUEUED' AND sendAfter <= :now`. 1 row changed = this run sends it. |

Cron scripts also take `GET_LOCK('<script name>', 0)` and stop if another run holds it.

---

## 9. Indexes for the main screens

| Screen / query | Served by |
|---|---|
| Store listing by category or brand, published only | `products(categoryId, isPublished)`, `products(brandId, isPublished)` |
| Spec filters (e.g. Wattage = 70 W) | `JSON_CONTAINS(options, '{"Wattage":"70 W"}')` after narrowing by category or brand. No index is needed for a few thousand variants. |
| Search box and suggestions | FULLTEXT on `products.searchText` for whole words, plus `LIKE '%q%'` for part numbers and short words such as "70" (FULLTEXT skips words under 3 letters). PHP removes search operators and escapes `%`, `_` and `\` in what the buyer types. |
| Home featured products | `products(isFeatured, isPublished)` |
| My orders | `orders(userId, createdAt)` |
| CRM orders by date, dashboard | `orders(createdAt)` |
| CRM orders by status / date | `orders(status, createdAt)` |
| Unpaid orders to expire | `orders(status, paymentDueBy)` |
| Retailer queue (Pending first) | `retailer_profiles(status, submittedAt)` |
| Stock history of a variant | `stock_movements(variantId, createdAt)` |
| Low-stock list | A full table scan is fine at this size (< 50k rows). If it grows, add a generated `isLowStock` column with an index. |
| Activity feed for one record | `audit_logs(entityType, entityId, createdAt)` |
| Outbox cron | `notifications(status, sendAfter)` |
| Cleanup jobs | `uploads(status, expiresAt)`, `*_sessions(expiresAt)`, `idempotency_keys(expiresAt)`, `rate_limits(expiresAt)` |

---

## 10. Starting data (`backend/database/seed.php`)

Run once per environment from the command line (SSH or cPanel Terminal), never from a web address or by cron, because it prints a password.

It must be safe to run again: permission labels are updated and Owner gets new permissions, but everything else is only added when missing. It never overwrites settings, other roles, the Owner's password or `nextValue`; resetting that would reuse invoice numbers.

1. **Permissions**, from the backend's permission list:

   | Key | Label (shown in the role editor) |
   |---|---|
   | `dashboard.view` | See the dashboard |
   | `catalog.view` | View products and stock |
   | `catalog.edit` | Add and edit products and categories; show or hide on the website |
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
   | Owner (`isSystem`) | all 19 |
   | Manager | all except `staff.manage`, `settings.manage` |
   | Sales / Orders | `dashboard.view`, `catalog.view`, `orders.view`, `orders.update_status`, `orders.cancel`, `enquiries.view`, `enquiries.manage`, `customers.view` |
   | Store / Inventory | `dashboard.view`, `catalog.view`, `catalog.edit`, `stock.adjust`, `purchases.view`, `purchases.manage`, `orders.view`, `orders.update_status` |
   | Accounts | `dashboard.view`, `catalog.view`, `cost_price.view`, `purchases.view`, `orders.view`, `payments.record`, `customers.view` |

3. **First Owner** from the name and email in the settings (`SEED_OWNER_NAME`, `SEED_OWNER_EMAIL`). A random temporary password is printed once, and `mustChangePassword` is `true`.
4. **Settings** with the defaults in §6 and the company details from info.md §1.
5. **Document sequences** `ORDER`, `PURCHASE`, `ENQUIRY` and the current financial year (`INVOICE:2026-27`), each starting at 1.
6. **Starter categories** (from the Instagram analysis in info.md §1.1). The client can change them later.
   - Wires & Cables
   - Lighting: Street lights, Flood lights, Sensors
   - Fans & Ventilation: Air circulators, Exhaust fans
   - Cooling: Air coolers
   - Panels & Distribution
7. **Starter brands:** Finolex, Polycab, Crompton, Philips, Schneider Electric, Almonard, Bharat Bijlee, Yaskawa, 3M, Secure and Siddhi Vinayak (the client confirms the list, info.md Q11).

**Demo data:** `backend/database/seed-demo.php` is for this PC, staging and the E2E tests. It refuses to run in production, and in any shop that already has products, orders, purchases, vendors, customers or a second staff member. Running it again doesn't change that shop. It adds a year of a made-up shop:

| What | How much |
|---|---|
| Products | 30 with 71 variants: 26 on the website, 3 not yet, 1 archived. Some are low or out of stock. 7 have a real photo from `demo/photos/` ([where they come from](instagram-catalogue.md)), 21 a grey square with their name, 2 none. |
| Purchases | 15 from 6 vendors: received, one draft, one cancelled |
| Buyers | 17, 9 of them retailers: approved, waiting, rejected and suspended |
| Orders | 312 in every status, with payments, refunds, returns and invoices; the newest are from today |
| Staff | One per role |
| Carts | 6, for customers and approved retailers |
| Old addresses, payment webhooks | A few renamed products, a category and a brand; one handled event per online payment |
| Logins, one-time codes, request keys | Made up and already expired. Nobody can log in with them. |

- The last three rows of the table come from `demo/DemoExtras.php`. It fills only tables that have no rows, so a shop made by an older version gets them the next time `seed-demo.php` or `start.bat` runs.
- The script prints the logins and their shared password. One of them is an Owner, so a staging site with demo data must stay password-protected.
- The company GSTIN, PAN and bank details are made up and only fill empty settings. The HSN codes and GST rates are examples; the accountant decides the real ones.
- SMS is switched off in the demo settings, because somebody may own the made-up mobile numbers.
- The dates count back from the day it runs. For fresh dates on a PC: `migrate.php --fresh`, `seed.php`, `seed-demo.php`. The first one deletes everything in the database.

---

## 11. Keeping and removing data

| Data | Keep for | Then |
|---|---|---|
| Orders, order items, invoices, payments, refunds, purchases, stock movements | **At least 8 years.** GST records must be kept about 6 years after the annual return due date; confirm with the accountant. | Archive; never delete in the app |
| Audit log | 8 years (same as the records it explains) | Archive by hand as `sv_owner`; the triggers stop the app from doing it |
| Retailer documents | While the account exists, plus the period the accountant advises | Delete the file, keep the metadata row with `status = DELETED` |
| Sessions | Until 30 days after expiry or revocation | Delete (daily job) |
| OTP challenges | 7 days | Delete (daily job) |
| Idempotency keys | 24 hours | Delete (daily job) |
| TEMP uploads | 24 hours | Delete the file and row (hourly job) |
| Notifications (outbox) | 90 days | Delete (daily job) |
| Webhook events | 2 years | Delete |

**Personal data (India DPDP Act):** the data kept is only what the flows need. If a buyer asks to delete their account:
- the user row is anonymised (name replaced, email `deleted-<id>@invalid`, mobile emptied; sessions, addresses and cart removed);
- orders and invoices are kept, because the law requires them.

---

## 12. Backups and restore

Bluehost makes customers responsible for their own backups, so we make our own.

- **Database:** a nightly `mysqldump` by cron (`--single-transaction --triggers --no-tablespaces`), compressed and encrypted, stored outside both web roots and copied **off the server**. The password sits in an options file only our account can read, not on the command line.
- **Files:** `crm-live/backend/storage/` (documents, invoices) and `crm-live/media/` (photos) are backed up the same night. There is no versioning, so a deleted file can only come back from a backup.
- **Keep:** 7 daily, 4 weekly and 12 monthly copies, off the server so they don't fill the hosting plan.
- **Restore test** once a month, and **before launch**, into a second database. Check that the row counts and the latest order match and that the triggers exist, then delete the copy, because it holds personal data.
- Shared hosting has no point-in-time recovery: anything after the last dump can be lost. Once the store takes regular orders, dump the database every few hours.

---

## 13. Rules for changing the schema

1. Add the next numbered `.sql` file and update §5 or §7 here. Test it in XAMPP and on staging, take a backup, then run `php backend/database/migrate.php` as `sv_owner`. The script records each file in `schema_migrations`. Without SSH, import the file in phpMyAdmin and add that row by hand.
2. Never edit a migration that has run in production; add a new one. MySQL saves each `CREATE` or `ALTER` at once, so a migration that fails halfway stays half done. Keep files small.
   - **The first statement failed:** nothing was saved. Fix the file and run it again.
   - **A later one failed:** `schema_migrations` keeps the name with `(half done)` behind it, and nothing else runs until that is solved. Best is to restore the backup and fix the file. The other way is to mark the file as done and finish the change in a new one; the script prints the exact command.
   - **`001` or `002` failed halfway on a new database:** the script refuses the next run, because it finds tables that no file is noted for. There is no data yet, so delete all tables and start again (on a PC: `migrate.php --fresh`).
3. **Destructive changes** (drop or rename a column) take two releases: first stop using the column, then drop it.
4. **New `NOT NULL` columns** need a default or a backfill step in the same migration.
5. Update the seed when new permissions are added. Existing roles don't get new permissions automatically; the Owner decides.
