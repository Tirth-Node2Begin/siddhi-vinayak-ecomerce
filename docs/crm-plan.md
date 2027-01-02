# CRM build plan

How the CRM at `/crm` gets built, in what order, and what has to be settled first. The rules, screens, endpoints and tables are already defined in [info.md](info.md), [frontend.md](frontend.md), [backend.md](backend.md), [database.md](database.md), [color-theme.md](color-theme.md) and [crm-style.md](crm-style.md). This plan points to them and doesn't repeat them.

For CRM work, this order replaces backend.md §17 and frontend.md §18. Those build the store first.

Status, 26 Dec 2026: step 1 is built on the new stack (static Next.js pages, core PHP, MySQL) and runs on this PC. The Bluehost half of step 1 waits for the cPanel login (section 6). Work happens on the `Keshav` branch.

Status, 28 Dec 2026: Products (part of step 4) is built from the screens to MySQL. From step 2 it brought along the staff login, lockout, logout, the menu by permission and the "not allowed" page. Still open in step 2: changing a password, also the forced change, and telling the owner when an account is locked. Categories and brands followed on 29 Dec.

Status, 28 Dec 2026: Customers and Retailers (step 7) are built from the screens to MySQL: the customer directory with order history, the review queue, the private documents and approve, reject, suspend and reactivate. The page of one order (part of step 6) reads the database, because the order history leads to it; the order list and moving an order are still open. Decisions put their messages in the outbox; sending them is step 8.

Status, 29 Dec 2026: Categories and Brands are built from the screens to MySQL, which completes the screens of step 4: the two-level tree with moves and guarded deletion, brands with logo and active switch, old addresses that redirect, and product search that follows every rename. Categories have no active switch, because the API plan has none.

Status, 1 Jan 2027: the Brands pages and Settings → Notifications are removed at the client's request, with the brand endpoints of the staff API ([backend.md](backend.md) §8.8). A product keeps its brand, but staff can't change it. The saved notification settings still apply, but staff can't change who gets the alerts. The code is in git before that day.

Status, 2 Jan 2027: the order list, the status steps, dispatch with the invoice number, and cancelling (step 6) work on MySQL, and orders from the website arrive there. The order counts of the dashboard are live; its sales chart is still sample data. Open in step 6: payments, refunds, returns, and the invoice and packing slip PDFs.

Status, 29 Dec 2026: Admin (step 3) is built from the screens to MySQL: staff, roles, settings and the activity log. Step 2 is complete with it: changing a password, the forced change after a temporary one, and the message to the owner when an account is locked. That message waits in the outbox; sending is step 8. Payments, delivery, order and message settings are saved and checked, and start to work with the steps that use them.

---

## 1. Approach

- **One module at a time, finished top to bottom:** PHP service, API, screen and tests together. Each step after the first ends with something staff could use.
- **Prove the hosting first.** Step 1 ends with a small version running on Bluehost, so a hosting limit shows up before anything depends on it.
- **Permissions from the first screen.** Every new endpoint adds a row to one permission test, which calls the PHP API as each default role and expects success or 403. Hiding things in the browser is not a check.
- **The CRM doesn't wait for the store.** Orders and retailer applications normally come from the store, so demo data stands in for them until checkout and sign-up exist. The demo script starts in step 1, each step adds the records it needs, and it never runs on production.

---

## 2. Steps

Step 3 includes the [Admin implementation prompt](crm-admin-prompt.md) with subagent assignments for Staff, Roles, Settings, Activity log and the account password flow from step 2.

Step 4 includes the [CRM Products implementation prompt](crm-products-prompt.md), [instructions for running it with subagents](crm-products-subagents.md) and the [Categories and Brands implementation prompt](crm-categories-brands-prompt.md).

Step 5 includes the [Stock implementation prompt](crm-stock-prompt.md) with subagent assignments for Inventory, Purchases and Vendors.

Step 7 includes the [Customers and Retailers implementation prompt](crm-customers-retailers-prompt.md) with subagent assignments for both pages and the PHP API.

| # | Step | What gets built | Done when |
|---|---|---|---|
| 1 | **Foundation** (shared with the store) | Static Next.js app in `frontend/`, PHP API in `backend/`, the full MySQL schema as numbered `.sql` files, starting data and demo data, request handling (login check, permission, validation, errors), file uploads, activity-log writer, colour tokens, the CRM components and the CRM layout with sample data, `start.bat`, a staging site on Bluehost | The app starts on desktop and phone; `/api/v1/health` answers on this PC and on Bluehost; the starting data can run twice safely; every check in section 5 has an answer |
| 2 | **Login and shell** | Staff login, lockout, forced password change, sidebar filtered by permission, "not allowed" page | Each default role logs in and sees only its own menu; a CRM address opened without a login shows no data and goes to the login page |
| 3 | **Admin** | Staff, roles, settings, activity log | The last Owner can't be removed; deactivating someone signs them out at once |
| 4 | **Catalogue** | Categories, products, photos, specs, variants, prices, "Show on website" | A product can't be published until it has a photo, a variant and prices; a retailer price above the customer price is refused |
| 5 | **Stock** | Inventory, stock history, adjustments, vendors, purchases (draft, then receive) | Receiving twice adds stock once; the movement history always adds up to the stock number |
| 6 | **Orders** | List, detail, status steps, dispatch details, GST invoice and packing slip PDFs, cancel, payments, refunds, returns | Two staff can't move the same order twice; invoice numbers have no gaps when orders are dispatched at the same moment |
| 7 | **People** | Customers, retailer review with documents side by side, approve, reject, suspend | Suspending signs the retailer out; documents open only for allowed roles |
| 8 | **Dashboard and messages** | Dashboard tiles, email and SMS sending right after a change is saved, cron scripts for retries and clean-up | Tiles match the lists they open; cron retries a failed message; a page request and cron running together don't both send the same message |
| 9 | **Final checks** | Browser tests of the CRM side of flows 2, 5, 7, 8 and 9 in info.md §12, accessibility, security headers in `.htaccess`, nightly backup with a copy off the server, restore test | Everything passes on a fresh database, on this PC and on the Bluehost staging site |

Admin comes early because every later step needs real roles to test against, and invoices need the company settings. The dashboard comes late because it counts things from every other module.

In step 8, messages queued before sending was switched on are marked as skipped, so old and demo messages don't go out.

### Checks at the end of every step

1. Frontend: lint, type-check, Vitest and `npm run build` (the static export). Backend: PHPUnit, including the database tests. Both sides run the shared validation test cases.
2. "At the same moment" tests send parallel HTTP requests to Apache, because PHPUnit alone runs one request at a time.
3. The new screens used by hand in a browser, at desktop and phone width.
4. The step uploaded to the staging site, affected docs updated, then commit and push to `Keshav`.

---

## 3. Who owns what

The store and the CRM share one codebase, so the shared parts need one owner at a time.

| Part | Owner |
|---|---|
| Step 1: `backend/database/`, `backend/public/`, the shared parts of `backend/src/` (request handling, sessions, permissions, uploads, activity log), `frontend/src/shared/`, `frontend/src/components/ui/`, `shared-tests/`, app config | CRM work builds it first, then merges it to `main` before store work starts |
| `frontend/src/app/crm/`, `frontend/src/components/crm/`, the `/crm` endpoints and their services, stock, purchases, order status steps, invoices, retailer review, message sending, clean-up and backup scripts | CRM |
| `frontend/src/app/(store)/`, the `/auth`, `/retailer-application`, `/store`, `/account` and `/webhooks` endpoints, the PHP file behind public product pages, sitemap, cart, checkout, Razorpay, expiry of unpaid orders | Store |

After step 1, a change to the database (always a new numbered `.sql` file), the shared PHP code or `frontend/src/shared/` gets its own small commit and is merged to `main` quickly.

---

## 4. Problems found in the docs, and the fix

| # | Problem | Fix | Step |
|---|---|---|---|
| 1 | **An undelivered order had no way out.** Cancelling stops at Packed and returns need Delivered, so a parcel the buyer refuses stayed Dispatched forever and its stock never came back. | "Came back undelivered" from Dispatched or Out for delivery: stock goes back, the order ends as Cancelled, a paid order is marked for refund, and the accountant issues the credit note. **The client should confirm (info.md Q17).** | 6 |
| 2 | Placing an order raised the variant's `version`. Staff editing a popular item would keep getting "someone else changed this". | Stock changes don't touch `version` (database.md §8). | 1 |
| 3 | Editing a role sends a `version`, but the `roles` table had no such column. | Column added (database.md §5). | 1 |
| 4 | Login cookies are HTTPS-only and the origin check allows one address, so login from a phone on `http://<LAN-IP>` would fail. | In development only: a plain cookie name, and PHP compares the origin with the host name `next dev` forwards. Production stays strict. | 1 |
| 5 | Dispatch uses up a permanent invoice number, even if the company GSTIN is still blank. | Refuse to dispatch until the GSTIN is filled in under Settings. | 6 |

---

## 5. Check these early

Each of these could change the design. Bluehost's help pages don't answer the ones marked **Bluehost**, so they are tried on the real account in step 1.

| # | Check | Where | If it fails | Result |
|---|---|---|---|---|
| 1 | Exact MySQL or MariaDB version, and the tables load without errors. | Bluehost | Adjust the SQL before any data exists | Everything runs on MariaDB 10.11 and on MySQL 8.0.46, with PHP 8.2 and 8.5 (this PC). Bluehost's version is still unknown. |
| 2 | `CREATE TRIGGER` is allowed. Some hosts refuse it, and the append-only tables depend on it. | Bluehost | Only the PHP code protects those tables | Expect a refusal: a standard MySQL 8 doesn't allow it either. What to do then: database.md §7 |
| 3 | PUT, PATCH and DELETE requests get through | Bluehost | Send them as POST with an `X-HTTP-Method-Override` header | Works on this PC |
| 4 | A clean product URL: `.htaccess` → PHP → exported page, with the right title, a real 404 and a 308 redirect. Proved with one dummy product. | This PC, then Bluehost | Use `/product/?slug=…` addresses, which rank less well in search | Works on this PC with a demo product, also when the slug has other capitals or no slash at the end (tested with a stand-in for the exported page, which comes with the store) |
| 5 | `.env`, `backend/` and private files can't be opened by URL, and PHP doesn't run inside `media/` | Bluehost | Must be fixed before any real document is uploaded | |
| 6 | PHP can reach Razorpay and the SMS provider, and can send email over SMTP | Bluehost | Ask Bluehost support, or use an email service with an HTTPS API | |
| 7 | Cron runs a PHP script every 15 minutes, and `mysqldump` works from cron | Bluehost | Back up with a PHP script instead | |
| 8 | `next dev` forwards `/api` for GET and POST with `trailingSlash` on | This PC | Set `skipTrailingSlashRedirect` | It answered every call with a redirect. With `skipTrailingSlashRedirect` in development, all methods get through. |
| 9 | XAMPP has the `gd`, `intl` and `zip` extensions on (they are off on this PC), and Composer is installed (it isn't) | This PC | `start.bat` says what is missing | Solved: `scripts/local.mjs` runs XAMPP's programs with our own settings and downloads Composer (backend.md §16) |
| 10 | Dompdf prints ₹, and a long invoice fits the memory and time limits | Step 6 | Use a font that has ₹; split the invoice into pages | |

---

## 6. Needed from people

| What | From | Needed by | Until then |
|---|---|---|---|
| Bluehost cPanel login (files, databases, phpMyAdmin, cron, PHP version, SSL) | Client | Step 1 | Work goes on on this PC, but step 1 can't be closed |
| Hostinger login to change the domain's DNS, and a list of the current email records | Client | Step 1 for the staging subdomain, launch for the main domain | A temporary Bluehost address, if the plan gives one |
| Confirm how undelivered orders end (§4, row 1) | Client | Step 6 | Built as described |
| May Store staff see what was paid on purchases? (backend.md §6.1) | Client | Step 5 | Yes, as the docs are written |
| Company GSTIN, bank details, logo file (info.md Q11) | Client | Step 6 | Clearly fake demo values |
| GST rates, GST on delivery charges, e-invoicing (backend.md §7.2, §7.8) | Accountant | Step 6 | Defaults in database.md §6 |
| Mailbox with an SMTP login, SMS account and sender registration (DLT), which can take several days | Client | Step 8 | Messages stay in the outbox |
| A place off the server for backups | Client | Step 9 | Copies downloaded by hand |

---

## 7. Not in this plan

The public store, checkout and Razorpay, and everything info.md §11 lists as phase 2. Pointing the live domain at Bluehost happens at launch; the email records (MX, SPF, DKIM) must be kept.
