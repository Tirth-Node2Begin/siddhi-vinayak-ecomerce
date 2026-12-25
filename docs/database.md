# Database — Siddhi Vinayak Power Solutions Store + CRM

The data model for the store and the CRM. Built from [info.md](info.md) (business rules) and [frontend.md](frontend.md) (screens and data each screen needs). [backend.md](backend.md) explains how the API reads and writes this data.

Last updated: 25 Dec 2026.

---

## 1. Decisions

| Topic | Decision |
|---|---|
| Database | **PostgreSQL 16 or newer** |
| ORM / migrations | **Prisma 7.x, pinned** (schema in §5, migrations in `prisma/migrations`). The schema below was checked with `prisma validate` on Prisma 7.10.1 (and 6.19.3). Prisma 8 (Dec 2026) replaced `validate` with a new "contract" workflow; don't upgrade to it without a separate test. |
| IDs | UUID v7 (`@default(uuid(7))`): sortable by time and not guessable. Human-facing numbers are separate (§2.3). |
| Table names | `snake_case`, plural (`product_variants`), via `@@map` |
| Column names | Prisma default camelCase (`"stockOnHand"`). Raw SQL quotes them. |
| Money | **Whole paise in `integer`** (₹1,180.00 = `118000`). Never `float`, never `decimal` in app code. A 32-bit integer holds up to ₹2.14 crore per value, which is above any single price or order here; the API rejects anything larger. |
| GST rates | Basis points in `integer` (18% = `1800`) |
| Quantities | Whole numbers (`integer`) in the product's unit (piece, metre, coil, set) |
| Time | `timestamptz`, stored in UTC and shown in IST by the frontend. Calendar-only values (invoice date, expected delivery) use `date`. |
| Mobile numbers | `+91XXXXXXXXXX` (13 characters), unique per account |
| Emails | Stored lower-case, unique per account |
| State | 2-digit GST state code (`"24"` = Gujarat), checked against the list in `src/shared/constants.ts` |
| Deleting | Business records (orders, purchases, stock movements, invoices, audit log) are **never deleted**. Products, variants, vendors and staff are archived or deactivated instead. |
| Copies on orders | Order lines copy name, SKU, HSN, price, GST rate and tax amounts, and orders copy the address and GSTIN, so old orders never change when the catalogue does. |

---

## 2. Overview

### 2.1 Areas and tables

| Area | Tables |
|---|---|
| Store accounts | `users`, `retailer_profiles`, `retailer_documents`, `retailer_review_events`, `addresses`, `user_sessions`, `otp_challenges` |
| Files | `uploads` |
| Catalogue | `categories`, `brands`, `products`, `product_images`, `product_specs`, `product_variants`, `slug_redirects` |
| Cart | `carts`, `cart_items` (guest carts live in the browser only; see frontend.md §11.3) |
| Orders and money | `orders`, `order_items`, `order_events`, `payments`, `refunds`, `payment_webhook_events`, `invoices`, `document_sequences` |
| Stock and buying | `stock_movements`, `vendors`, `purchases`, `purchase_items` |
| Staff and access | `staff`, `staff_sessions`, `roles`, `permissions`, `role_permissions` |
| System | `audit_logs`, `notifications`, `idempotency_keys`, `settings` |
| Managed by libraries (not in Prisma) | `pgboss.*` (background jobs), `rate_limits` (rate limiter) |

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
| Order | `SV-000123` | Postgres sequence `order_number_seq` | Yes |
| Purchase | `PUR-000045` | Postgres sequence `purchase_number_seq` | Yes |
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
| `SlugEntity` | `PRODUCT`, `CATEGORY`, `BRAND` |
| `StockMovementType` | `PURCHASE_RECEIVED`, `ORDER_PLACED`, `ORDER_CANCELLED`, `RETURN`, `ADJUSTMENT` |
| `AdjustmentReason` | `DAMAGED`, `COUNT_CORRECTION`, `SAMPLE`, `OTHER` |
| `PurchaseStatus` | `DRAFT`, `RECEIVED`, `CANCELLED` |
| `OrderStatus` | `AWAITING_PAYMENT`, `PLACED`, `CONFIRMED`, `PACKED`, `DISPATCHED`, `OUT_FOR_DELIVERY`, `DELIVERED`, `CANCELLED` |
| `PaymentMethod` | `ONLINE`, `COD` |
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

These are the rules that matter most. The exact columns are in the schema in §5.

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
- Only one active document per kind (partial unique index).

**addresses:** a user's saved delivery addresses. At most one default per user (partial unique index).

**user_sessions / staff_sessions:** server-side sessions.
- Only the SHA-256 hash of the cookie token is stored.
- Staff and store sessions are separate tables with separate cookies.

**otp_challenges:** one row per OTP sent.
- The code is stored as an HMAC.
- After a correct code, a one-time **verification token** (hashed) is issued. Sign-up and password reset must show it. Sign-up uploads hang off this row until the account exists.

**uploads:** every file anyone uploads.
- `isPrivate = true` for retailer documents, vendor invoices, delivery proofs and invoice PDFs. These live in the private bucket and open only through short-lived signed links.
- `TEMP` files that are never attached are deleted after `expiresAt` (24 h).

**categories:** two levels at most (enforced by the API). `slug` is unique.

**brands:** `name` and `slug` are unique.

**products:** the item a buyer sees.
- `isPublished` is the "Show on website" switch; it can be true only if the product has at least one active variant with both prices and at least one image (checked by the API before publishing).
- `archivedAt` hides the product everywhere without deleting it.
- `searchText` is rebuilt by the API on every save: name, brand, model, category, SKUs and variant labels, lower-cased. A trigram index makes search fast and forgiving with model numbers.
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

**invoices:** one GST invoice per order, created when the order is dispatched. The number comes from `document_sequences` (gapless, per financial year).

**document_sequences:** `key` such as `INVOICE:2026-27` with the next value. It is locked with `SELECT … FOR UPDATE` inside the dispatch transaction.

**stock_movements:** the stock ledger, append-only.
- `quantityChange` is signed.
- `stockAfter` is the variant stock right after this movement, so history is readable without sums.
- Each row links to the order, purchase or staff member that caused it.

**vendors:** companies stock is bought from. `gstin` is unique when present.

**purchases / purchase_items:** stock purchase entries.
- A `vendorInvoiceNumber` can appear only once per vendor among non-cancelled purchases (partial unique index).
- A received purchase is locked.

**staff / roles / permissions / role_permissions:** RBAC.
- `permissions` is seeded from code (`src/shared/permissions.ts`) and never edited in the UI.
- `roles.isSystem = true` marks the Owner role, which can't be edited or deleted.

**audit_logs:** append-only history of sensitive actions (who, what, before/after, when). The app's database user can't update or delete rows here (§7).

**notifications:** an outbox.
- Rows are written in the same transaction as the business change (e.g. order dispatched).
- A worker sends them and records the result, so a crash never loses or double-sends a message.

**idempotency_keys:** stores the response of POSTs that carry an `Idempotency-Key`, so a retried request returns the first result instead of acting twice. Kept for 24 h.

**settings:** key → JSON value (§6).

---

## 5. Prisma schema

Prisma 7 keeps the connection URL out of the schema, in `prisma.config.ts`:

```ts
// prisma.config.ts
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "tsx prisma/seed.ts" },
  datasource: { url: env("DATABASE_URL") },   // used by Migrate (sv_owner user)
});
```

The app creates the client with the Postgres driver adapter: `new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) })`, where `PrismaPg` comes from `@prisma/adapter-pg` (see backend.md §2).

```prisma
// prisma/schema.prisma — validated with Prisma 7.10.1

generator client {
  provider = "prisma-client"
  output   = "../src/generated/prisma"
}

datasource db {
  provider = "postgresql"
}

// ───────────────────────── Enums ─────────────────────────

enum UserType {
  CUSTOMER
  RETAILER
}
enum AccountStatus {
  ACTIVE
  DISABLED
}
enum RetailerStatus {
  PENDING
  APPROVED
  REJECTED
  SUSPENDED
}
enum BusinessType {
  RETAIL_SHOP
  ELECTRICAL_CONTRACTOR
  PANEL_BUILDER
  OTHER
}
enum RetailerDocumentKind {
  GST_CERTIFICATE
  PAN_CARD
  SHOP_PHOTO
  UDYAM_OR_LICENCE
}
enum SessionScope {
  FULL
  RETAILER_APPLICATION
}
enum OtpPurpose {
  SIGNUP
  PASSWORD_RESET
}
enum UploadPurpose {
  RETAILER_DOCUMENT
  PRODUCT_IMAGE
  PRODUCT_DATASHEET
  CATEGORY_IMAGE
  BRAND_LOGO
  PURCHASE_INVOICE
  DELIVERY_PROOF
  INVOICE_PDF
  COMPANY_LOGO
}
enum UploadStatus {
  TEMP
  ATTACHED
  DELETED
}
enum ProductUnit {
  PIECE
  METRE
  COIL
  SET
}
enum SlugEntity {
  PRODUCT
  CATEGORY
  BRAND
}
enum StockMovementType {
  PURCHASE_RECEIVED
  ORDER_PLACED
  ORDER_CANCELLED
  RETURN
  ADJUSTMENT
}
enum AdjustmentReason {
  DAMAGED
  COUNT_CORRECTION
  SAMPLE
  OTHER
}
enum PurchaseStatus {
  DRAFT
  RECEIVED
  CANCELLED
}
enum OrderStatus {
  AWAITING_PAYMENT
  PLACED
  CONFIRMED
  PACKED
  DISPATCHED
  OUT_FOR_DELIVERY
  DELIVERED
  CANCELLED
}
enum PaymentMethod {
  ONLINE
  COD
}
enum OrderPaymentStatus {
  UNPAID
  PAID
  REFUND_PENDING
  REFUNDED
}
enum PaymentProvider {
  RAZORPAY
  MANUAL
}
enum PaymentStatus {
  CREATED
  CAPTURED
  FAILED
}
enum DeliveryMethod {
  OWN_VEHICLE
  COURIER
  TRANSPORT
}
enum TaxType {
  INTRA_STATE
  INTER_STATE
}
enum ActorType {
  USER
  STAFF
  SYSTEM
}
enum StaffStatus {
  ACTIVE
  DEACTIVATED
}
enum NotificationChannel {
  EMAIL
  SMS
  WHATSAPP
}
enum NotificationStatus {
  QUEUED
  SENT
  FAILED
}

// ───────────────────────── Store accounts ─────────────────────────

model User {
  id                String        @id @default(uuid(7)) @db.Uuid
  type              UserType
  name              String        @db.VarChar(120)
  mobile            String        @unique @db.VarChar(13)   // +91XXXXXXXXXX
  mobileVerifiedAt  DateTime?     @db.Timestamptz(6)
  email             String        @unique @db.VarChar(254)  // lower-case
  emailVerifiedAt   DateTime?     @db.Timestamptz(6)
  passwordHash      String        @db.VarChar(255)          // argon2id
  passwordChangedAt DateTime      @default(now()) @db.Timestamptz(6)
  status            AccountStatus @default(ACTIVE)
  failedLoginCount  Int           @default(0)
  lockedUntil       DateTime?     @db.Timestamptz(6)
  lastLoginAt       DateTime?     @db.Timestamptz(6)
  createdAt         DateTime      @default(now()) @db.Timestamptz(6)
  updatedAt         DateTime      @updatedAt @db.Timestamptz(6)

  retailerProfile RetailerProfile?
  addresses       Address[]
  sessions        UserSession[]
  cart            Cart?
  orders          Order[]
  uploads         Upload[]
  orderEvents     OrderEvent[]
  auditLogs       AuditLog[]
  notifications   Notification[]

  @@index([type, createdAt])
  @@map("users")
}

model RetailerProfile {
  id              String         @id @default(uuid(7)) @db.Uuid
  userId          String         @unique @db.Uuid
  user            User           @relation(fields: [userId], references: [id], onDelete: Restrict)
  businessName    String         @db.VarChar(160)
  businessType    BusinessType
  gstin           String         @unique @db.Char(15)
  pan             String         @db.Char(10)
  addressLine1    String         @db.VarChar(160)
  addressLine2    String?        @db.VarChar(160)
  city            String         @db.VarChar(80)
  stateCode       String         @db.Char(2)
  pincode         String         @db.Char(6)
  status          RetailerStatus @default(PENDING)
  rejectionReason String?        @db.VarChar(500)
  submittedAt     DateTime       @default(now()) @db.Timestamptz(6)
  submissionCount Int            @default(1)
  reviewedAt      DateTime?      @db.Timestamptz(6)
  reviewedById    String?        @db.Uuid
  reviewedBy      Staff?         @relation("RetailerReviewedBy", fields: [reviewedById], references: [id])
  createdAt       DateTime       @default(now()) @db.Timestamptz(6)
  updatedAt       DateTime       @updatedAt @db.Timestamptz(6)

  documents    RetailerDocument[]
  reviewEvents RetailerReviewEvent[]

  @@index([status, submittedAt])
  @@map("retailer_profiles")
}

model RetailerDocument {
  id                String               @id @default(uuid(7)) @db.Uuid
  retailerProfileId String               @db.Uuid
  retailerProfile   RetailerProfile      @relation(fields: [retailerProfileId], references: [id], onDelete: Restrict)
  kind              RetailerDocumentKind
  uploadId          String               @unique @db.Uuid
  upload            Upload               @relation(fields: [uploadId], references: [id], onDelete: Restrict)
  supersededAt      DateTime?            @db.Timestamptz(6)
  createdAt         DateTime             @default(now()) @db.Timestamptz(6)

  @@index([retailerProfileId, kind])
  @@map("retailer_documents")
}

model RetailerReviewEvent {
  id                String          @id @default(uuid(7)) @db.Uuid
  retailerProfileId String          @db.Uuid
  retailerProfile   RetailerProfile @relation(fields: [retailerProfileId], references: [id], onDelete: Restrict)
  fromStatus        RetailerStatus?
  toStatus          RetailerStatus
  reason            String?         @db.VarChar(500)
  staffId           String?         @db.Uuid   // null when the retailer re-submitted
  staff             Staff?          @relation(fields: [staffId], references: [id])
  createdAt         DateTime        @default(now()) @db.Timestamptz(6)

  @@index([retailerProfileId, createdAt])
  @@map("retailer_review_events")
}

model Address {
  id          String   @id @default(uuid(7)) @db.Uuid
  userId      String   @db.Uuid
  user        User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  label       String?  @db.VarChar(40)    // "Factory", "Shop"
  contactName String   @db.VarChar(120)
  mobile      String   @db.VarChar(13)
  line1       String   @db.VarChar(160)
  line2       String?  @db.VarChar(160)
  landmark    String?  @db.VarChar(120)
  city        String   @db.VarChar(80)
  stateCode   String   @db.Char(2)
  pincode     String   @db.Char(6)
  isDefault   Boolean  @default(false)
  createdAt   DateTime @default(now()) @db.Timestamptz(6)
  updatedAt   DateTime @updatedAt @db.Timestamptz(6)

  @@index([userId])
  @@map("addresses")
}

model UserSession {
  id         String       @id @default(uuid(7)) @db.Uuid
  userId     String       @db.Uuid
  user       User         @relation(fields: [userId], references: [id], onDelete: Cascade)
  scope      SessionScope @default(FULL)
  tokenHash  String       @unique @db.Char(64)   // SHA-256 of the cookie value
  createdAt  DateTime     @default(now()) @db.Timestamptz(6)
  lastSeenAt DateTime     @default(now()) @db.Timestamptz(6)
  expiresAt  DateTime     @db.Timestamptz(6)
  revokedAt  DateTime?    @db.Timestamptz(6)
  ip         String?      @db.VarChar(45)
  userAgent  String?      @db.VarChar(300)

  @@index([userId, revokedAt])
  @@index([expiresAt])
  @@map("user_sessions")
}

model OtpChallenge {
  id                    String     @id @default(uuid(7)) @db.Uuid
  mobile                String     @db.VarChar(13)
  purpose               OtpPurpose
  codeHash              String     @db.Char(64)            // HMAC-SHA256(code, OTP_SECRET)
  attempts              Int        @default(0)
  expiresAt             DateTime   @db.Timestamptz(6)      // code valid 10 min
  verifiedAt            DateTime?  @db.Timestamptz(6)
  verificationTokenHash String?    @unique @db.Char(64)    // issued after a correct code
  tokenExpiresAt        DateTime?  @db.Timestamptz(6)      // 60 min sign-up, 15 min reset
  tokenUsedAt           DateTime?  @db.Timestamptz(6)
  ip                    String?    @db.VarChar(45)
  createdAt             DateTime   @default(now()) @db.Timestamptz(6)

  uploads Upload[]   // sign-up documents uploaded before the account exists

  @@index([mobile, purpose, createdAt])
  @@map("otp_challenges")
}

// ───────────────────────── Files ─────────────────────────

model Upload {
  id                String        @id @default(uuid(7)) @db.Uuid
  purpose           UploadPurpose
  status            UploadStatus  @default(TEMP)
  isPrivate         Boolean
  storageKey        String        @unique @db.VarChar(300)
  originalName      String        @db.VarChar(200)
  mimeType          String        @db.VarChar(100)          // detected from content, not the name
  sizeBytes         Int
  sha256            String        @db.Char(64)
  width             Int?
  height            Int?
  uploadedByStaffId String?       @db.Uuid
  uploadedByStaff   Staff?        @relation(fields: [uploadedByStaffId], references: [id])
  uploadedByUserId  String?       @db.Uuid
  uploadedByUser    User?         @relation(fields: [uploadedByUserId], references: [id])
  otpChallengeId    String?       @db.Uuid
  otpChallenge      OtpChallenge? @relation(fields: [otpChallengeId], references: [id])
  expiresAt         DateTime?     @db.Timestamptz(6)        // TEMP files deleted after this
  createdAt         DateTime      @default(now()) @db.Timestamptz(6)

  retailerDocument RetailerDocument?
  productImage     ProductImage?
  productDatasheet Product?   @relation("ProductDatasheet")
  categoryImage    Category?
  brandLogo        Brand?
  purchaseInvoice  Purchase?
  deliveryProof    Order?
  invoicePdf       Invoice?

  @@index([status, expiresAt])
  @@map("uploads")
}

// ───────────────────────── Catalogue ─────────────────────────

model Category {
  id           String     @id @default(uuid(7)) @db.Uuid
  parentId     String?    @db.Uuid
  parent       Category?  @relation("CategoryTree", fields: [parentId], references: [id], onDelete: Restrict)
  children     Category[] @relation("CategoryTree")
  name         String     @db.VarChar(80)
  slug         String     @unique @db.VarChar(100)
  description  String?    @db.VarChar(500)
  imageUploadId String?   @unique @db.Uuid
  imageUpload  Upload?    @relation(fields: [imageUploadId], references: [id])
  sortOrder    Int        @default(0)
  isActive     Boolean    @default(true)
  createdAt    DateTime   @default(now()) @db.Timestamptz(6)
  updatedAt    DateTime   @updatedAt @db.Timestamptz(6)

  products Product[]

  @@index([parentId, sortOrder])
  @@map("categories")
}

model Brand {
  id           String   @id @default(uuid(7)) @db.Uuid
  name         String   @unique @db.VarChar(80)
  slug         String   @unique @db.VarChar(100)
  logoUploadId String?  @unique @db.Uuid
  logoUpload   Upload?  @relation(fields: [logoUploadId], references: [id])
  sortOrder    Int      @default(0)
  isActive     Boolean  @default(true)
  createdAt    DateTime @default(now()) @db.Timestamptz(6)
  updatedAt    DateTime @updatedAt @db.Timestamptz(6)

  products Product[]

  @@map("brands")
}

model Product {
  id                String      @id @default(uuid(7)) @db.Uuid
  name              String      @db.VarChar(200)
  slug              String      @unique @db.VarChar(220)
  brandId           String      @db.Uuid
  brand             Brand       @relation(fields: [brandId], references: [id], onDelete: Restrict)
  categoryId        String      @db.Uuid
  category          Category    @relation(fields: [categoryId], references: [id], onDelete: Restrict)
  modelNumber       String?     @db.VarChar(80)
  shortDescription  String?     @db.VarChar(300)
  description       String?     // plain text with line breaks; no HTML
  hsnCode           String      @db.VarChar(8)       // 4, 6 or 8 digits
  gstRateBp         Int                              // 1800 = 18%
  unit              ProductUnit
  isFeatured        Boolean     @default(false)      // shown on the home page
  isPublished       Boolean     @default(false)      // "Show on website"
  publishedAt       DateTime?   @db.Timestamptz(6)
  archivedAt        DateTime?   @db.Timestamptz(6)
  datasheetUploadId String?     @unique @db.Uuid
  datasheetUpload   Upload?     @relation("ProductDatasheet", fields: [datasheetUploadId], references: [id])
  searchText        String      @default("")         // rebuilt by the API on every save
  version           Int         @default(1)
  updatedById       String?     @db.Uuid
  updatedBy         Staff?      @relation("ProductUpdatedBy", fields: [updatedById], references: [id])
  createdAt         DateTime    @default(now()) @db.Timestamptz(6)
  updatedAt         DateTime    @updatedAt @db.Timestamptz(6)

  images   ProductImage[]
  specs    ProductSpec[]
  variants ProductVariant[]

  @@index([categoryId, isPublished])
  @@index([brandId, isPublished])
  @@index([isFeatured, isPublished])
  @@index([searchText(ops: raw("gin_trgm_ops"))], type: Gin)
  @@map("products")
}

model ProductImage {
  id        String          @id @default(uuid(7)) @db.Uuid
  productId String          @db.Uuid
  product   Product         @relation(fields: [productId], references: [id], onDelete: Cascade)
  variantId String?         @db.Uuid               // set if the photo shows one variant only
  variant   ProductVariant? @relation(fields: [variantId], references: [id], onDelete: SetNull)
  uploadId  String          @unique @db.Uuid
  upload    Upload          @relation(fields: [uploadId], references: [id], onDelete: Restrict)
  alt       String?         @db.VarChar(200)
  sortOrder Int             @default(0)

  @@index([productId, sortOrder])
  @@map("product_images")
}

model ProductSpec {
  id        String  @id @default(uuid(7)) @db.Uuid
  productId String  @db.Uuid
  product   Product @relation(fields: [productId], references: [id], onDelete: Cascade)
  name      String  @db.VarChar(80)
  value     String  @db.VarChar(200)
  sortOrder Int     @default(0)

  @@index([productId, sortOrder])
  @@map("product_specs")
}

model ProductVariant {
  id                 String   @id @default(uuid(7)) @db.Uuid
  productId          String   @db.Uuid
  product            Product  @relation(fields: [productId], references: [id], onDelete: Restrict)
  sku                String   @unique @db.VarChar(40)
  label              String   @db.VarChar(120)     // "70 W · 5700 K", "1.5 sq mm · Red · 90 m coil"
  options            Json     @default("{}")       // {"Wattage":"70 W","Colour temperature":"5700 K"}
  mrpPaise           Int?
  customerPricePaise Int?                          // excluding GST; empty until a manager sets it
  retailerPricePaise Int?                          // excluding GST, ≤ customer price; set together with it
  costPricePaise     Int?                          // latest purchase cost, excluding GST
  stockOnHand        Int      @default(0)
  lowStockLevel      Int      @default(0)
  isActive           Boolean  @default(true)
  sortOrder          Int      @default(0)
  version            Int      @default(1)
  createdAt          DateTime @default(now()) @db.Timestamptz(6)
  updatedAt          DateTime @updatedAt @db.Timestamptz(6)

  images         ProductImage[]
  cartItems      CartItem[]
  orderItems     OrderItem[]
  purchaseItems  PurchaseItem[]
  stockMovements StockMovement[]

  @@index([productId, sortOrder])
  @@index([options(ops: JsonbPathOps)], type: Gin)
  @@map("product_variants")
}

model SlugRedirect {
  id        String     @id @default(uuid(7)) @db.Uuid
  entity    SlugEntity
  oldSlug   String     @db.VarChar(220)
  entityId  String     @db.Uuid
  createdAt DateTime   @default(now()) @db.Timestamptz(6)

  @@unique([entity, oldSlug])
  @@map("slug_redirects")
}

// ───────────────────────── Cart ─────────────────────────

model Cart {
  id        String     @id @default(uuid(7)) @db.Uuid
  userId    String     @unique @db.Uuid
  user      User       @relation(fields: [userId], references: [id], onDelete: Cascade)
  updatedAt DateTime   @updatedAt @db.Timestamptz(6)
  items     CartItem[]

  @@map("carts")
}

model CartItem {
  id        String         @id @default(uuid(7)) @db.Uuid
  cartId    String         @db.Uuid
  cart      Cart           @relation(fields: [cartId], references: [id], onDelete: Cascade)
  variantId String         @db.Uuid
  variant   ProductVariant @relation(fields: [variantId], references: [id], onDelete: Cascade)
  quantity  Int
  seenUnitPricePaise Int?  // price the buyer last saw — only for the "Price updated" notice, never for charging
  addedAt   DateTime       @default(now()) @db.Timestamptz(6)

  @@unique([cartId, variantId])
  @@map("cart_items")
}

// ───────────────────────── Orders and money ─────────────────────────

model Order {
  id                     String             @id @default(uuid(7)) @db.Uuid
  orderNumber            String             @unique @db.VarChar(20)   // SV-000123
  userId                 String             @db.Uuid
  user                   User               @relation(fields: [userId], references: [id], onDelete: Restrict)
  buyerType              UserType                                     // copy at order time
  status                 OrderStatus
  paymentMethod          PaymentMethod
  paymentStatus          OrderPaymentStatus @default(UNPAID)
  paymentDueBy           DateTime?          @db.Timestamptz(6)        // AWAITING_PAYMENT only

  // Totals in paise (all copies, never recalculated)
  subtotalPaise          Int                // sum of item taxable values
  deliveryChargePaise    Int                @default(0)  // taxable
  deliveryGstRateBp      Int                @default(0)
  cgstPaise              Int                @default(0)
  sgstPaise              Int                @default(0)
  igstPaise              Int                @default(0)
  roundOffPaise          Int                @default(0)  // may be negative
  totalPaise             Int
  taxType                TaxType
  placeOfSupplyStateCode String             @db.Char(2)

  // Delivery address (copy)
  shipName               String             @db.VarChar(120)
  shipMobile             String             @db.VarChar(13)
  shipLine1              String             @db.VarChar(160)
  shipLine2              String?            @db.VarChar(160)
  shipLandmark           String?            @db.VarChar(120)
  shipCity               String             @db.VarChar(80)
  shipStateCode          String             @db.Char(2)
  shipPincode            String             @db.Char(6)

  // Invoice details (copy)
  invoiceGstin           String?            @db.Char(15)
  invoiceBusinessName    String?            @db.VarChar(160)
  customerNote           String?            @db.VarChar(500)

  // Lifecycle
  placedAt               DateTime?          @db.Timestamptz(6)
  confirmedAt            DateTime?          @db.Timestamptz(6)
  packedAt               DateTime?          @db.Timestamptz(6)
  dispatchedAt           DateTime?          @db.Timestamptz(6)
  outForDeliveryAt       DateTime?          @db.Timestamptz(6)
  deliveredAt            DateTime?          @db.Timestamptz(6)
  cancelledAt            DateTime?          @db.Timestamptz(6)
  cancelledBy            ActorType?
  cancelReason           String?            @db.VarChar(300)

  // Current delivery details (history in order_events)
  deliveryMethod         DeliveryMethod?
  carrierName            String?            @db.VarChar(80)
  trackingNumber         String?            @db.VarChar(60)   // tracking / LR / docket
  vehicleNumber          String?            @db.VarChar(20)
  ewayBillNumber         String?            @db.Char(12)      // required at dispatch above ₹50,000
  expectedDeliveryDate   DateTime?          @db.Date
  receiverName           String?            @db.VarChar(120)
  deliveryProofUploadId  String?            @unique @db.Uuid
  deliveryProofUpload    Upload?            @relation(fields: [deliveryProofUploadId], references: [id])

  version                Int                @default(1)
  createdAt              DateTime           @default(now()) @db.Timestamptz(6)
  updatedAt              DateTime           @updatedAt @db.Timestamptz(6)

  items          OrderItem[]
  events         OrderEvent[]
  payments       Payment[]
  refunds        Refund[]
  invoice        Invoice?
  stockMovements StockMovement[]
  notifications  Notification[]

  @@index([userId, createdAt])
  @@index([status, createdAt])
  @@index([paymentStatus, createdAt])
  @@index([status, paymentDueBy])
  @@map("orders")
}

model OrderItem {
  id             String         @id @default(uuid(7)) @db.Uuid
  orderId        String         @db.Uuid
  order          Order          @relation(fields: [orderId], references: [id], onDelete: Restrict)
  variantId      String         @db.Uuid
  variant        ProductVariant @relation(fields: [variantId], references: [id], onDelete: Restrict)
  productName    String         @db.VarChar(200)
  variantLabel   String         @db.VarChar(120)
  sku            String         @db.VarChar(40)
  hsnCode        String         @db.VarChar(8)
  unit           ProductUnit
  quantity       Int
  unitPricePaise Int            // excluding GST, for this buyer type
  gstRateBp      Int
  taxablePaise   Int            // unitPrice × quantity
  cgstPaise      Int            @default(0)
  sgstPaise      Int            @default(0)
  igstPaise      Int            @default(0)
  totalPaise     Int            // taxable + taxes
  returnedQuantity Int          @default(0)

  @@index([orderId])
  @@index([variantId])
  @@map("order_items")
}

model OrderEvent {
  id             String       @id @default(uuid(7)) @db.Uuid
  orderId        String       @db.Uuid
  order          Order        @relation(fields: [orderId], references: [id], onDelete: Restrict)
  fromStatus     OrderStatus?
  toStatus       OrderStatus?             // null for notes/payment events
  kind           String       @db.VarChar(30)   // STATUS_CHANGE | NOTE | PAYMENT | REFUND | RETURN
  note           String?      @db.VarChar(500)
  data           Json?                    // e.g. delivery details at dispatch
  visibleToBuyer Boolean      @default(true)
  actorType      ActorType
  staffId        String?      @db.Uuid
  staff          Staff?       @relation(fields: [staffId], references: [id])
  userId         String?      @db.Uuid
  user           User?        @relation(fields: [userId], references: [id])
  createdAt      DateTime     @default(now()) @db.Timestamptz(6)

  @@index([orderId, createdAt])
  @@map("order_events")
}

model Payment {
  id                String          @id @default(uuid(7)) @db.Uuid
  orderId           String          @db.Uuid
  order             Order           @relation(fields: [orderId], references: [id], onDelete: Restrict)
  provider          PaymentProvider
  providerOrderId   String?         @unique @db.VarChar(40)   // Razorpay order_…
  providerPaymentId String?         @unique @db.VarChar(40)   // Razorpay pay_…
  amountPaise       Int
  status            PaymentStatus
  method            String?         @db.VarChar(20)           // upi, card, netbanking, cash, bank_transfer
  failureReason     String?         @db.VarChar(300)
  capturedAt        DateTime?       @db.Timestamptz(6)
  recordedById      String?         @db.Uuid                  // MANUAL payments
  recordedBy        Staff?          @relation(fields: [recordedById], references: [id])
  reference         String?         @db.VarChar(80)           // UTR / receipt no. for MANUAL
  createdAt         DateTime        @default(now()) @db.Timestamptz(6)
  updatedAt         DateTime        @updatedAt @db.Timestamptz(6)

  refunds Refund[]

  @@index([orderId])
  @@index([status, createdAt])
  @@map("payments")
}

model Refund {
  id              String   @id @default(uuid(7)) @db.Uuid
  orderId         String   @db.Uuid
  order           Order    @relation(fields: [orderId], references: [id], onDelete: Restrict)
  paymentId       String?  @db.Uuid
  payment         Payment? @relation(fields: [paymentId], references: [id])
  amountPaise     Int
  gatewayRefundId String?  @unique @db.VarChar(40)   // Razorpay rfnd_…
  note            String?  @db.VarChar(300)
  recordedById    String   @db.Uuid
  recordedBy      Staff    @relation(fields: [recordedById], references: [id])
  createdAt       DateTime @default(now()) @db.Timestamptz(6)

  @@index([orderId])
  @@map("refunds")
}

model PaymentWebhookEvent {
  id          String          @id @default(uuid(7)) @db.Uuid
  provider    PaymentProvider
  eventId     String          @unique @db.VarChar(80)   // x-razorpay-event-id
  eventType   String          @db.VarChar(60)
  payload     Json
  receivedAt  DateTime        @default(now()) @db.Timestamptz(6)
  processedAt DateTime?       @db.Timestamptz(6)
  error       String?         @db.VarChar(500)

  @@index([processedAt])
  @@map("payment_webhook_events")
}

model Invoice {
  id            String   @id @default(uuid(7)) @db.Uuid
  orderId       String   @unique @db.Uuid
  order         Order    @relation(fields: [orderId], references: [id], onDelete: Restrict)
  invoiceNumber String   @unique @db.VarChar(16)   // SV/26-27/00001
  financialYear String   @db.Char(7)               // 2026-27
  sequence      Int
  invoiceDate   DateTime @db.Date
  pdfUploadId   String?  @unique @db.Uuid          // filled by the worker after rendering
  pdfUpload     Upload?  @relation(fields: [pdfUploadId], references: [id])
  createdAt     DateTime @default(now()) @db.Timestamptz(6)

  @@unique([financialYear, sequence])
  @@map("invoices")
}

model DocumentSequence {
  key       String   @id @db.VarChar(40)    // INVOICE:2026-27
  nextValue Int      @default(1)
  updatedAt DateTime @updatedAt @db.Timestamptz(6)

  @@map("document_sequences")
}

// ───────────────────────── Stock and buying ─────────────────────────

model StockMovement {
  id               String            @id @default(uuid(7)) @db.Uuid
  variantId        String            @db.Uuid
  variant          ProductVariant    @relation(fields: [variantId], references: [id], onDelete: Restrict)
  type             StockMovementType
  quantityChange   Int                              // + in, − out; never 0
  stockAfter       Int                              // variant stock right after this row
  adjustmentReason AdjustmentReason?
  note             String?           @db.VarChar(300)
  orderId          String?           @db.Uuid
  order            Order?            @relation(fields: [orderId], references: [id])
  purchaseId       String?           @db.Uuid
  purchase         Purchase?         @relation(fields: [purchaseId], references: [id])
  staffId          String?           @db.Uuid
  staff            Staff?            @relation(fields: [staffId], references: [id])
  createdAt        DateTime          @default(now()) @db.Timestamptz(6)

  @@index([variantId, createdAt])
  @@index([orderId])
  @@index([purchaseId])
  @@map("stock_movements")
}

model Vendor {
  id            String   @id @default(uuid(7)) @db.Uuid
  name          String   @db.VarChar(160)
  contactPerson String?  @db.VarChar(120)
  mobile        String?  @db.VarChar(13)
  email         String?  @db.VarChar(254)
  gstin         String?  @unique @db.Char(15)
  addressLine1  String?  @db.VarChar(160)
  city          String?  @db.VarChar(80)
  stateCode     String?  @db.Char(2)
  pincode       String?  @db.Char(6)
  notes         String?  @db.VarChar(500)
  isActive      Boolean  @default(true)
  createdAt     DateTime @default(now()) @db.Timestamptz(6)
  updatedAt     DateTime @updatedAt @db.Timestamptz(6)

  purchases Purchase[]

  @@index([name])
  @@map("vendors")
}

model Purchase {
  id                  String         @id @default(uuid(7)) @db.Uuid
  purchaseNumber      String         @unique @db.VarChar(20)   // PUR-000045
  vendorId            String         @db.Uuid
  vendor              Vendor         @relation(fields: [vendorId], references: [id], onDelete: Restrict)
  vendorInvoiceNumber String         @db.VarChar(40)
  vendorInvoiceDate   DateTime       @db.Date
  status              PurchaseStatus @default(DRAFT)
  subtotalPaise       Int            @default(0)
  taxPaise            Int            @default(0)
  totalPaise          Int            @default(0)
  invoiceUploadId     String?        @unique @db.Uuid
  invoiceUpload       Upload?        @relation(fields: [invoiceUploadId], references: [id])
  notes               String?        @db.VarChar(500)
  createdById         String         @db.Uuid
  createdBy           Staff          @relation("PurchaseCreatedBy", fields: [createdById], references: [id])
  receivedById        String?        @db.Uuid
  receivedBy          Staff?         @relation("PurchaseReceivedBy", fields: [receivedById], references: [id])
  receivedAt          DateTime?      @db.Timestamptz(6)
  cancelledAt         DateTime?      @db.Timestamptz(6)
  version             Int            @default(1)
  createdAt           DateTime       @default(now()) @db.Timestamptz(6)
  updatedAt           DateTime       @updatedAt @db.Timestamptz(6)

  items          PurchaseItem[]
  stockMovements StockMovement[]

  @@index([status, createdAt])
  @@index([vendorId, createdAt])
  @@map("purchases")
}

model PurchaseItem {
  id             String         @id @default(uuid(7)) @db.Uuid
  purchaseId     String         @db.Uuid
  purchase       Purchase       @relation(fields: [purchaseId], references: [id], onDelete: Cascade)
  variantId      String         @db.Uuid
  variant        ProductVariant @relation(fields: [variantId], references: [id], onDelete: Restrict)
  quantity       Int
  costPricePaise Int            // per unit, excluding GST
  gstRateBp      Int
  taxablePaise   Int
  taxPaise       Int
  totalPaise     Int

  @@index([purchaseId])
  @@index([variantId])
  @@map("purchase_items")
}

// ───────────────────────── Staff and access ─────────────────────────

model Staff {
  id                 String      @id @default(uuid(7)) @db.Uuid
  name               String      @db.VarChar(120)
  email              String      @unique @db.VarChar(254)
  mobile             String?     @db.VarChar(13)
  passwordHash       String      @db.VarChar(255)
  mustChangePassword Boolean     @default(true)
  roleId             String      @db.Uuid
  role               Role        @relation(fields: [roleId], references: [id], onDelete: Restrict)
  status             StaffStatus @default(ACTIVE)
  failedLoginCount   Int         @default(0)
  lockedUntil        DateTime?   @db.Timestamptz(6)
  lastLoginAt        DateTime?   @db.Timestamptz(6)
  deactivatedAt      DateTime?   @db.Timestamptz(6)
  createdAt          DateTime    @default(now()) @db.Timestamptz(6)
  updatedAt          DateTime    @updatedAt @db.Timestamptz(6)

  sessions          StaffSession[]
  reviewedRetailers RetailerProfile[]     @relation("RetailerReviewedBy")
  reviewEvents      RetailerReviewEvent[]
  updatedProducts   Product[]             @relation("ProductUpdatedBy")
  purchasesCreated  Purchase[]            @relation("PurchaseCreatedBy")
  purchasesReceived Purchase[]            @relation("PurchaseReceivedBy")
  stockMovements    StockMovement[]
  orderEvents       OrderEvent[]
  paymentsRecorded  Payment[]
  refundsRecorded   Refund[]
  uploads           Upload[]
  auditLogs         AuditLog[]
  settingsUpdated   Setting[]

  @@index([roleId])
  @@map("staff")
}

model StaffSession {
  id         String    @id @default(uuid(7)) @db.Uuid
  staffId    String    @db.Uuid
  staff      Staff     @relation(fields: [staffId], references: [id], onDelete: Cascade)
  tokenHash  String    @unique @db.Char(64)
  createdAt  DateTime  @default(now()) @db.Timestamptz(6)
  lastSeenAt DateTime  @default(now()) @db.Timestamptz(6)
  expiresAt  DateTime  @db.Timestamptz(6)          // absolute limit (12 h)
  revokedAt  DateTime? @db.Timestamptz(6)
  ip         String?   @db.VarChar(45)
  userAgent  String?   @db.VarChar(300)

  @@index([staffId, revokedAt])
  @@index([expiresAt])
  @@map("staff_sessions")
}

model Role {
  id          String   @id @default(uuid(7)) @db.Uuid
  name        String   @unique @db.VarChar(60)
  description String?  @db.VarChar(200)
  isSystem    Boolean  @default(false)   // Owner: locked
  createdAt   DateTime @default(now()) @db.Timestamptz(6)
  updatedAt   DateTime @updatedAt @db.Timestamptz(6)

  staff       Staff[]
  permissions RolePermission[]

  @@map("roles")
}

model Permission {
  key         String  @id @db.VarChar(60)   // e.g. "orders.update_status"
  module      String  @db.VarChar(40)       // groups the role editor
  label       String  @db.VarChar(120)      // plain words shown in the CRM
  description String? @db.VarChar(200)
  sortOrder   Int     @default(0)

  roles RolePermission[]

  @@map("permissions")
}

model RolePermission {
  roleId        String     @db.Uuid
  role          Role       @relation(fields: [roleId], references: [id], onDelete: Cascade)
  permissionKey String     @db.VarChar(60)
  permission    Permission @relation(fields: [permissionKey], references: [key], onDelete: Cascade)

  @@id([roleId, permissionKey])
  @@map("role_permissions")
}

// ───────────────────────── System ─────────────────────────

model AuditLog {
  id         String    @id @default(uuid(7)) @db.Uuid
  actorType  ActorType
  staffId    String?   @db.Uuid
  staff      Staff?    @relation(fields: [staffId], references: [id])
  userId     String?   @db.Uuid
  user       User?     @relation(fields: [userId], references: [id])
  action     String    @db.VarChar(60)    // e.g. "variant.prices_changed"
  entityType String    @db.VarChar(40)    // e.g. "product_variant"
  entityId   String    @db.VarChar(40)
  before     Json?
  after      Json?
  ip         String?   @db.VarChar(45)
  userAgent  String?   @db.VarChar(300)
  requestId  String?   @db.VarChar(40)
  createdAt  DateTime  @default(now()) @db.Timestamptz(6)

  @@index([entityType, entityId, createdAt])
  @@index([staffId, createdAt])
  @@index([createdAt])
  @@map("audit_logs")
}

model Notification {
  id        String              @id @default(uuid(7)) @db.Uuid
  channel   NotificationChannel
  template  String              @db.VarChar(60)    // e.g. "order.dispatched"
  to        String              @db.VarChar(254)   // email or +91 mobile
  userId    String?             @db.Uuid
  user      User?               @relation(fields: [userId], references: [id])
  orderId   String?             @db.Uuid
  order     Order?              @relation(fields: [orderId], references: [id])
  payload   Json
  status    NotificationStatus  @default(QUEUED)
  attempts  Int                 @default(0)
  lastError String?             @db.VarChar(500)
  sendAfter DateTime            @default(now()) @db.Timestamptz(6)
  sentAt    DateTime?           @db.Timestamptz(6)
  createdAt DateTime            @default(now()) @db.Timestamptz(6)

  @@index([status, sendAfter])
  @@map("notifications")
}

model IdempotencyKey {
  scope          String   @db.VarChar(120)   // "user:<id>:POST /store/orders"
  key            String   @db.VarChar(80)    // UUID sent by the client
  requestHash    String   @db.Char(64)       // same key + different body = error
  responseStatus Int?
  responseBody   Json?
  createdAt      DateTime @default(now()) @db.Timestamptz(6)
  expiresAt      DateTime @db.Timestamptz(6) // 24 h

  @@id([scope, key])
  @@index([expiresAt])
  @@map("idempotency_keys")
}

model Setting {
  key         String   @id @db.VarChar(60)
  value       Json
  updatedById String?  @db.Uuid
  updatedBy   Staff?   @relation(fields: [updatedById], references: [id])
  updatedAt   DateTime @updatedAt @db.Timestamptz(6)

  @@map("settings")
}
```

---

## 6. Settings (`settings` table)

Each key holds one JSON object. The shapes are defined as Zod schemas in `src/shared/schemas/settings.ts` and validated on every save.

| Key | Shape (example values) | Who can see it |
|---|---|---|
| `company` | `{ legalName: "Siddhi Vinayak Power Solutions Pvt. Ltd.", gstin, pan, stateCode: "24", address: {...}, phone: "+919998320254", whatsapp: "+919998320254", email: "info@siddhivinayak.cloud", bank: { name, accountNumber, ifsc, branch }, logoUploadId }` | Public: name, address, phone, WhatsApp, email. Bank details: invoices and CRM only. |
| `invoice` | `{ prefix: "SV", footerNote, terms }` | CRM |
| `pricing` | `{ customerDisplay: "INCL_GST", retailerDisplay: "PLUS_GST", allowedGstRatesBp: [0, 500, 1800, 4000] }` (info.md Q1; GST rates to be confirmed by the accountant) | Public: display modes |
| `delivery` | `{ flatChargePaise: 0, freeAboveTaxablePaise: 0, gstRateBp: 1800, serviceablePincodePrefixes: [] }` (empty list = all India; info.md Q4) | Public |
| `payments` | `{ onlineEnabled: true, codEnabled: false, codPincodePrefixes: ["394", "395"], paymentWindowMinutes: 30 }` (info.md Q2) | Public: enabled methods |
| `orders` | `{ buyerCanCancelUntil: "CONFIRMED", buyerCancelReasons: [...], staffCancelReasons: [...], roundTotalToRupee: true }` | Public: buyer reasons |
| `retailers` | `{ rejectReasons: ["GST certificate is not clear", "PAN does not match GSTIN", ...] }` | CRM |
| `notifications` | `{ smsEnabled: true, whatsappEnabled: false, staffAlertEmails: [] }` (info.md Q7) | CRM |

Settings are read through a cached service (`settings:public` tag; see frontend.md §4.2). Every change is written to `audit_logs`.

---

## 7. Hand-written SQL (things Prisma can't express)

Put these in the migration that creates the tables: generate it with `prisma migrate dev --create-only`, add the SQL, then apply. Prisma doesn't track CHECK constraints, sequences or partial indexes.

**Every time a new migration is generated, review it and delete any `DROP` of the objects below.** Names start with `ck_`, `px_` or `seq` so they are easy to spot, and a CI script fails if a migration drops a `px_`/`ck_` object. If a later Prisma version supports partial indexes natively, move them into the schema.

```sql
-- Extensions
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Human-facing number sequences
CREATE SEQUENCE IF NOT EXISTS order_number_seq START 1;
CREATE SEQUENCE IF NOT EXISTS purchase_number_seq START 1;

-- Users and retailers
ALTER TABLE users ADD CONSTRAINT ck_users_mobile  CHECK (mobile ~ '^\+91[6-9][0-9]{9}$');
ALTER TABLE users ADD CONSTRAINT ck_users_email_lower CHECK (email = lower(email));
ALTER TABLE retailer_profiles ADD CONSTRAINT ck_rp_gstin
  CHECK (gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$');
ALTER TABLE retailer_profiles ADD CONSTRAINT ck_rp_pan_matches_gstin
  CHECK (pan = substring(gstin from 3 for 10));
ALTER TABLE retailer_profiles ADD CONSTRAINT ck_rp_pincode CHECK (pincode ~ '^[1-9][0-9]{5}$');
ALTER TABLE retailer_profiles ADD CONSTRAINT ck_rp_rejection_reason
  CHECK (status <> 'REJECTED' OR "rejectionReason" IS NOT NULL);

CREATE UNIQUE INDEX px_retailer_documents_active_kind
  ON retailer_documents ("retailerProfileId", kind) WHERE "supersededAt" IS NULL;

-- Addresses: one default per user
CREATE UNIQUE INDEX px_addresses_one_default
  ON addresses ("userId") WHERE "isDefault";
ALTER TABLE addresses ADD CONSTRAINT ck_addr_pincode CHECK (pincode ~ '^[1-9][0-9]{5}$');

-- Catalogue
ALTER TABLE products ADD CONSTRAINT ck_products_gst  CHECK ("gstRateBp" BETWEEN 0 AND 4000);
ALTER TABLE products ADD CONSTRAINT ck_products_hsn  CHECK ("hsnCode" ~ '^[0-9]{4}([0-9]{2}){0,2}$');
-- prices are either both empty (not priced yet) or both set and above 0
ALTER TABLE product_variants ADD CONSTRAINT ck_pv_prices_together
  CHECK (("customerPricePaise" IS NULL) = ("retailerPricePaise" IS NULL));
ALTER TABLE product_variants ADD CONSTRAINT ck_pv_prices_positive
  CHECK ("customerPricePaise" IS NULL OR ("customerPricePaise" > 0 AND "retailerPricePaise" > 0));
ALTER TABLE product_variants ADD CONSTRAINT ck_pv_retailer_le_customer
  CHECK ("retailerPricePaise" <= "customerPricePaise");
ALTER TABLE product_variants ADD CONSTRAINT ck_pv_mrp
  CHECK ("mrpPaise" IS NULL OR "mrpPaise" >= "customerPricePaise");
ALTER TABLE product_variants ADD CONSTRAINT ck_pv_stock_non_negative CHECK ("stockOnHand" >= 0);
ALTER TABLE product_variants ADD CONSTRAINT ck_pv_low_stock CHECK ("lowStockLevel" >= 0);
ALTER TABLE product_variants ADD CONSTRAINT ck_pv_cost CHECK ("costPricePaise" IS NULL OR "costPricePaise" >= 0);

-- Cart
ALTER TABLE cart_items ADD CONSTRAINT ck_cart_qty CHECK (quantity BETWEEN 1 AND 9999);

-- Orders
ALTER TABLE orders ADD CONSTRAINT ck_orders_total_non_negative CHECK ("totalPaise" >= 0);
ALTER TABLE orders ADD CONSTRAINT ck_orders_ewaybill CHECK ("ewayBillNumber" IS NULL OR "ewayBillNumber" ~ '^[0-9]{12}$');
ALTER TABLE orders ADD CONSTRAINT ck_orders_tax_split CHECK (
  ("taxType" = 'INTRA_STATE' AND "igstPaise" = 0) OR
  ("taxType" = 'INTER_STATE' AND "cgstPaise" = 0 AND "sgstPaise" = 0));
ALTER TABLE orders ADD CONSTRAINT ck_orders_cancel_reason
  CHECK (status <> 'CANCELLED' OR ("cancelledAt" IS NOT NULL AND "cancelledBy" IS NOT NULL));
ALTER TABLE order_items ADD CONSTRAINT ck_oi_qty CHECK (quantity > 0);
ALTER TABLE order_items ADD CONSTRAINT ck_oi_returned CHECK ("returnedQuantity" BETWEEN 0 AND quantity);
ALTER TABLE order_items ADD CONSTRAINT ck_oi_math CHECK ("taxablePaise" = "unitPricePaise" * quantity);

-- Payments and refunds
ALTER TABLE payments ADD CONSTRAINT ck_pay_amount CHECK ("amountPaise" > 0);
ALTER TABLE refunds  ADD CONSTRAINT ck_ref_amount CHECK ("amountPaise" > 0);

-- Stock
ALTER TABLE stock_movements ADD CONSTRAINT ck_sm_nonzero CHECK ("quantityChange" <> 0);
ALTER TABLE stock_movements ADD CONSTRAINT ck_sm_after CHECK ("stockAfter" >= 0);
ALTER TABLE stock_movements ADD CONSTRAINT ck_sm_adjust_reason
  CHECK (type <> 'ADJUSTMENT' OR "adjustmentReason" IS NOT NULL);

-- Purchases: a vendor invoice number once per vendor (ignoring cancelled ones)
CREATE UNIQUE INDEX px_purchases_vendor_invoice
  ON purchases ("vendorId", "vendorInvoiceNumber") WHERE status <> 'CANCELLED';
ALTER TABLE purchase_items ADD CONSTRAINT ck_pi_qty CHECK (quantity > 0);
ALTER TABLE purchase_items ADD CONSTRAINT ck_pi_cost CHECK ("costPricePaise" >= 0);
```

### 7.1 Database users

| DB user | Rights | Used by |
|---|---|---|
| `sv_owner` | Owns the schema; runs migrations | `prisma migrate deploy` in CI/CD only |
| `sv_app` | `SELECT, INSERT, UPDATE, DELETE` on app tables, **minus `UPDATE, DELETE` on `audit_logs` and `stock_movements`**; `USAGE` on sequences | The web app and the worker |
| `sv_readonly` | `SELECT` only | Backups, ad-hoc reports |

```sql
REVOKE UPDATE, DELETE ON audit_logs, stock_movements FROM sv_app;
```

The two append-only tables can't be changed by the application, even by a bug.

---

## 8. Transactions and locking

Each of these happens in **one transaction** (`prisma.$transaction(async (tx) => …)`, READ COMMITTED). If any step fails, nothing is saved. The step-by-step logic is in [backend.md §7](backend.md).

| Operation | Locking rule |
|---|---|
| **Place order** | For each line, sorted by variant ID to avoid deadlocks: `UPDATE product_variants SET "stockOnHand" = "stockOnHand" - $qty, version = version + 1 WHERE id = $id AND "isActive" AND "stockOnHand" >= $qty RETURNING "stockOnHand"`. **No row returned = out of stock → roll back.** The order, items, stock movements (`stockAfter` from `RETURNING`), order event, notification rows and the cart clear-out are written in the same transaction. |
| **Cancel order** | `SELECT … FROM orders WHERE id = $id FOR UPDATE`, check the status is cancellable, add stock back per line with `ORDER_CANCELLED` movements, write the event and notifications. |
| **Expire unpaid order** | Same as cancel, with the extra condition `status = 'AWAITING_PAYMENT' AND "paymentDueBy" < now()` in the locked select. |
| **Payment captured** | Lock the order. Move it from `AWAITING_PAYMENT` to `PLACED` only if it is still awaiting payment; otherwise record the payment and flag a refund (backend.md §7.5). |
| **Dispatch** | Lock the order. Lock `document_sequences` for the current financial year (`SELECT … FOR UPDATE`), take `nextValue`, increment it, insert the `invoices` row, update the order, write the event and notifications. |
| **Stock adjustment** | Conditional `UPDATE … SET "stockOnHand" = "stockOnHand" + $change WHERE id = $id AND "stockOnHand" + $change >= 0 RETURNING …`, then the movement row and the audit log. |
| **Receive purchase** | `SELECT … FROM purchases WHERE id = $id AND status = 'DRAFT' FOR UPDATE` (no row = already received or cancelled). Then per item: stock up, `costPricePaise` updated, movement row. Then mark it received and write the audit log. |
| **Approve / reject / suspend retailer** | Lock the retailer profile; check the allowed transition; update it; review event + audit log + notification. Suspension also revokes all the user's sessions in the same transaction. |
| **Product / variant edit** | Optimistic: `UPDATE … WHERE id = $id AND version = $expected`. 0 rows → `409 VERSION_CONFLICT`. |
| **Order status step** | `UPDATE orders SET status = $to … WHERE id = $id AND status = $expectedFrom` stops double clicks and two staff members moving the same order. |

---

## 9. Indexes for the main screens

| Screen / query | Served by |
|---|---|
| Store listing by category or brand, published only | `products(categoryId, isPublished)`, `products(brandId, isPublished)` |
| Spec filters (e.g. Wattage = 70 W) | GIN `product_variants(options jsonb_path_ops)` with `options @> '{"Wattage":"70 W"}'` |
| Search box and suggestions | GIN trigram on `products.searchText` (`ILIKE '%q%'` and `word_similarity`) |
| Home featured products | `products(isFeatured, isPublished)` |
| My orders | `orders(userId, createdAt)` |
| CRM orders by status / date | `orders(status, createdAt)` |
| Unpaid orders to expire | `orders(status, paymentDueBy)` |
| Retailer queue (Pending first) | `retailer_profiles(status, submittedAt)` |
| Stock history of a variant | `stock_movements(variantId, createdAt)` |
| Low-stock list | Sequential scan of `product_variants` is fine at this size (< 50k rows). Add `CREATE INDEX … WHERE "stockOnHand" <= "lowStockLevel"` if it grows. |
| Activity feed for one record | `audit_logs(entityType, entityId, createdAt)` |
| Outbox worker | `notifications(status, sendAfter)` |
| Cleanup jobs | `uploads(status, expiresAt)`, `*_sessions(expiresAt)`, `idempotency_keys(expiresAt)` |

---

## 10. Seed data (`prisma/seed.ts`)

Run once per environment; it must be safe to run again (upsert).

1. **Permissions**, from `src/shared/permissions.ts`:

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
   | Owner (`isSystem`) | all 17 |
   | Manager | all except `staff.manage`, `settings.manage` |
   | Sales / Orders | `dashboard.view`, `catalog.view`, `orders.view`, `orders.update_status`, `orders.cancel`, `customers.view` |
   | Store / Inventory | `dashboard.view`, `catalog.view`, `catalog.edit`, `stock.adjust`, `purchases.view`, `purchases.manage`, `orders.view`, `orders.update_status` |
   | Accounts | `dashboard.view`, `catalog.view`, `cost_price.view`, `purchases.view`, `orders.view`, `payments.record`, `customers.view` |

3. **First Owner** from `SEED_OWNER_EMAIL` and `SEED_OWNER_NAME`. A random temporary password is printed once, and `mustChangePassword` is `true`.
4. **Settings** with the defaults in §6 and the company details from info.md §1.
5. **Document sequence** for the current financial year (`INVOICE:2026-27`, `nextValue: 1`).
6. **Starter categories** (from the Instagram analysis in info.md §1.1). The client can change them later.
   - Wires & Cables
   - Lighting: Street lights, Flood lights, Sensors
   - Fans & Ventilation: Air circulators, Exhaust fans
   - Cooling: Air coolers
   - Panels & Distribution
7. **Starter brands:** Finolex, Polycab, Crompton, Philips, Schneider Electric, Almonard, Bharat Bijlee, Yaskawa, 3M, Secure and Siddhi Vinayak (the client confirms the list, info.md Q11).

`prisma/seed-demo.ts` (development and E2E tests only) adds sample products with variants, one customer, one approved retailer, one pending retailer and one staff member per role.

---

## 11. Keeping and removing data

| Data | Keep for | Then |
|---|---|---|
| Orders, order items, invoices, payments, refunds, purchases, stock movements | **At least 8 years.** GST records must be kept about 6 years after the annual return due date; confirm with the accountant. | Archive; never delete in the app |
| Audit log | 8 years (same as the records it explains) | Archive |
| Retailer documents | While the account exists, plus the period the accountant advises | Delete the file, keep the metadata row with `status = DELETED` |
| Sessions | Until 30 days after expiry or revocation | Delete (daily job) |
| OTP challenges | 7 days | Delete (daily job) |
| Idempotency keys | 24 hours | Delete (daily job) |
| TEMP uploads | 24 hours | Delete the file and row (hourly job) |
| Notifications (outbox) | 90 days | Delete (daily job) |
| Webhook events | 2 years | Delete |

**Personal data (India DPDP Act):** the data kept is only what the flows need. If a buyer asks to delete their account:
- the user row is anonymised (name, email and mobile replaced; sessions, addresses and cart removed);
- orders and invoices are kept, because the law requires them.

---

## 12. Backups and restore

- **Nightly `pg_dump`** (custom format, compressed), encrypted, copied to a **separate** storage bucket or account from the app's file storage.
- **Keep:** 7 daily, 4 weekly and 12 monthly copies.
- **File storage:** the private bucket (retailer documents, invoices) has versioning turned on.
- **Restore test** once a month, and **before launch**, into a scratch database. Check that the row counts and the latest order match.
- Add point-in-time recovery (WAL archiving) once the store takes regular orders.

---

## 13. Rules for changing the schema

1. Change `schema.prisma`, run `prisma migrate dev --create-only`, read the SQL, add any hand-written SQL (§7), remove unwanted `DROP`s, then apply.
2. Never edit a migration that has run in production; add a new one.
3. **Destructive changes** (drop or rename a column) take two releases: first stop using the column, then drop it.
4. **New `NOT NULL` columns** need a default or a backfill step in the same migration.
5. Update the seed when new permissions are added. Existing roles don't get new permissions automatically; the Owner decides.
