# Siddhi Vinayak Power Solutions Pvt. Ltd. — Online Store + CRM

Project brief. Read this before building anything. Last updated: 26 Dec 2026.

---

## 1. The business

| | |
|---|---|
| Company | Siddhi Vinayak Power Solutions Pvt. Ltd. |
| What they are | Industrial electrical products supplier **and** electrical contractor |
| Taglines | "Powering Industries Efficiently!" · "24/7 Industrial Power Solutions" |
| Address | Shop No. 7, First Floor, Shreeji Aastha Complex, Palsana–Bardoli Road, Palsana, Surat, Gujarat – 394315 |
| Phone | +91 99983 20254 |
| Email | info@siddhivinayak.cloud |
| Instagram | [@siddhi_vinayak_power_solutions](https://www.instagram.com/siddhi_vinayak_power_solutions/) |
| Domain | `siddhivinayak.cloud`: registered at Hostinger, currently parked (no website yet). The website will be hosted on Bluehost, so the domain's DNS must point there, keeping any existing email records (MX, SPF, DKIM). |

### 1.1 What the Instagram profile shows (checked 23 Dec 2026)

See the [31 December profile and post review](instagram-catalogue.md) for additional categories, source links and CRM data requirements. Use the [website integration prompt](storefront-integration-prompt.md) for the two PHP backends and shared MySQL database.

The 12 public posts (15–22 Dec 2026) show a B2B industrial electrical business, not a consumer electronics shop. Its hashtags include #B2B, #ElectricalContractors, #PanelBuilders and #IndustrialProcurement.

**Products (these will be sold on the website):**

| Category | Items seen | Notes for the catalogue |
|---|---|---|
| Wires & cables | Finolex wires & cables for house, panel and industrial wiring; FR, FR-LSH, HFFR and solar types | Variants by size (sq mm), colour and coil length |
| Lighting | LED street lights, RAW CRS70 and DESIRE CRS100 models (IP66, 120° beam) | Variants by wattage and colour temperature |
| | LED flood light AGNI CRF60/A (IP66, aluminium body, polycarbonate cover, 120° beam) | Variants by wattage and colour temperature |
| | Microwave motion sensor for warehouses, corridors, staircases and restrooms: range 1–8 m, time 10 s–12 min, light level 3–2000 lux | |
| Fans & ventilation | Almonard pedestal air circulator: 90° oscillation, aluminium blades, double ball bearings. 450 / 600 / 750 mm sweep, 100 / 180 / 250 W, 1440 rpm | Variants by sweep size |
| | Industrial exhaust fans (low noise, energy-efficient) | |
| Cooling | Siddhi Vinayak Industrial Air Cooler (their own brand): high air throw, caster wheels | |
| Panels & distribution | Three-phase distribution cabinets, starter panels, LT/HT panels | Often made to order. See open question Q3 |

**Brands** on their delivery-truck graphic: Schneider Electric, Crompton, Yaskawa, Polycab, Secure, Almonard, 3M, Philips and Bharat Bijlee. Finolex appears in a post. The image is low resolution and a few logos could not be read, so the full list must be confirmed with the client.

**Services** (contract work, not items for the cart):
- 11 kV switchyards; HT/EHT substation erection and maintenance
- Transformer installation, testing and oil filtration
- LT/HT panel installation
- Cable laying, termination and jointing
- Earthing systems
- Industrial machinery wiring
- Electrical liaisoning and consulting
- Street-light pole installation and maintenance
- A fixed-price package example: oil filtration for 315–800 kVA (11 kV / 415 V) transformers, testing of 9 earthing pits, and VCB and ACB servicing for **₹75,999 + GST**.

**Who buys:** factories and industrial units in the Palsana/Surat belt, electrical contractors, panel builders and electrical shops.

**Brand look:**
- Colours: red (main), black/charcoal and white. Measured from the logo on Instagram: red #BE1622, grey #707070, dark #161616. **The website is red and white only** (decided by the owner, 1 Jan 2027). The CRM keeps charcoal and greys beside the red. The full theme for both is in [color-theme.md](color-theme.md). Confirm the values against the original logo file (Q11).
- Logo: The website and CRM use the [circular Siddhi Vinayak logo](../siddhi-vinayak-hd.png) recreated from the supplied image without branch or contact details. Each app serves a 192 px copy from `public/images/siddhi-vinayak.webp` and uses the same artwork for its favicon.
- Tone: practical and technical, with spec tables, IP ratings and wattages. The site should feel like a dependable industrial supplier, not a gadget store.

---

## 2. What we are building

One website in two parts, on one domain. The pages are a static Next.js site; a PHP API with a MySQL database does the work behind them (section 10):

1. **Online store (website).** Public. Visitors browse products and see prices; customers and retailers buy.
2. **CRM.** Staff only, at `/crm`. There is no separate admin site: the owner and staff do everything here (products, stock, purchases, orders, delivery tracking, retailer approvals, staff and roles).

### 2.1 Words used in this project

| Word | Meaning |
|---|---|
| **Customer** | A normal buyer. Signs up and can buy straight away. Sees the customer price. |
| **Retailer** | A business buyer (shop, contractor or reseller). Signs up with PAN/GST details and can log in only after staff approve them. Sees the lower retailer price. The original brief also called this role "supplier"; we use "Retailer" so it is not confused with Vendor. |
| **Vendor** | A company Siddhi Vinayak buys stock from (a distributor or brand). Used only in the CRM Purchases screens. |
| **Staff** | People who log in to the CRM. What each one can do depends on their role. |
| **Variant** | One buyable version of a product, e.g. "Air circulator, 600 mm" or "1.5 sq mm, red, 90 m coil". Each variant has its own SKU, prices and stock. |

### 2.2 Assumptions (confirm with client)

- "Supplier" in the brief means Retailer.
- "Purchase the product" in the CRM means buying stock from vendors.
- A customer or retailer must be logged in to place an order (no guest checkout).
- There is one store/warehouse (Palsana).

---

## 3. Users, sign-up and pricing

| Who | How they get an account | Approval | Price they see |
|---|---|---|---|
| Visitor (not logged in) | None | None | Customer price. Must log in to buy. |
| Customer | Signs up on the website | None; active immediately | Customer price |
| Retailer | Signs up on the website with business documents | Staff must approve | Retailer price, once approved |
| Staff | Created by the Owner in the CRM; no public sign-up | None | CRM screens allowed by their role |

### 3.1 Sign-up

The sign-up page asks one question first: **"Are you buying for yourself, or for your business (shop / contractor)?"** The answer opens the customer form or the retailer form.

**Customer:** name, mobile, email and password. Mobile verified by OTP. The account is active straight away.

**Retailer:** the form has two short steps so it doesn't feel crowded.

*Step 1, Contact:* contact person's name, mobile (OTP), email and password.

*Step 2, Business:*

| Field | Rule |
|---|---|
| Business / shop name | Required |
| Business type | Retail shop / Electrical contractor / Panel builder / Other |
| GSTIN | Required. 15 characters; check the format and the check digit |
| GST certificate | Upload, required |
| PAN | Required. Format `AAAAA9999A`; must match characters 3–12 of the GSTIN |
| PAN card image | Upload, required |
| Shop / business photo | Upload, required |
| Business address | Address line, city, state, 6-digit pincode |
| Udyam / trade licence | Upload, optional |

Uploads accept PDF, JPG or PNG up to 5 MB each. The file type is checked from the file's content, not just its name.

After submitting, the retailer sees: *"Thank you. We are checking your documents. You can log in once your account is approved. We will email and SMS you."*

### 3.2 Retailer account status

| Status | What it means | Can they shop? |
|---|---|---|
| Pending | Submitted, waiting for staff | No. Logging in shows the application status page: "Your account is under review." |
| Approved | Staff checked the documents | Yes, at retailer prices |
| Rejected | Staff found a problem | No. Logging in shows the reason, with an **Edit and re-submit** button that returns the application to Pending |
| Suspended | Staff switched the account off later | No |

- Every status change records who made it, when and why.
- The retailer gets an email (and SMS, if chosen; see Q7) when approved or rejected.
- Each mobile number, email address and GSTIN can belong to only one account.

### 3.3 Pricing rules

- Every variant has an MRP (optional; shown struck through), a **customer price** and a **retailer price**.
- The retailer price must be less than or equal to the customer price. The CRM refuses to save otherwise.
- **The server picks the price** from the logged-in account's type. The retailer price is never sent to a visitor's or customer's browser, not even hidden in page data or API responses. The static page files contain no prices, stock or personal data; the browser asks the server for them after the page opens.
- Cart and checkout totals are recalculated on the server when the order is placed. Prices sent by the browser are never trusted.
- Each order line keeps a copy of the unit price, GST rate and totals at the moment of ordering, so later price changes never alter old orders.
- A suspended retailer is signed out at once and no longer gets retailer prices anywhere, including the cart.
- **GST:** every product has an HSN code and a GST rate, used for all its variants. When the delivery address is in Gujarat, the tax is split into CGST + SGST; for other states it is IGST. Whether prices are shown with or without GST is open question Q1.
- Money is stored as whole paise (integers), never as decimals.

---

## 4. Online store pages

| Page | What it does |
|---|---|
| Home | Short introduction, main categories, featured products and services |
| Category listing | Products in a category. Filters: brand, price, key specs (wattage, sweep size, cable size). Sorting. |
| Search | By product name, brand, model number or SKU |
| Product page | Photos, brand, model, variant picker, the right price for this user, stock status ("In stock" / "Only 3 left" / "Out of stock"), spec table, datasheet download (optional), quantity, **Add to cart** |
| Cart | Items, quantities, GST, delivery charge, total |
| Checkout | Delivery address, GSTIN for the invoice (pre-filled for retailers), payment, **Place order** |
| Order placed | Order number and what happens next |
| My account | Orders, order tracking, addresses, profile, password. Retailers also see their business details. |
| Order detail / tracking | Status timeline, delivery details entered by staff, GST invoice download |
| Log in / Sign up / Forgot password | As described in section 3 |
| Retailer application status | For pending or rejected retailers |
| About, Contact | Company details, map, phone number and email, shown as text |
| Policies | Terms, Privacy, Shipping, Returns & Refunds, Cancellation. Indian payment gateways require these pages before they activate an account. |

Other rules:
- Out-of-stock variants can't be added to the cart, and the quantity can't be more than the stock.
- Only products switched to **Show on website** in the CRM appear in the store.

---

## 5. CRM modules

The CRM lives at `/crm` and has its own staff login. Staff accounts are kept apart from customer accounts, so a customer or retailer login can never see or change CRM data. The CRM's page files are public, like the rest of the static site, but they contain no data: the server checks the staff login before sending any.

Ctrl+K opens the CRM search. The dashboard has search in its top bar. Other staff pages place it below the title. On list pages, one Filters button to the right opens all available filters.

### 5.1 Dashboard
Tiles for new orders today, orders waiting to be dispatched, retailer applications waiting and low-stock items. Each tile opens the matching list. Below them: sales and orders over time (the last 7 days, 30 days or 12 months, today included), open orders by step, the oldest items that need attention, and the latest orders. Staff see only the parts their role allows.

### 5.2 Products
- **Categories** (two levels, e.g. Lighting → Street lights).
- **Product:** name, category, model number, short description, full description, photos (several; the first is the main photo), spec table, optional datasheet PDF, HSN code, GST rate, unit (piece / metre / coil / set) and a **Show on website** switch.
  - The spec table is free rows of name and value, because specs differ by product: wattage, IP rating, beam angle, sweep, rpm, cable size, number of cores and so on.
- **Variants:** SKU, label (e.g. "70 W · 5700 K"), MRP, customer price, retailer price, cost price and low-stock level.
  - Cost price comes from purchases and is visible only to roles allowed to see it.
- A product can't be shown on the website until it has at least one photo, at least one variant, and both prices set on every variant.

### 5.3 Inventory
- Stock is tracked per variant, in one store location.
- Every stock change is saved as a **stock movement**, with a link back to the purchase or order that caused it:

  | Movement | Effect on stock |
  |---|---|
  | Purchase received | + |
  | Order placed | − |
  | Order cancelled, or came back undelivered | + |
  | Return | + |
  | Manual adjustment | + or −; a reason is required (damaged, count correction, sample, or other with a note) |

- Current stock is stored on the variant, but it changes only together with a movement row, in the same database transaction. Nobody can type over the stock number directly.
- Stock can never go below zero. If two people order the last item at the same moment, only one order succeeds.
- The low-stock list can be filtered by category.

### 5.4 Purchases (buying stock from vendors)
- **Vendors:** name, contact person, phone, email, GSTIN and address.
- **Purchase entry:** vendor, vendor's invoice number and date, items (variant, quantity, cost price, GST), totals, and the vendor invoice attached (PDF or photo).
- **Status:** Draft → Received. Stock goes up only on **Received**, and receiving also updates each variant's latest cost price.
  - A draft can be cancelled.
  - A received purchase is locked. Mistakes are fixed with a stock adjustment, or with purchase returns in phase 2.

### 5.5 Orders and delivery tracking (manual)

**How an order moves through its stages:**

```mermaid
flowchart TD
  online["Online payment"] --> waiting["Awaiting payment"]
  waiting -->|Payment confirmed| placed["Placed"]
  cod["Cash on delivery, if offered"] --> placed
  placed --> confirmed["Confirmed"] --> packed["Packed"] --> dispatched["Dispatched"]
  dispatched --> out["Out for delivery (optional)"] --> delivered["Delivered"]
  dispatched --> delivered

  waiting -->|Unpaid after 30 minutes| cancelled["Cancelled"]
  waiting -->|Staff cancel| cancelled
  placed -->|Buyer or staff cancel| cancelled
  confirmed -->|Buyer or staff cancel| cancelled
  packed -->|Staff cancel| cancelled
  dispatched -->|Came back undelivered| cancelled
  out -->|Came back undelivered| cancelled
```

**Payment and stock:**
- For online payment, stock is held when the order is created. If payment is not confirmed within 30 minutes, the order is cancelled and the stock is released. The hosting runs scheduled jobs every 15 minutes at most, so overdue orders are also cancelled when someone opens them and before stock is checked in the cart or at checkout. They never block another buyer.
- Cash on delivery (if offered; see Q2) goes straight to **Placed**.

**Moving an order forward:**
- Staff move an order one step at a time with a single button and can add a note at each step. Each step is saved with its date and time.
- At **Dispatched**, staff must fill in:
  - delivery method (own vehicle / courier / transport);
  - courier or transporter name;
  - tracking, LR or docket number;
  - vehicle number (for own vehicle);
  - expected delivery date.
- An order can't be dispatched until the company GSTIN is filled in under Settings, because dispatch creates the GST invoice number.
- At **Delivered**, staff can add the receiver's name and an optional photo.

**What the buyer sees:** the full timeline in My account → Orders, and an email (plus SMS if chosen; see Q7) at Confirmed, Dispatched, Delivered and Cancelled.

**Cancelling:**
- The buyer can cancel while the order is Placed or Confirmed.
- Staff can cancel any time before Dispatched, and must give a reason.
- If a parcel comes back (for example, the buyer refuses it), staff mark the Dispatched or Out for delivery order as **Came back undelivered**. The stock goes back, the order ends as Cancelled, and the accountant issues the GST credit note (see Q17).
- Cancelling puts the stock back.
- For prepaid orders, staff issue the refund in the payment gateway and then mark it **Refunded** in the CRM.

**Order list:** filter by status, date, buyer type (Customer / Retailer) and payment status. Each order has a printable packing slip and, once dispatched, a GST invoice PDF.

### 5.6 Customers and retailers
- **Customers:** profile, addresses and order history.
- **Retailer applications:** the queue shows Pending applications first.
  - Staff see the details and documents side by side and choose **Approve** or **Reject**. Rejecting needs a reason, which the retailer sees.
  - Approved retailers can be **Suspended** and re-activated.
- PAN is masked in lists (`ABCDE****F`). The full number and the documents are shown only on the detail screen, and only to roles allowed to see them.

### 5.7 Staff and roles
Add staff, give them a role, deactivate them, and create or edit roles. See section 6.

### 5.8 Settings
- Company name, GSTIN, address, bank details and logo, used on invoices.
- Invoice number prefix.
- Delivery charges.
- Payment options.
- Which product opens the website's home page: the newest, or the most sold of the last day, week, month or of all time.

The CRM has no pages for brands and for notifications: both were removed at the client's request on 01-01-2027. A product keeps the brand it has, and the saved notification settings still apply, but staff can change neither.

### 5.9 Activity log
A read-only record of who changed what and when: price changes, stock adjustments, purchases received, orders cancelled, payments and refunds recorded, retailer approvals and rejections, staff and role changes. Ordinary order status changes are kept on the order itself, with who and when.

---

## 6. Roles and permissions (RBAC)

The roles below are the defaults. The Owner can create new roles and tick their permissions.

**Every permission is checked on the server for every request.** Hiding a button is not security: when a staff member types a CRM address directly, the server refuses the data and actions (HTTP 403) and the page shows "not allowed".

| Permission | Owner | Manager | Sales / Orders | Store / Inventory | Accounts |
|---|:-:|:-:|:-:|:-:|:-:|
| See dashboard | ✓ | ✓ | ✓ | ✓ | ✓ |
| View products and stock | ✓ | ✓ | ✓ | ✓ | ✓ |
| Add / edit products, show or hide on website | ✓ | ✓ | | ✓ | |
| Change customer and retailer prices | ✓ | ✓ | | | |
| See cost prices | ✓ | ✓ | | | ✓ |
| Manual stock adjustment | ✓ | ✓ | | ✓ | |
| View vendors and purchases | ✓ | ✓ | | ✓ | ✓ |
| Create and receive purchases | ✓ | ✓ | | ✓ | |
| View orders | ✓ | ✓ | ✓ | ✓ | ✓ |
| Move order status, add delivery details | ✓ | ✓ | ✓ | ✓ | |
| Cancel orders | ✓ | ✓ | ✓ | | |
| Mark refunds | ✓ | ✓ | | | ✓ |
| View customers and retailer documents | ✓ | ✓ | ✓ | | ✓ |
| Approve / reject / suspend retailers | ✓ | ✓ | | | |
| View activity log | ✓ | ✓ | | | |
| Manage staff and roles | ✓ | | | | |
| Change settings | ✓ | | | | |

Rules:
- There must always be at least one active Owner. The last Owner can't be deleted or given a lower role.
- Staff can't change their own role.
- Deactivating a staff member signs them out on every device immediately.
- Permissions have fixed keys in the code (e.g. `orders.update_status`, `prices.edit`, `retailers.approve`). Which permissions each role has is stored in the database.

---

## 7. Data model (outline)

| Area | Tables |
|---|---|
| Store accounts | `users` (type: customer / retailer, name, mobile, email, password hash, status) · `retailer_profiles` (business name and type, GSTIN, PAN, address, status, rejection reason, reviewed by / at) · `retailer_documents` (kind: GST certificate / PAN card / shop photo / other; private file key) · `addresses` |
| Catalogue | `categories` · `brands` · `products` (GST rate, HSN, unit) · `product_images` · `product_specs` · `product_variants` (SKU, label, MRP, customer price, retailer price, cost price, stock on hand, low-stock level, active) |
| Stock | `stock_movements` (variant, quantity change, reason, source type and id, note, staff, time) |
| Buying from vendors | `vendors` · `purchases` · `purchase_items` |
| Selling | `carts` · `cart_items` · `orders` (number, user, buyer-type copy, status, payment method and status, address copy, invoice GSTIN, totals) · `order_items` (name, SKU, price and tax copies) · `order_events` (status timeline + delivery details) · `payments` |
| Staff and access | `staff` · `roles` · `permissions` · `role_permissions` |
| System | `audit_logs` · `settings` · sessions, OTP codes, uploads, waiting notifications, document numbers, rate limits and migration history. The full list is in [database.md](database.md). |

---

## 8. Security and quality rules

- **Passwords:** hashed with bcrypt (PHP `password_hash()`). A password can be at most 72 bytes; a longer one is refused with a clear message, never cut. Login and OTP are rate-limited, and repeated failures lock the account for a while.
- **Documents:** PAN and GST documents are stored in a **private folder outside the public website folder**. The server sends a file only after checking the staff member's login and permission. They never get public URLs.
- **Prices:** the retailer price is decided and sent only by the server (see 3.3).
- **No half-saved states:** each of these steps happens in **one database transaction**, so it either completes fully or not at all:
  - placing an order and deducting stock;
  - confirming a payment and moving the order to Placed;
  - receiving a purchase and adding stock;
  - cancelling an order and putting stock back.
- **Payments:** an order counts as paid only after the server verifies the payment gateway's signature or webhook. The browser redirect alone is not proof. Webhooks are handled so that receiving the same one twice changes nothing.
- **Forms:** every form is validated on the server with the same rules the browser form uses. The two copies (Zod in the browser, PHP on the server) are tested against one shared file of test cases. Errors appear next to the field in plain words.
- **Audit:** sensitive actions are written to the activity log.
- **Backups:** our own nightly job backs up the database and the uploaded files, and a copy is kept off the server. Bluehost makes customers responsible for their own backups. A restore must be tested before launch.

---

## 9. Design direction

- **Simple for non-technical staff:** few choices per screen, plain words, large clear buttons and plenty of space between elements.
- **CRM screens:** a list that opens a detail page, one main action per screen, confirmation before anything is deleted or cancelled.
- **Store, mobile first:** most buyers will arrive from Instagram or WhatsApp on a phone.
  - Price and stock are visible without scrolling on the product page.
  - The phone number is plain text in the top strip and the footer. There are no WhatsApp or call buttons (decided 26 Dec 2026).
- **Look:** industrial and dependable, with real product photos on a light background and clear spec tables. The website uses only white and shades of the brand's red (decided by the owner, 1 Jan 2027). No gimmicky effects.
- **Research before building:** study Indian B2B electrical stores and industrial supply sites before designing any screen.

---

## 10. Tech stack

| Need | Choice |
|---|---|
| Website and CRM pages | Next.js (App Router) + TypeScript, built as a static site. No Node.js runs on the server. |
| Backend | Core PHP 8.2 or newer (no framework), as an API at `/api/v1` on the same domain |
| Database | MySQL, managed in phpMyAdmin |
| Login | Our own sessions in the database, with httpOnly cookies; OTP by SMS (e.g. MSG91) |
| Payments | Razorpay (UPI, cards, net banking) |
| Files | On the Bluehost server: a private folder outside the website for documents and invoices, a public folder for product photos |
| Email | SMTP, sent with PHPMailer |
| Invoices | PDF made on the server with Dompdf |
| Scheduled jobs | cPanel cron, every 15 minutes at most |
| Hosting | Bluehost shared hosting, managed through cPanel |
| Local setup | XAMPP (Apache, MySQL, phpMyAdmin) and npm. No Docker. |
| Tests | PHPUnit for price, tax and stock rules; Vitest for the pages; Playwright end-to-end tests for the flows in section 12 |

---

## 11. Phases

**Phase 1 (launch)**
- Everything the brief asked for: sections 3–6. That is customer and retailer sign-up with approval, two-level pricing, the online store, cart and checkout, and the CRM's products, inventory, purchases, orders with manual delivery tracking, retailer approvals and RBAC.
- Recommended additions for launch, not in the original brief:
  - GST invoice PDF (retailers need it to claim GST credit);
  - policy pages (needed for the payment gateway);
  - OTP mobile verification;
  - activity log.

**Phase 2**
- Services on the website, with a "Request a quote" form (switchyard, transformer, maintenance packages)
- Bulk product and price update from Excel
- WhatsApp notifications
- Reports: sales, stock value, best-selling products
- Courier tracking pulled automatically from the courier's API
- Credit limits / pay-later for retailers
- Purchase returns; more than one warehouse
- Gujarati / Hindi language

---

## 12. Main flows that must work (acceptance tests)

1. A customer signs up, sees customer prices, adds items to the cart and pays. The order appears in the CRM and stock goes down.
2. A retailer signs up with GST and PAN and can't log in. Staff approve them; the retailer logs in, sees retailer prices and orders at those prices.
3. A rejected retailer sees the reason, fixes their details and re-submits. The application goes back to the Pending queue.
4. A visitor or customer can't find the retailer price anywhere: page source, API responses or browser storage.
5. A Sales-role staff member can't edit prices or open Staff & roles. The server refuses the data and the change with a 403, even when the page address is typed directly.
6. Two buyers try to buy the last unit at the same time. Only one order succeeds.
7. Receiving a purchase raises stock, placing an order lowers it and cancelling the order restores it. The movement history matches the stock number.
8. Staff dispatch an order with tracking details. The buyer sees them in My account and gets an email.
9. After a price change, old orders still show the old price.
10. An unpaid online order is cancelled and its stock released once 30 minutes have passed: at once when the order is opened or a buyer needs the stock, otherwise by the next scheduled job (within about 15 minutes).

---

## 13. Open questions for the client

| # | Question | Suggested default |
|---|---|---|
| Q1 | Show prices including GST, or "₹X + GST"? | Customers see GST-inclusive prices; retailers see "₹X + GST" |
| Q2 | Payment methods: online only, cash on delivery, bank transfer for retailers? | Online (Razorpay) at launch; COD only within Surat |
| Q3 | Panels and other made-to-order items: fixed price, or "Request a quote"? | Quote request for made-to-order items |
| Q4 | Delivery area (Surat / Gujarat / all India) and delivery charge rule (flat, by weight, free above ₹X)? Heavy items (coolers, panels) by own vehicle? | |
| Q5 | Minimum order quantity or order value for retailers? | |
| Q6 | List services (switchyard, transformer maintenance packages) on the website? | Phase 2, with an enquiry form |
| Q7 | Notifications: email only, or SMS / WhatsApp too? (SMS and WhatsApp cost money per message) | Email + SMS for OTP and key order updates |
| Q8 | Returns: which products, and within how many days? | |
| Q9 | Language: English only, or Gujarati / Hindi as well? | English at launch |
| Q10 | Check retailer GSTINs automatically against the GST portal through a paid API, or check by hand only? | By hand at launch |
| Q11 | Needed from the client: original logo for colour confirmation, full brand list, product photos, the first product and price list (Excel), and company GSTIN and bank details for invoices | |
| Q12 | Which Bluehost plan is it, and who holds the login? We need cPanel, phpMyAdmin, cron, SSL, PHP 8.2 or newer and enough storage. Which MySQL version does it run, and in which country is the server? | MySQL 8.0+ or MariaDB 10.6+ |
| Q13 | Who can change the domain's DNS at Hostinger, and where is the info@siddhivinayak.cloud mailbox hosted? | Point DNS to Bluehost and keep the email records |
| Q14 | Which mailbox sends the website's emails, and what is its hourly sending limit? | A cPanel mailbox, no-reply@siddhivinayak.cloud |
| Q15 | Where are the off-server backups kept, and who checks them? | |
| Q16 | Can we use a password-protected subdomain with its own database for testing? | Yes |
| Q17 | May an order that comes back undelivered end as Cancelled, with its stock put back? | Yes |
