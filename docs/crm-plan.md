# CRM build plan

How the CRM at `/crm` gets built, in what order, and what has to be settled first. The rules, screens, endpoints and tables are already defined in [info.md](info.md), [frontend.md](frontend.md), [backend.md](backend.md), [database.md](database.md) and [color-theme.md](color-theme.md). This plan points to them and doesn't repeat them.

For CRM work, this order replaces backend.md §17 and frontend.md §18. Those build the store first.

Status: proposed 26 Dec 2026, not started. Work happens on the `Keshav` branch.

---

## 1. Approach

- **One module at a time, finished top to bottom:** service, API, screen and tests together. Each step ends with something staff could use.
- **Permissions from the first screen.** Every new endpoint adds a row to one permission test, which calls it as each default role and expects success or 403.
- **The CRM doesn't wait for the store.** Orders and retailer applications normally come from the store, so demo data stands in for them until checkout and sign-up exist.

---

## 2. Steps

| # | Step | What gets built | Done when |
|---|---|---|---|
| 1 | **Foundation** (shared with the store) | Next.js app, the full database schema with its hand-written SQL, seed data, the `route()` wrapper, error format, activity-log writer, colour tokens and basic UI components, `start.bat` | The app starts on desktop and phone, `/api/v1/health` answers, and the seed can run twice safely |
| 2 | **Login and shell** | Staff login, lockout, forced password change, sidebar filtered by permission, "not allowed" page | Each default role logs in and sees only its own menu |
| 3 | **Admin** | Staff, roles, settings, activity log | The last Owner can't be removed; deactivating someone signs them out at once |
| 4 | **Catalogue** | Uploads, categories, brands, products, photos, specs, variants, prices, "Show on website" | A product can't be published until it has a photo, a variant and prices; retailer price above customer price is refused |
| 5 | **Stock** | Inventory, stock history, adjustments, vendors, purchases (draft, then receive) | Receiving twice adds stock once; the movement history always adds up to the stock number |
| 6 | **Orders** | List, detail, status steps, dispatch details, GST invoice and packing slip PDFs, cancel, payments, refunds, returns | Two staff can't move the same order twice; invoice numbers have no gaps when orders are dispatched at the same moment |
| 7 | **People** | Customers, retailer review with documents side by side, approve, reject, suspend | Suspending signs the retailer out; documents open only for allowed roles |
| 8 | **Dashboard and messages** | Dashboard tiles, background worker, email and SMS sending | Tiles match the lists they open; a failed message is retried and never sent twice |
| 9 | **Final checks** | Full browser tests of the CRM flows in info.md §12, accessibility, security headers, backup and restore test | Everything passes on a fresh database |

Admin comes early because every later step needs real roles to test against, and invoices need the company settings. The dashboard comes late because it counts things from every other module.

### Checks at the end of every step

1. Lint, type-check, unit tests, database tests and a production build.
2. The new screens used by hand in a browser, at desktop and phone width.
3. Affected docs updated, then commit and push to `Keshav`.

---

## 3. Who owns what

The store and the CRM share one codebase, so the shared parts need one owner at a time.

| Part | Owner |
|---|---|
| Step 1: `prisma/`, `src/shared/`, `src/server/http/`, `src/components/ui/`, app config | CRM work builds it first, then merges it to `main` before store work starts |
| `src/app/crm/`, `src/app/api/v1/crm/`, `src/components/crm/`, staff login, stock, purchases, order status steps, invoices, retailer review | CRM |
| `src/app/(store)/`, `/auth`, `/store` and `/account` endpoints, cart, checkout, Razorpay | Store |

After step 1, a change to the database schema or `src/shared/` gets its own small commit and is merged to `main` quickly.

---

## 4. Problems found in the docs, and the proposed fix

| # | Problem | Proposed fix | Step |
|---|---|---|---|
| 1 | **An undelivered order has no way out.** Cancelling stops at Packed and returns need Delivered, so a parcel the buyer refuses stays Dispatched forever and its stock never comes back. | Add "Came back undelivered" from Dispatched or Out for delivery: stock goes back, the order ends as Cancelled, and the accountant issues the credit note. **Needs a decision.** | 6 |
| 2 | Placing an order raises the variant's `version` (database.md §8). Staff editing a popular item would keep getting "someone else changed this". | Stock changes don't touch `version`. The edit form never saves stock, so nothing is lost. | 1 |
| 3 | Editing a role sends a `version` (backend.md §8.12), but the `roles` table has no such column. | Add the column. | 1 |
| 4 | Login cookies are HTTPS-only (`__Host-`, `Secure`), and the origin check allows one address. Login from a phone on `http://<LAN-IP>` would fail. | In development only: a plain cookie name, and the LAN address is allowed. Production stays as documented. | 1 |
| 5 | `import "server-only"` throws outside Next.js, so the worker, seed and tests can't load the services. | Map it to an empty module for those three. | 1 |
| 6 | Dispatch uses up a permanent invoice number, even if the company GSTIN is still blank. | Refuse to dispatch until the GSTIN is filled in under Settings. | 6 |

---

## 5. Technical choices that differ from the docs

| Docs say | Plan | Why |
|---|---|---|
| Docker Postgres and Testcontainers | The Postgres 19 already installed on the development PC, with a separate test database | Docker isn't installed. Production should run the same major version. |
| S3 storage everywhere | A local folder in development, S3 in production, behind the same `storage.ts` | No storage account exists yet. Private files go through the same permission check either way. |
| TanStack Table | A plain table component | The server already sorts, filters and pages every list. |
| Background worker from the start | Added in step 8 | Until then invoices render when first opened (backend.md §7.8 allows this), and messages wait in the outbox table. |

Prisma is pinned to 7.10.1, as database.md requires. Installing it without a version now brings in Prisma 8.

---

## 6. Needed from people

| What | From | Needed by | Until then |
|---|---|---|---|
| Local Postgres admin password, or a ready database and user | Whoever set up the PC | Step 1 | Step 1 can't finish |
| Decision on undelivered orders (§4, row 1) | Client | Step 6 | Built as proposed |
| May Store staff see what was paid on purchases? (backend.md §6.1) | Client | Step 5 | Yes, as the docs are written |
| Company GSTIN, bank details, logo file (info.md Q11) | Client | Step 6 | Clearly fake demo values |
| GST rates, GST on delivery charges, e-invoicing (backend.md §7.2, §7.8) | Accountant | Step 6 | Defaults in database.md §6 |
| Email account, and SMS sender registration (DLT), which can take several days | Client | Step 8 | Messages stay in the outbox |

---

## 7. Not in this plan

The public store, checkout and Razorpay, and everything info.md §11 lists as phase 2.
