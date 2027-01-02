# Frontend — Siddhi Vinayak Power Solutions Store + CRM

How the website and the CRM screens are built. Read [info.md](info.md) first; it defines the business rules, roles and flows. [database.md](database.md) and [backend.md](backend.md) cover the data and the API. The look of the CRM is in [crm-style.md](crm-style.md).

Last updated: 1 Jan 2027.

---

The [website integration prompt](storefront-integration-prompt.md) uses `storefront/` for the customer website and `frontend/` for the CRM. Use the [catalogue field guide](instagram-catalogue.md) for product filters, detail pages and quote requests. The sample store in `frontend/` is a development reference.

## 1. Principles

1. **Plain and fast for real buyers.** Most buyers arrive on a phone from Instagram or WhatsApp. They should see the price, the stock and the Add to cart button without scrolling.
2. **Simple for non-technical staff.** In the CRM each screen has one main job and one main button. Labels use plain words, and there is plenty of space between elements.
3. **The server decides prices and permissions.** The frontend only shows what the PHP API returns. It never works out which price a user should see, and hiding a button is never the security check (see [backend.md](backend.md)).
4. **Purposeful motion.** Animation explains a change, such as an item going into the cart or a drawer opening. It is never decoration.
5. **One website, two parts.** The store and the CRM are one Next.js app, built into plain static files. The API is a separate core PHP app on the same domain ([info.md §10](info.md)). No Node.js runs on the server.

---

## 2. Tech stack

| Need | Choice | Notes |
|---|---|---|
| Framework | **Next.js 16**, App Router, **static export** (`output: "export"`, `trailingSlash: true`) | Pages are built once on our computer and uploaded. Anything that depends on the database or the user is loaded in the browser from the API. |
| Language | **TypeScript**, `strict: true` | No `any` in shared types |
| Styling | **Tailwind CSS v4** | Design tokens live in `@theme` (section 8.3) |
| UI primitives | **Radix UI**, via shadcn/ui source copied into `components/ui` | Fully restyled to our tokens. The default shadcn look must not ship. |
| Animation | **Motion** (`motion` package, `motion/react`) | Loaded through `LazyMotion` (section 9) |
| Smooth scroll | **Lenis** (`lenis`, `lenis/react`) | Store pages only, never the CRM (section 9) |
| Server state | **TanStack Query** | Client-side fetching, caching and mutations against `/api/v1` |
| CRM tables | Our own plain table component | The API already sorts, filters and pages every list, so no table library is needed |
| Forms | **React Hook Form** + **Zod** (`@hookform/resolvers`) | Zod checks in the browser; PHP checks again with its own rules. Both are tested with the same example file (section 10). |
| URL state | **nuqs** | Filters, sort and page live in the URL, so lists can be shared and survive a refresh. Keep its default `shallow: true`; there is no server render to trigger. |
| Toasts | **Sonner** | Success and failure messages after actions |
| Charts | **Recharts** | CRM only, loaded with the pages that have a chart (crm-style.md §7.8) |
| Icons | **lucide-react** | One icon set, 1.75 px stroke, 20 px default size |
| Carousel | **Embla Carousel** | Product gallery swipe on mobile only |
| File upload | **react-dropzone** | Retailer documents, product photos, vendor invoices |
| Dates and money | The browser's own `Intl`, in `lib/format.ts` | Shown in IST (Asia/Kolkata) and with Indian digit grouping; no date library needed |
| Payments | **Razorpay Checkout.js** | Loaded only on the checkout page. The key ID comes from the API. |
| Class helpers | `clsx` + `tailwind-merge` | Via a `cn()` helper |
| Unit tests | **Vitest** + Testing Library | Components and hooks |
| E2E tests | **Playwright** + `@axe-core/playwright` | The flows in [info.md §12](info.md), plus accessibility checks |
| Lint/format | ESLint (`next/core-web-vitals`, `typescript`) + Prettier | Runs before every commit and release |
| Package manager | **npm** | Used only to develop and build; nothing from npm runs on the server |

Rules:
- Don't add a UI kit (MUI, Chakra, Ant). Radix primitives plus our own styles are enough. Some CRM parts started as open-source Kokonut UI and Watermelon UI components; they are rebuilt with our tokens, and their licences are in `frontend/THIRD-PARTY.md`.
- Check bundle size before adding a client dependency (`npx next analyze`). Nothing above about 15 KB gzipped goes into the store's first load without a reason written in the PR.

---

## 3. Project structure

```
frontend/src/
  app/
    (store)/                      # public website — has Lenis, store header/footer
      layout.tsx                  # root layout of the store: its own <html>
      page.build.tsx              # home of the build: "being built", until the PHP store API exists
      (shop)/                     # the store pages on sample data: page.dev.tsx, in `next dev` only (section 3.2)
                                  # home, products/, category/[slug]/, brand/[slug]/, product/[slug]/, not-found
      products/page.tsx           # all products + filters
      category/page.tsx           # shell for /category/<slug>/
      brand/page.tsx              # shell for /brand/<slug>/
      product/page.tsx            # shell for /product/<slug>/; ?v=<sku> selects a variant
      search/page.tsx
      cart/page.tsx
      checkout/page.tsx
      checkout/success/page.tsx   # ?order=<number>
      login/page.tsx
      signup/page.tsx             # "for yourself or for your business?"
      signup/customer/page.tsx
      signup/retailer/page.tsx    # 2 steps
      forgot-password/page.tsx
      retailer/application/page.tsx
      account/                    # requires a FULL store session
        layout.tsx
        page.tsx                  # overview
        orders/page.tsx
        orders/view/page.tsx      # ?order=<number>
        addresses/page.tsx
        profile/page.tsx
        business/page.tsx         # retailers only
      about/page.tsx
      contact/page.tsx
      policies/[slug]/page.tsx    # terms, privacy, shipping, returns, cancellation;
                                  # fixed list: generateStaticParams, dynamicParams = false
    crm/
      layout.tsx                  # root layout of the CRM: <html class="crm">, theme before the first paint
      gallery/page.dev.tsx        # every component in every state; exists in `next dev` only
      login/page.tsx
      (app)/                      # requires a staff session — sidebar shell
        layout.tsx
        page.tsx                  # dashboard
        orders/…  products/…  categories/…  inventory/…
        purchases/…  vendors/…  customers/…  retailers/…
        staff/…  roles/…  settings/…  activity/…  account/…
                                  # detail pages: orders/view/page.tsx (?id=…), and so on
    robots.ts  global-not-found.tsx  global-error.tsx   # the sitemap is made by PHP
  components/
    ui/          # primitives for both sites: Button, Field, Select, Dialog, Sheet, Menu, Badge…
                 # (the full list: section 8.4)
    store/       # Header, SearchBox, CategoryMenu, ProductCard, ProductRow, PriceBlock,
                 # VariantPicker, SpecTable, FilterRail, CartDrawer, QuantityStepper,
                 # OrderTimeline, AddressForm… and ui/: the store's own Button, Sheet, QuantityStepper
    crm/         # Shell, Sidebar, TopBar, PageHeader, FilterBar, DataTable, Pagination, StatusBadge,
                 # KeyValueList, DocumentViewer, StickySaveBar, FormDialog, ImageField, Lookup, VendorPicker, StatTile, OrderTimeline, CommandSearch…
    charts/      # ChartCard, BarChart, LineChart, RingChart
    motion/      # MotionProvider, presets (fade, slide, pop), Reveal
  hooks/         # useCart, useViewer, useDebounce, usePermissions…
  lib/
    api-client.ts      # fetch wrapper: JSON, errors, Idempotency-Key, request id
    crm-api.ts         # the CRM's API calls and their types; orders in lists and most dashboard numbers are sample data
    query-keys.ts      # every TanStack Query key in one place
    format.ts          # the CRM: money (₹, en-IN), dates (IST), phone, units
    store-format.ts    # the store: money without ".00" on whole rupees, percent off, phone
    cn.ts
  shared/              # used by the store and the CRM; PHP keeps its own copy of these rules
    schemas/           # Zod schemas for forms
    permissions.ts     # permission keys (copy of the list in PHP)
    constants.ts       # Indian states + GST codes, order statuses, units…
  server/              # temporary: the sample catalogue and prices for the shop pages (section 3.2)
  styles/              # color-theme.css (scales), globals.css (Tailwind + @theme tokens) and crm-theme.css for the
                       # CRM and the 404 page, store.css (the store's own Tailwind + tokens)
```

The PHP API lives next to it in `backend/` ([backend.md §3](backend.md)).

Rules:
- **Every file in the build is public**, including the CRM's JavaScript. Never put a secret, a cost price or a staff-only fact in the code.
- Data comes only from `/api/v1`, through `api-client.ts`. The CRM login, Products, Customers, Retailers, Inventory, Purchases, Vendors and the page of one order use PHP, and so do the numbers about retailers and low stock on the dashboard, in the sidebar and under the bell. Until the rest of the dashboard and the order list have their endpoints, `crm-api.ts` answers for them from `sample-data.json`, a copy of the demo database, once somebody is logged in. A sample order opens from the sample when the database doesn't have it (`isSample`). On sample orders, **Customer profile** opens the demo account matching the buyer?s mobile number, account type and name. Live orders use the account ID from the API.
- The store and the CRM have separate root layouts, so going from one to the other is a full page load. That is wanted: they have separate logins. The 404 page is `global-not-found.tsx`, a complete document of its own.
- Next.js features that need a server can't be used: route handlers, server actions, `proxy.ts`, `cookies()`, redirects, rewrites and headers in the production build, and the built-in image optimiser.

### 3.1 Running it on a PC

`start.bat` starts the storefront in `storefront/` and the CRM, and prints the addresses for this PC, and the CRM's for a phone. It uses XAMPP's programs with settings and data of its own in `.local/` ([backend.md §16](backend.md)), so XAMPP itself stays as it is.

| Address | What |
|---|---|
| `http://localhost:3100` | `npm run dev` in `storefront/`: the website. It gets its catalogue from the website API, and keeps accounts and orders in its own SQLite file for now |
| `http://localhost:3200/crm/` | `npm run dev` in `frontend/`: the CRM, with changes shown at once |
| `http://localhost:8084` | Apache: the website API. `storefront/` forwards `/api` and `/media` to it; `API_ORIGIN` changes the address |
| `http://localhost:8083` | Apache: the staff API, and phpMyAdmin at `/phpmyadmin/` (this PC only). Sign in with the project database credentials described in [README.md](../README.md). |
| `http://localhost:8081` | The built site, put together as on the server: `npm run build`, then `node scripts/local.mjs site` |

In development only, `next.config.ts` forwards `/api` and `/media` to Apache, so everything still looks like one site. It also sets `skipTrailingSlashRedirect`; without it every API call is answered with a redirect first. The production build sets `output: "export"` and has no forwarding.

After each build, `npm run build` also runs `postbuild.mjs`. On Windows, Next.js 16.5.3 writes the prefetch files of the pages into folders, and the browser then gets a 404 for each of them. The script gives them the names the browser asks for. Delete that part when Next.js does this right. The script also takes the store's sample photos out of the build.

### 3.2 The store pages on sample data

The store's home, listing and product pages and the cart drawer are designed and work in development. `start.bat` turns them off with `CRM_ONLY=1`, because the storefront is the app in `storefront/`; to see them, run `npm run dev` in `frontend/` without it. They run on made-up products and prices, and they use a Node server, which Bluehost doesn't have. So they exist in `next dev` only, and the built site shows one "being built" page.

| Part | Now | When the PHP store API exists |
|---|---|---|
| Pages in `app/(store)/(shop)/` | `page.dev.tsx`, server components | `page.tsx`, page shells that load their data in the browser (section 4); `page.build.tsx` goes |
| `/product/<slug>`, `/category/<slug>`, `/brand/<slug>` | One `[slug]` folder each | One shell each, and `next.config.ts` shows it for every slug in development |
| `src/server/` | Sample catalogue, prices, filters | Deleted; PHP does this |
| `app/api/v1/store/cart/preview/route.dev.ts` | Prices the guest cart | Deleted; `POST /store/cart/preview` in PHP |
| Photos in `public/images/sample/` | Free Unsplash photos | Deleted; the client's photos from `/media/` |

- `*.dev.tsx` and `*.dev.ts` files exist only in development, `page.build.tsx` only in the build.
- The store and the CRM have separate Tailwind files, because their sizes, breakpoints and fonts differ. Change `store.css` for the store and `globals.css` for the CRM.
- **Made-to-order items** (panels) show "Price on request", their types and the lead time, and have no cart button (info.md Q3). The database has no columns for this yet; add them with the store catalogue.

---

## 4. Rendering, data and caching

| Where | How data is loaded |
|---|---|
| The built page (HTML) | Holds only the layout, fixed text and skeletons. It never contains prices, stock or personal data. |
| First load and interaction | Client components → TanStack Query → `/api/v1/...` |
| Changes | Always `/api/v1/...` (POST/PATCH/PUT/DELETE) through `api-client.ts` |

**Page shells.** One built page serves every product, and likewise every category, brand and CRM record.
- The page reads the slug or ID from the address bar after it loads. It must not guess it during the build.
- If the API answers `NOT_FOUND`, the page shows a "not found" message.
- Components that use `useSearchParams` or nuqs sit inside `<Suspense>`; otherwise `next build` fails.
- Links to `/product/…`, `/category/…` and `/brand/…` are plain `<a>` tags (a full page load), because PHP serves those addresses.

### 4.1 Price safety (most important frontend rule)

- The API returns **viewer DTOs**. A product reaches the browser with **one** `price` object for the current viewer, never both the customer and retailer prices.
- Everyone gets the same static file. PHP reads the session cookie on each API request and picks the price.
- Never put a retailer price into:
  - a built page, or the HTML that PHP serves for product, category and brand addresses;
  - `localStorage`;
  - JSON-LD;
  - Open Graph tags;
  - an analytics event.
- Store API responses come with `Cache-Control: private, no-store` (set by the backend). The frontend never adds its own HTTP caching to them.
- After login or logout, call `queryClient.clear()` and load the next page with `window.location.assign()`, so nothing keeps the previous viewer's prices.
- The Back button can bring back an old page from memory. On `pageshow` with `event.persisted`, reload the page.

### 4.2 When a change shows up

- **Products, prices, stock and settings** come from the API, so a change in the CRM shows on the next page load or refetch. There is no page cache to clear.
- **Fixed text** (About, policies, button labels) is part of the build. Changing it needs a new build and upload.
- **Caching** is set in `.htaccess`: HTML is always re-checked (`no-cache`), and `/_next/static/` files are kept for a year because their names change with every build. The previous build's `/_next/static/` files stay on the server for a while, so open tabs keep working.

---

## 5. Routes

### 5.1 Store

Every address ends in `/`. Redirects between pages happen in the browser; only old product, category and brand addresses are redirected by PHP.

| Route | Who | Notes |
|---|---|---|
| `/` | everyone | Home |
| `/products` | everyone | All products, with filters in the URL |
| `/category/<slug>/` | everyone | Category listing (two levels); served by PHP (section 16) |
| `/brand/<slug>/` | everyone | Brand listing; served by PHP |
| `/product/<slug>/` | everyone | Product page; `?v=SKU` picks the variant; served by PHP |
| `/search?q=` | everyone | Results; `noindex` |
| `/cart` | everyone | Visitors see a guest cart (section 11.3) |
| `/checkout` | customer / approved retailer | Visitors are sent to `/login?next=/checkout` |
| `/checkout/success/?order=<number>` | the order's owner | |
| `/login`, `/signup`, `/signup/customer`, `/signup/retailer`, `/forgot-password` | visitors | Logged-in users are redirected to `/account` |
| `/retailer/application` | pending or rejected retailer (application session) | Status, rejection reason, **Edit and re-submit** |
| `/account/*` | customer / approved retailer | Order detail is `/account/orders/view/?order=<number>`. `/account/business` is for retailers only. |
| `/about`, `/contact`, `/policies/[slug]` | everyone | |

### 5.2 CRM

The PHP API checks the permission on every request; that is the security check. The page also hides links and shows "not allowed" using the permissions from `/crm/auth/me`, for convenience only.

| Route | Permission |
|---|---|
| `/crm/login` | none (`?next=` is the page to open afterwards, `?logout=1` logs out) |
| `/crm` (dashboard) | `dashboard.view` |
| `/crm/orders`, `/crm/orders/view/?id=…` | `orders.view` (actions: `orders.update_status`, `orders.cancel`, `payments.record`) |
| `/crm/products`, `/crm/products/view/?id=…` | `catalog.view` (edit: `catalog.edit`; prices: `prices.edit`; cost: `cost_price.view`) |
| `/crm/products/new` | `catalog.edit` |
| `/crm/categories` | `catalog.view` (edit: `catalog.edit`) |
| `/crm/inventory`, `/crm/inventory/view/?id=…` (variant) | `catalog.view` (adjust: `stock.adjust`) |
| `/crm/purchases`, `/crm/purchases/view/?id=…` | `purchases.view` (create/receive: `purchases.manage`) |
| `/crm/purchases/new` | `purchases.manage` |
| `/crm/vendors`, `/crm/vendors/view/?id=…` | `purchases.view` (edit: `purchases.manage`) |
| `/crm/vendors/new` | `purchases.manage` |
| `/crm/customers`, `/crm/customers/view/?id=…` | `customers.view` |
| `/crm/retailers`, `/crm/retailers/view/?id=…` | `customers.view` (approve/reject/suspend: `retailers.approve`) |
| `/crm/staff`, `/crm/staff/view/?id=…`, `/crm/roles`, `/crm/roles/view/?id=…` | `staff.manage` |
| `/crm/settings` | `settings.manage` |
| `/crm/activity` | `activity.view` |
| `/crm/account` | any staff (change own password) |

The permission keys are defined in the PHP API and listed in [backend.md §6](backend.md). `frontend/src/shared/permissions.ts` is a copy for the browser.

---

## 6. Store screens

> Sections 6.1 to 6.8 describe the sample store in `frontend/`, with its dark bar, grey and black prices and a green discount. The website (`storefront/`) is red and white only: what differs there is in §6.9, its colours in [color-theme.md §3](color-theme.md).

> **Decided 26 Dec 2026: no WhatsApp and no call buttons on the store**, and no `tel:` links. The phone number appears as plain text in the top strip and the footer.

### 6.1 Header (all store pages)
The logo, page links and account menu share one bar. On the home page the bar is transparent over the hero. Once scrolled, and on other pages, it has a frosted grey 950 background. The bar hides on scroll down and returns on scroll up. On smaller screens a menu button opens the page links in a drawer.

### 6.2 Listing (category / brand / all / search)
- **Desktop:** filter rail on the left (280 px) and results on the right. **Mobile:** a **Filters** button opens a bottom sheet with an **Apply** button that shows the result count ("Show 48 products").
- **Filters:** category (on `/products` and search), brand, price range, and spec filters built from variant options in that category (e.g. Wattage, Sweep, Cable size, Colour temperature). Each value shows its count. Values with a zero count are hidden.
- The price filter and price sort use the **viewer's** price; the backend handles this.
- **Toolbar:** result count ("Showing 1–24 of 312"), sort (Relevance, Price low–high, Price high–low, Newest) and a **Grid / List** toggle.
  - **Grid** (default on mobile): cards.
  - **List** (default on desktop for cables and panels): one row per product with key spec columns, so electricians can compare (McMaster-style).
- Pagination uses numbered pages in the URL (`?page=2`), which is good for SEO and the back button. Infinite scroll is not used.
- **Product card:**
  - photo on a light grey background;
  - brand (small caps);
  - name (2 lines max);
  - model number;
  - key spec line (e.g. "70 W · IP66 · 5700 K");
  - `PriceBlock` (compact);
  - stock line;
  - **Add to cart**, or **Choose option** when the product has several variants.
- **While loading:** skeleton cards or rows the same size as real ones.
- **Empty result:** "No products match these filters", with **Clear filters** and **Browse all products**.

### 6.3 Product page

```mermaid
flowchart TB
  gallery["Gallery<br/>Thumbnails and main image"]
  details["Brand and model number<br/>Product name (H1)<br/>PriceBlock (full)<br/>VariantPicker<br/>Stock line<br/>Quantity stepper and Add to cart"]
  gallery ~~~ specs["Specifications table"]
  gallery ~~~ description["Description"]
  details ~~~ description
  details ~~~ downloads["Downloads"]
  specs ~~~ related["More from this category"]
  description ~~~ related
  downloads ~~~ related
```
- **While loading:** the gallery, price and buy box show skeletons of the final size, so nothing jumps.
- **Desktop:** the buy box on the right is sticky while the gallery scrolls.
- **Mobile:** the order is gallery, name, price and buy box. A bottom bar with price + **Add to cart** stays visible once the main button scrolls off screen.
- **VariantPicker:** buttons for up to 6 options per dimension (e.g. "450 mm / 600 mm / 750 mm"), a select for more. Unavailable options look crossed out but can still be chosen, so the buyer can see "Out of stock".
- **Changing the variant** updates the URL (`?v=SKU`, using `replace`), the price, the stock and the gallery (if that variant has its own photos), without reloading the page.
- **Spec table:** two columns (name, value) with numbers in tabular figures. Long tables show 8 rows and a **Show all specifications** button.
- **Out of stock:** the price still shows. The button is disabled with the label "Out of stock".

### 6.4 PriceBlock

One component with every price state, so price wording is the same on every page:

| Viewer | Shows |
|---|---|
| Visitor / customer | **₹1,180** · "incl. GST" · "per piece". If the MRP is higher: ~~₹1,499~~ (muted grey 500) and "21% off" (green #17683A). |
| Approved retailer | Label **Trade price** (neutral badge: grey 700 on grey 100) · **₹1,000 + GST** · "per piece". Under it: "Retail ₹1,180". |
| Any viewer, out of stock | Price shown in muted colour with a grey "Out of stock" badge (grey, because the buyer can't act on it) |

The price itself is always grey 900, never red. That is the sample store. On the website a price is in `ink`, the deep red of all text there, the MRP is struck through in `ink-3`, and "21% off" is bold in `red-600`.

- Whether GST is included or added is the `priceDisplay` setting (open question Q1 in info.md). PriceBlock reads the `displayMode` the API returns and never decides it itself.
- The unit always appears next to the price ("per coil (90 m)", "per metre"), because cable buyers need it.

```ts
// what PriceBlock receives — produced by the server for THIS viewer only
type ViewerPrice = {
  amountPaise: number;          // the number to show in large type
  displayMode: "INCL_GST" | "PLUS_GST";
  gstRateBp: number;            // 1800 = 18%
  mrpPaise?: number;            // only if higher than the customer price
  retailComparePaise?: number;  // only for approved retailers
  unitLabel: string;            // "per piece", "per coil (90 m)"
  isTradePrice: boolean;
};
```

### 6.5 Cart
- **Cart drawer** (right sheet) opens when an item is added: the line just added, a subtotal, and **View cart** and **Checkout** buttons.
- **Cart page:** item rows (photo, name, variant, unit price, quantity stepper, line total, remove), then a summary of subtotal, GST, delivery ("Calculated at checkout" until an address is chosen) and total.
- **Quantity limits:** quantity can't go above stock. Typing more caps the number and shows "Only 12 in stock".
- **Changed items:** if an item's price changed or it went out of stock since it was added, the row shows a short notice ("Price updated", "Now out of stock — remove to continue").

### 6.6 Checkout (one page, three sections, totals summary sticky on desktop)
1. **Delivery address.** Pick a saved address or add a new one inline (pincode first, then city and state; the state can be changed).
2. **Invoice details.** "Add GSTIN to the invoice" is a checkbox for customers and pre-filled and locked for retailers.
3. **Payment.** The methods allowed by settings (Online via Razorpay; COD if enabled for the pincode).

- **Place order** sends the `Idempotency-Key` and the `expectedTotalPaise` the user saw.
  - If the server answers `PRICE_CHANGED`, show the new totals and ask the buyer to confirm again.
  - If it answers `OUT_OF_STOCK`, highlight the items concerned.
- **Online payment:** open Razorpay Checkout with the `keyId` and `razorpayOrderId` the API returned. On success, call the verify endpoint, then go to `/checkout/success/?order=<number>`.
  - **Payment closed or failed:** stay on checkout with "Payment not completed. Your items are held for 30 minutes." and a **Try again** button (which calls the retry endpoint).
- The Place order button is disabled while the request is in flight, and the button shows the progress.

### 6.7 Sign-up and login
- `/signup` asks one question with two large choices: **"For myself"** and **"For my business (shop / contractor)"**.
- **Customer form:** name, mobile, **Send OTP**, enter the 6-digit code, email, password, **Create account**.
- **Retailer form: step 1 of 2 (Contact).** Name, mobile with OTP, email, password.
- **Retailer form: step 2 of 2 (Business).** Business name, type, GSTIN, PAN, address, and uploads for the GST certificate, PAN card, shop photo and (optional) Udyam/licence.
  - GSTIN is upper-cased as the user types. When 15 characters are entered, the form checks the format and shows "PAN should be ABCDE1234F, taken from your GSTIN". PAN is pre-filled from the GSTIN but stays editable.
  - **Uploads:** each file uploads as soon as it is picked, with a progress bar, a thumbnail or PDF icon, and **Replace** / **Remove**. Limits are shown under each field ("PDF, JPG or PNG · up to 5 MB").
  - **Submit for review** is enabled only when everything is valid. The thank-you screen explains the next step (text from info.md §3.1).
- **Login:** one field ("Mobile number or email") and the password.
  - A pending or rejected retailer is sent to `/retailer/application`.
  - Other errors use plain words: "Mobile/email or password is wrong", or "Too many attempts. Try again in 15 minutes."

### 6.8 Account and order tracking
- **Account:** tabs for Orders, Addresses, Profile, and Business (retailers).
- **Order detail:** order number, date, status badge, item list, totals, delivery address, then the **OrderTimeline**.
  - The timeline shows each step with its date and time.
  - The Dispatched step shows the delivery method, carrier or transporter, tracking/LR number and expected date. A tracking number can be copied with one tap.
- **Invoice:** the "Download GST invoice" button appears from Dispatched onwards. The first download can take a few seconds because PHP makes the PDF then, so the button shows "Preparing your invoice…".
- **Cancel order:** shown only while the buyer is allowed to cancel (Placed or Confirmed). It asks for confirmation and a reason picked from a short list.

### 6.9 Home page and product card of the website (`storefront/`)

Built on 1 January 2027. The sections above describe the store in `frontend/`.

**One product, then all of them.** Changed by the owner on 2 January 2027: a hero with one real product opens the page, the products come directly below it, then the categories, then the rest ([AGENTS.md](../AGENTS.md)).

```mermaid
flowchart TB
  nav["Bar: logo, pages, cart, account"] --> hero["Hero: one product with price and specifications<br/>Buy now · Request a site quote"]
  crm["CRM: Settings, Website"] -. "newest or most sold" .-> hero
  hero --> grid["Featured products: 12 cards, See all N products"]
  grid --> categories["What we supply: categories with photos"]
  categories --> services["One team for the whole job: four services"]
  services --> contact["Contact: phone, address, Request a site quote"]
```

| Part | File in `storefront/src/components/` | Rules |
|---|---|---|
| Hero | `hero.tsx` | White-pink with the words on the left, red with the product on the right; from 768 px side by side, below that one under the other. It names why the product is there ("New in", "Best seller of the week"), its price, its stock and its first three specifications. From 1180 px these stand beside the photo with a line to it, below that in a row under it. "Buy now" opens the product page, where the size is picked; a product by quote says "Ask for a price". Without products only the words are left. The product comes from `hero` in the API's answer ([backend.md §7.14](backend.md)), never from code |
| Products | `product-rail.tsx` | Featured first, then the newest, sold out last. The CRM can't mark a product as featured yet ([plan §2](website-crm-integration-plan.md)). 2, 3, 4 or 5 in a row from 0, 768, 1024 and 1280 px. It shows 8, 12, 12 or 10, so the last row is full |
| Categories | `categories.tsx` | One row of low tiles from 960 px, two per row below. With an odd number the first one is wide |
| Services | `services.tsx` | Four cards to `/services#…` |
| Contact | `contact.tsx` | "Request a site quote" opens `/contact?for=site`: the contact form, asking where the site is and what work is needed |

- The colours are white and shades of red only, and every state has a shape of its own ([color-theme.md §3](color-theme.md)). "Buy now" is the one main action of the hero. The buttons on cards are red outlines that fill on hover.
- A card on a phone is at most 430 px high here, and 450 on `/products`, where it also carries the size links.
- There is no section and no page for brands (removed by the owner on 1 January 2027; `/brands` answers 404). Products still show their brand, and `/products` still filters by it.
- Without products the grid says "No products to show yet" and offers the quote form. Without the API the site shows "We'll be right back".

**One card** (`product-card.tsx`) is used on the home page, on `/products` and under "More from this category". From top to bottom: photo with the save heart, name (2 lines at most), the first two specifications, price, stock, button. Price, stock and button line up across a row.

| Product | Price | Stock | Button |
|---|---|---|---|
| One size, in stock | Price, MRP and % off | In stock, or Only 3 left | **Add to cart** |
| Several sizes | "From" and the lowest price in stock. Without "From" when all cost the same | In stock when any size is | **Choose options**: the product page, on `/products` the popup |
| Price on request | Price on request | "Ready in" and the lead time, if set | **Ask for a price**: as above |
| Sold out | Price | Out of stock | **See details**: the product page |

- The whole card links to the product page. The heart, the button and the size links on `/products` are separate stops for the keyboard. Each button names its product for screen readers.
- A photo that can't be loaded gives way to `public/images/no-photo.svg`.
- **Links to a product have `prefetch={false}`,** here and everywhere else. The title of a product page comes from the catalogue, so each prefetch would make the server read the whole catalogue again. Loading and scrolling a page costs one catalogue request.
- `sizes` has to match the grid around the card, or the browser loads photos that are too large. On the home page the hero's photo and the first two cards have `preload`.
- Cable sold by the coil shows the total beside the quantity, such as "2 coils, 180 m in total". The length comes from the option of the chosen variant that has "length" in its name, or else from the only value in metres ("90 m"). When that isn't clear, no total is shown.
- From the ninth card on, `/products` uses `content-visibility: auto` (`later-cards` in `globals.css`): the browser works out a card only when it comes near the screen. With it, the first paint on a slow phone is earlier. When a card gets much higher or lower, change the two sizes there too.
- **Live regions stay on the page while they are empty** (`Mistake` and `Done` in `field.tsx`, the stock notice in the cart). Many screen readers don't read out a region that appears together with its text. So never hide an empty one with `hidden`: `empty:sr-only` takes no room and keeps it there.
- **Autofilled fields** get their white ground from an inset shadow, and the 2 px edge of a mistake or of the focus is a shadow too. Both are in one rule (`:autofill` in `globals.css`), so that the edge isn't lost.
- **High contrast in Windows** (forced colours) takes grounds and shadows away. A tick box is then the browser's own (`tick`), and what shows by its ground alone that it is chosen has the class `chosen`.
- In one class list, don't mix `md:` or `lg:` with `min-[960px]:` for the same property. The first are in rem, the second in px, and Tailwind then can't put them in order.

---

## 7. CRM screens

### 7.1 Shell
The look, sizes and dark theme are in [crm-style.md](crm-style.md) §3, §5 and §7.9.

- **Left sidebar:** logo, Dashboard, then nav groups:
  - **Sell:** Orders, Enquiries, Customers, Retailers.
  - **Catalogue:** Products, Categories.
  - **Stock:** Inventory, Purchases, Vendors.
  - **Admin:** Staff, Roles, Settings, Activity log.
- Badge counts on Orders (waiting to confirm) and Retailers (pending).
- **Active menu item:** a white tile with red text and icon on the charcoal sidebar. Apart from that and the counts, the logo is the only red in the CRM shell.
- **Selected table rows:** grey 100, never red.
- **Top bar:** page title area, dashboard search (Ctrl+K) and the account button. The account dropdown follows the current theme and shows the name, role, Change password and Log out. Opening it reveals the theme switch and the bell with what needs attention. While they are hidden, the bell's dot is on the account button.
- From 1024 px the sidebar is a rail of icons that opens on hover or keyboard focus and can be pinned open. The page makes room for it. On tablets and phones it is a drawer. The CRM must work on a phone for order status updates, but the main target is desktop.
- **No Lenis in the CRM** (native scrolling), and only minimal motion (section 9).

### 7.2 List page pattern (every index screen)
```mermaid
flowchart TB
  header["PageHeader<br/>Title, count and primary action"]
  filters["Search on the left, one Filters button on the right"]
  table["DataTable<br/>Sortable columns · Open detail on row click · 25 rows per page"]
  footer["Footer<br/>1–25 of 312 · Previous · 1 2 3 … · Next"]
  header ~~~ filters ~~~ table ~~~ footer
```
- Use one **Filters** button with a count of the chosen values. It opens a dropdown under the button at every width, never a drawer. What is active shows as removable chips under the toolbar. Orders groups status, buyer, payment and both dates. Products filters by category and state; archived products show only when that state is chosen. Inventory filters by category and stock, Purchases by status, vendor and invoice dates, Vendors by active status, Customers by type, city, date joined and number of orders, Retailers by status, city and submission date, Categories by level, main category and status, Staff by status and role, Roles by whether somebody has them, the activity log by person, action, type of record and dates. Search and filters live in the URL (nuqs) and can be cleared independently.
- In Customers and Retailers, open City to browse the dropdown or type part of a name. Both date ranges include the whole first and last day in India. Drag the two Orders handles in Customers to select the minimum and maximum order counts, including zero. The scale covers the full directory. Clearing the Orders chip resets both handles.
- **Status** is always a `StatusBadge` with text, never colour alone.
- **Empty state:** one sentence and one action ("No purchases yet. **Add purchase**").
- **Loading:** skeleton rows the same height as real rows (no layout jump).
- **Shortcut:** `/` or Ctrl K opens the shared search below the title ([crm-style.md §10](crm-style.md)); on every list page, type a query and press Enter to filter the current list. This keeps other filters and resets the page. Clear the query above the table.

### 7.3 Detail page pattern
```mermaid
flowchart TB
  back["Back to orders"]
  header["Title and StatusBadge<br/>Secondary action · Primary action (next step)"]
  main["Main column<br/>Items and timeline"]
  side["Sidebar<br/>Customer, payment, delivery and notes"]
  back ~~~ header
  header ~~~ main
  header ~~~ side
```
- **One primary button** (charcoal `crm-action`), which is always the next sensible step (e.g. "Mark as packed").
- Destructive actions (Cancel order, Reject, Deactivate) use the red `danger` style. They always open a `ConfirmDialog` that says what will happen ("Stock for 3 items will be put back"). Because the main button is charcoal and danger is red, Approve and Reject never look alike.

### 7.4 Forms
- **Layout:** one column for a short form, two for a long one ([crm-style.md §8.4](crm-style.md)). Labels above fields, helper text below the label, error text below the field in red with an icon.
- **Short forms** (category) open in a `FormDialog`. It asks before it throws anything away, saves once, puts the server's errors beside their fields, and offers the latest version when someone else was faster. One picture goes in an `ImageField` with preview, progress, cancel, retry, replace and remove.
- **Searching for one record** in a form (vendor, SKU) uses a `Lookup`: it asks the server while someone types, arrows and Enter choose, and its last entry can add a new record in a dialog without touching the rest of the form.
- **Long forms** (product, purchase) are split into titled sections. A `StickySaveBar` appears when there are unsaved changes: "Unsaved changes · **Discard** · **Save**". Leaving the page with unsaved changes asks for confirmation.
- **Saving:** the Save button shows progress and fields are locked while saving.
  - On success: a toast and fresh data.
  - After **adding** a record (product, purchase, vendor, category, role, staff), as a draft or not, the list of that kind opens without filters, so the new one isn't hidden. If only a part of a new product or purchase was saved, its page stays open until the rest is saved. Saving an existing record stays on its page. A vendor added from the purchase form returns to that form.
  - On a `VERSION_CONFLICT` (someone else saved first): "This product was changed by Priya at 3:42 pm. **Reload** to see the latest." Never overwrite silently.

### 7.5 Key CRM screens

| Screen | What makes it simple |
|---|---|
| **Dashboard** | Four `StatTile`s (New orders today, To dispatch, Retailers waiting, Low stock), each with an indicator lamp and a link to the filtered list. Then "Needs attention" (the 5 oldest items to act on), open orders by step, sales and orders for a week, month or year, and the latest orders. Layout: [crm-style.md §8.1](crm-style.md). |
| **Order detail** | The left column shows Buyer details, the delivery address under Home, then Items and totals. Staff with `customers.view` can open the buyer’s account with **Customer profile** in Buyer details. The right column shows Delivery, Payment and the **What happened** timeline. On narrow screens the left column comes first. The primary button moves the order one step. **Mark as dispatched** opens a dialog with the required delivery fields: method, carrier, tracking/LR number or vehicle number, expected date, and the e-way bill number for consignments over ₹50,000. If the company GSTIN is still blank in Settings, dispatch is refused with a message saying so. Dispatched and Out for delivery orders also have **Came back undelivered** (`orders.cancel`), with a reason: stock goes back and a paid order is marked for refund. COD orders at Delivered show **Record payment received** (`payments.record`). Prints: packing slip, GST invoice. |
| **Enquiries** | Messages and quote requests from the website, newest first, with search and one Filters button. The page of one shows what was asked, the product with a link, and the contact details. Staff set the status, give it to someone and add notes; the history shows who did what. |
| **Product editor** | Main column: Basic info, Variants, Specifications (add/remove rows).<br>Side column: Visibility, Photos (drag to reorder; the first is the main photo), Tax (HSN, GST rate). On phones it follows the main column.<br><br>Visibility also says how it is sold: **Buy online**, or **Request a quote** with an optional lead time. The switch shows a checklist of what is missing before the product can go live; a quote product needs no price. Price cells are read-only without `prices.edit`, and the cost price is hidden without `cost_price.view`. |
| **Price input** (`MoneyInput`) | Type in rupees; it is stored in paise. A live preview reads "Customer pays ₹1,180.00 incl. 18% GST". An "Enter incl. GST" toggle converts for you. The retailer price shows an error if it is above the customer price. |
| **Categories** | Main categories start collapsed. Use the arrow beside a parent to show or hide its subcategories. Search and filters expand matching families automatically. A page holds 25 whole families, and the main category of a match stays in view. The "⋯" of a row has Edit, Add subcategory and Delete. The form shows the new path before a move is saved. Delete explains what is in the way, with links, instead of failing. |
| **Brands** | Removed on 01-01-2027 at the client's request, with its part of the staff API: no page, menu entry, filter, field or permission text. A product keeps the brand it has, and the website goes on showing it. A new product has none. The code is in git before that day. |
| **Inventory** | Table of variant, SKU, status, stock and low-stock level. A row opens the history of that variant: its stock, latest cost (`cost_price.view`) and movements, filtered by type and dates, with links to the purchase or order. **Adjust stock** is on that page and opens a dialog: ± quantity, reason (Damaged / Count correction / Sample / Other), note (required for Other). It shows the balance after the change and asks for confirmation. |
| **Vendors** | The list shows the vendor and contact person, city, phone and status. Tables at least 52 rem wide also show GSTIN. At 72 rem and above, Email takes a quarter of the table width so long addresses can wrap. |
| **Purchase form** | Vendor (search, with "Add new vendor" inline), invoice number and date, an items table (search a variant by SKU or name; quantity; cost; GST filled in from the product), totals, and the vendor invoice file. **Receive stock** and **Cancel draft** are in a Stock card beside the form, **Save draft** is in the bar for unsaved changes. Receive saves what was changed first, then lists the quantity of each SKU and the total and asks for confirmation. A received or cancelled purchase opens as plain text. |
| **Customer** | The list shows only Customer or Retailer in the Type column. The read-only profile shows verified contact details, saved addresses and, for a retailer, the approval status and a link to the application. The order history (25 a page) leads to each order; without `orders.view` only the number of orders shows. |
| **Retailer review** | Reject and Approve sit beside search at the same height. Reject opens a dialog with common reasons and free text. From 768 px, Business info and automatic GSTIN, PAN and state checks occupy the left column. Contact and History stack on the right and together match its height. Phones stack the cards in reading order. Documents spans the full width below, with tabs, image zoom and an inline PDF viewer. |
| **Staff** | Name, email, role, status and last login. A locked account (five wrong passwords) looks different from a deactivated one, and a temporary password that is still in use is marked. **Add staff** and **Reset password** show the new password once, in a dialog that says so; it is kept in that dialog only, never in the query cache. The page of a person has edit, Deactivate, Reactivate and Reset password, as far as the viewer's own role is strong enough, and the recent activity for `activity.view`. |
| **Roles** | Permissions grouped by module, each with a one-line plain explanation. The Owner role, your own role and a stronger role are locked and say why. Permissions you don't have yourself are off. Before saving, a question lists what is added and removed and how many active staff it touches. The search runs in the browser, because the list is complete. |
| **Settings** | Eight sections (Company, Invoice, Pricing, Delivery, Payments, Orders, Retailers, Website), one form each with its own Save and Discard, a list of sections from 1024 px and a select below that; the section is in the address (`?section=`). A blank GSTIN is allowed and explains that nothing can be dispatched without it. The sample invoice number is only an example. Website chooses the product at the top of the home page. Notifications was removed on 01-01-2027: its saved values still apply, but staff can't change who gets the alerts. |
| **Change password** | A centered card shows the Siddhi Vinayak logo, the signed-in staff member?s name, Log out and three password fields with show buttons. Staff changing their own password can return to their first permitted CRM page. With a temporary password it is the only page that opens (section 12). |
| **Activity** | Read-only feed: when · who · what, with a filter by person, action, type of record, one record and dates. Search looks for a person, an action or the name of a record. An entry opens to show each changed value before and after; what this person may not see says so. The words for actions and fields are in `components/crm/activity-text.ts`: a new action needs a line there. |

**How the product editor saves** (`products/editor/save-product.ts`). One press on Save is several requests, in this order:

```mermaid
flowchart LR
    A[Product details] --> B[New variants] --> C[Changed variants<br>active ones first] --> D[Photos] --> E[Specifications] --> F[Publish<br>only if asked]
```

- Only what changed is sent. It stops at the first step that fails, says what is already saved and keeps the rest in the form. Saving again sends only the rest.
- A variant that goes on gets its prices first, and variants that go on are saved before those that go off. So a published product is complete after every request.
- **A creation whose answer got lost** is sent again first, unchanged and with the same `Idempotency-Key`. What was typed since then follows as a change, so nothing is created twice. A stock adjustment can't be changed afterwards, so its dialog says that the answer is missing, shows the latest stock and keeps the key for the same change.
- **A change whose answer got lost:** the next save first asks the server what it has. If the change arrived, saving goes on from there. If someone else changed the product, it is the usual `VERSION_CONFLICT`.

---

## 8. Design system

### 8.1 Reference research (done 25 Dec 2026)

| Source | How it was checked | What we take | What we avoid |
|---|---|---|---|
| Client Instagram (@siddhi_vinayak_power_solutions) | Opened in the browser; posts and truck graphic inspected | Red / charcoal / white; bold condensed headlines; spec tables on posts; "Powering Industries Efficiently!" | The busy poster collage style |
| Moglix (B2B industrial, India), LED street light listing | Opened in the browser | Left filter rail with counts per value; result count + sort in one toolbar; brand line on cards | Two competing buttons on every card (Add to cart + Buy now); promo banners and badges everywhere |
| IndustryBuying (B2B industrial, India) | Fetched as text (the listing itself didn't render) | Pack unit next to every price ("Roll of 100 metre"); lead-time text on cards; phone + WhatsApp + quotation in the header | Dense home-page carousels |
| McMaster-Carr, cable catalogue | Fetched as text | Spec-driven browsing: spec filters per category and a list view for comparing | Very long filter lists. We show only the spec filters that have values in the category. |
| Schneider Electric India, product range | Fetched as text (product content renders by script and wasn't captured) | A clear split between the public store and the "authorised partners" login, which matches our Trade account idea; Get a quote / Where to buy | Navigation-heavy pages |
| Grainger street-light category | Fetch returned an error page | Nothing | Nothing |
| Shopify Polaris (admin design system) | Docs URL now redirects to a page without layout guidance | List → detail pattern taken from general admin practice instead | Nothing |
| Lenis and Motion docs | Fetched | Setup, nested-scroll prevention, reduced motion, LazyMotion (section 9) | Nothing |
| Hilti India, RS Components India, Milwaukee Tool, Moglix, Dribbble CRM dashboards | Checked for the colour theme; see [color-theme.md §6](color-theme.md) | One red accent, a charcoal strip, a red identity line under the header, a neutral-first CRM | All-red bars and headers; several accent colours on one card |

Behance was **not** opened. Run a visual pass on it before the first high-fidelity screens.

### 8.2 Concept: "Panel board"

The UI borrows from the thing the company builds: an electrical panel.
- **Neutral enclosure:** white and light-grey surfaces with thin 1 px dividers instead of shadows.
- **Labelled sections:** small uppercase labels above groups, like breaker labels.
- **One indicator lamp:**
  - On the store, the logo red marks only the brand and the one main action in view (Add to cart, Place order).
  - In the CRM the main button is charcoal and red means danger only.
  - Prices are never red.
  - The website (`storefront/`) is red and white only, decided by the owner on 1 Jan 2027: no greys and no charcoal. Its prices are in the deep red of the text.
  - The full colour rules are in [color-theme.md](color-theme.md).
- **Spec-first:** numbers are set in tabular figures and specs sit in aligned tables, because buyers compare wattage, sweep and cable size.

This combines McMaster's spec-led browsing, IndustryBuying's unit and lead-time clarity, Moglix's filter counts, Schneider's public/trade split, and the client's own red-and-condensed-type identity. It is not a copy of any one of them.

### 8.3 Tokens

**Colour:** [color-theme.md](color-theme.md) is the source of truth. Its values were measured from the logo (red #BE1622, emblem grey #707070, dark #161616), contrast-checked, and come with usage rules for the store and the CRM. The website in `storefront/` has only white and reds (§3 there), with tokens of its own in `storefront/src/app/globals.css`. For `frontend/`, copy the §5 tokens exactly: the `--sv-*` scales into `frontend/src/styles/color-theme.css` and the `--color-*` names into `globals.css` (CRM) and `store.css` (store) next to it. Don't invent new colours in components. If the original logo file changes the red (info.md Q11), update that document first, then the CSS.

The names and values are in color-theme.md §5 and, for the CRM, crm-style.md §14. `globals.css` declares them in `@theme static`, which gives the classes `bg-action`, `text-text-muted`, `border-border-input`, `bg-bg-muted` and so on.

**The sample store** in `frontend/` follows the home page design approved on 26 Dec 2026. Its tokens are in `frontend/src/styles/store.css`:
- **Font:** Plus Jakarta Sans, 400 to 800, for headings and text; IBM Plex Mono for SKUs.
- **Corners:** 6 px chips, 10 px buttons and fields, 16 px cards, 20 px large bands and sheets.
- **Breakpoints:** 560, 960, 1180 and 1320 px.

**The base tokens**, which the CRM and the 404 page use:

```css
/* frontend/src/styles/globals.css */
@theme static {
  /* Shape. The CRM is rounder: crm-style.md §6 */
  --radius-control: 6px;  /* buttons */
  --radius-field: 4px;
  --radius-badge: 4px;
  --radius-card: 6px;
  --radius-dialog: 10px;  /* sheets, dialogs */

  /* Motion: hover and press 120 ms, popovers and toggles 200 ms, sheets and drawers 320 ms */
  --ease-standard: cubic-bezier(0.2, 0, 0, 1);
  --default-transition-duration: 120ms;
}

@theme inline {
  /* Type */
  --font-sans: var(--font-plex-sans), system-ui, sans-serif;
  --font-mono: var(--font-plex-mono), ui-monospace, monospace;  /* SKUs, order numbers, GSTIN */
}
```

**Typography scale of the store** (px, phone / desktop; body 16 px, line height 1.55):

| Use | Font | Size / line-height | Weight |
|---|---|---|---|
| Listing title (H1) | Plus Jakarta Sans | 32 / 44 | 800 |
| Product title (H1) | Plus Jakarta Sans | 28 / 36 | 800 |
| Section title on the home page | Plus Jakarta Sans | 28 / up to 40 | 800 |
| Section label ("eyebrow") | Plus Jakarta Sans | 13, uppercase, 0.14em tracking | 700 |
| Body | Plus Jakarta Sans | 16 | 400 |
| SKU | IBM Plex Mono | | 400 |

- Fonts are loaded with `next/font/google` (self-hosted, `display: swap`), with Latin subsets only in v1.
- Gujarati/Hindi (info.md Q9) would add Noto Sans Gujarati / Noto Sans Devanagari later.
- The CRM uses IBM Plex Sans. Its sizes are in [crm-style.md §4](crm-style.md).

**Spacing:** 4 px base (Tailwind default). Sections on store pages use 64–96 px vertical space on desktop and 40–56 px on mobile. The gap between form fields is 20 px.

**Layout:** store max width 1320 px with 32 px gutters (20 px under 960 px); 12-column grid on desktop, 4 on mobile. The CRM content area is fluid with short forms capped at 720 px wide.

**Elevation:** no shadows on cards. Shadows only on things that float above the page (menus, popovers, dialogs, sheets): `0 8px 24px rgb(22 22 22 / 0.12)` (grey 950 at 12%).

**Imagery:**
- Real product photos on `bg-bg-muted` (grey 50) at a consistent 1:1 crop with the product centred.
- No stock photos of people in v1.
- The home page may use real photos of the company's work (panels, switchyards) once the client supplies them.

**Icons:** lucide-react at 20 px (16 px in dense tables). Icons support text; they never replace it, except universally known ones (cart, search, close) which always have an `aria-label`.

### 8.4 Component inventory (build these first, in `components/ui`)

- **Ready:** Button (action, crm-action, secondary, ghost, danger; sizes md, sm and icon; loading state) · SuccessButton · Field (label + hint + error) with Input · Select · Checkbox · Segmented (period switch) · QuantityStepper · AmountPad · Badge · Lamp · Card · Dialog, ConfirmDialog · Sheet (menu drawer) · Popover · Menu · Tooltip · Textarea · Switch · MoneyInput · FileDrop · Skeleton · Loader · EmptyState, StackedEmptyState, LoadError · Toaster (Sonner).
- **Made with the first screen that needs it:** Combobox (searchable) · Radio cards · PhoneInput (+91 fixed) · OtpInput (6 boxes, paste support) · Tabs · Breadcrumbs.

`npm run dev` shows the finished ones in all their states on `/crm/gallery/`. Textarea, Switch, MoneyInput and FileDrop are not on it yet: see them in the product editor. That page is not part of the build. Which ones started as open-source parts: `frontend/THIRD-PARTY.md`.

Button variants in `frontend/` follow its colour rules. The website has its own classes (`btn` and `btn-red` in `storefront/src/app/globals.css`), red and white only: [color-theme.md §3](color-theme.md).
- **`action`** (store main button): red 600, one per view.
- **`crm-action`** (CRM main button): charcoal grey 900. Shapes, sizes and states in the CRM: [crm-style.md §7.1](crm-style.md).
- **`secondary`**: white with a grey 400 border.
- **`ghost`**.
- **`danger`** (CRM only): red 700, always followed by a confirmation step.

The store has its own Button, Sheet and QuantityStepper in `components/store/ui/`, with larger sizes and more variants (dark, outline, white…).

`StatusBadge` takes its colours from the status mapping in [color-theme.md §4](color-theme.md) (text on tint, label always shown):

| Area | Status → tint |
|---|---|
| Orders | Awaiting payment → amber · Placed, Confirmed, Packed, Dispatched, Out for delivery → blue · Delivered → green · Cancelled → grey |
| Payments | Unpaid, Refund pending → amber · Paid → green · Refunded → grey |
| Retailers | Pending → amber · Approved → green · Rejected → red · Suspended → grey |
| Enquiries | New → amber · In progress, Quoted → blue · Won → green · Closed → grey |
| Stock | In stock → green · Only N left → amber · Out of stock → grey on the store, red in the CRM |
| Purchases | Draft → amber · Received → green · Cancelled → grey |

---

## 9. Motion and smooth scroll

### 9.1 Motion setup

```tsx
// components/motion/motion-provider.tsx
"use client";
import { LazyMotion, domAnimation, MotionConfig } from "motion/react";

export function MotionProvider({ children }: { children: React.ReactNode }) {
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  );
}
// Components use the small `m` component, not `motion`:
//   import * as m from "motion/react-m";
```

- `LazyMotion` with `m` keeps the first load at about 5 KB, compared with about 33 KB for the full `motion` component. `strict` throws if someone uses `motion.*` by mistake.
- `reducedMotion="user"` turns off transform and layout animations for users who ask for reduced motion; fades still work.
- `AnimatePresence` children need stable keys (never the array index), and the condition goes **inside** `AnimatePresence`.

### 9.2 Where motion is used

| Place | Animation | Duration |
|---|---|---|
| Cart drawer, filter sheet, mobile menu | slide + fade | `slow` (320 ms) |
| Add to cart | button shows "Added ✓" for 1.5 s; cart count does a small scale pop | `base` |
| Variant change | price and stock crossfade | `base` |
| Product gallery | crossfade between images | `base` |
| Spec table "Show all" / accordions | height expand | `base` |
| Toasts | slide in from bottom | `base` |
| Home page sections | fade-up **once** as they enter view (`whileInView`, `viewport={{ once: true }}`) | `slow` |
| Home page of `storefront/` | the intro, the category chips and the products are there at once, without JavaScript. The sections below them fade up as above | – |
| Home category tiles | each tile rises **once** as it enters view, staggered across the row; its photo settles from a slight zoom | 0.6–1.4 s |
| CRM | Dialogs, sheets, toasts, popovers, charts growing once, the theme change, and one short burst after a rare success. Times: [crm-style.md §9](crm-style.md) | `fast`–`slow` |

Not allowed:
- parallax;
- scroll-jacking;
- animated gradients or glows;
- looping decorative animation;
- page-transition animations between routes;
- reveal animations on catalogue, cart, checkout or any CRM page.

### 9.3 Lenis (store only)

```tsx
// app/(store)/layout.tsx  (inside a client wrapper)
import { ReactLenis } from "lenis/react";
import "lenis/dist/lenis.css";

<ReactLenis root options={{ lerp: 0.12, smoothWheel: true, syncTouch: false, anchors: true }}>
  {children}
</ReactLenis>
```
- **Touch devices keep native scrolling** (`syncTouch: false`), which is the default and is more reliable on iOS.
- **Reduced motion:** `respectReducedMotion` defaults to `true`, so smoothing is switched off for users who prefer reduced motion. Never set it to `false`.
- **Nested scroll areas:** put `data-lenis-prevent` on every element that scrolls inside the page: the cart drawer body, filter sheet, dialogs, combobox and select lists, and the spec table on mobile if it scrolls sideways.
- **Route change:** Next.js sets the scroll position: the top for a new page, the section for a `#` link and the old place for Back. Call `lenis.reset()` in a layout effect when the pathname changes (`storefront/src/components/providers.tsx`). Without it, a wheel glide still running at the click carries on and the new page opens part-way down. Don't call `scrollTo(0)` there: it breaks Back and `#` links.
- **Scroll to first form error:** use `lenis.scrollTo(element, { offset: -96 })` to clear the sticky header, then focus the field.
- Let `ReactLenis` run its own animation-frame loop. Don't start a second `requestAnimationFrame` loop or a GSAP ticker for it.
- Check the exact `lenis/react` props against the package README at install time; the core options above are from the Lenis README.
- **No Lenis** under `/crm`, `/checkout` or `/account`: the wrapper renders plain children there. Forms and tables behave best with native scrolling.

---

## 10. Forms and validation

- Every form uses React Hook Form with a Zod schema from `frontend/src/shared/schemas`. **PHP checks every request again with its own rules**, because browser checks can be bypassed. So that the two never drift apart, one shared file of examples (`shared-tests/`: value → accepted or refused) is run by both Vitest and PHPUnit.
- Validation runs on blur first, then on change once a field has an error. All fields are checked on submit, and the page scrolls to and focuses the first error.
- Server errors: the API returns `error.fields` (see [backend.md §4](backend.md)). The form maps them with `setError(path, { message })`. Errors that are not about one field show in a banner above the submit button.
- **Messages:** plain sentences that say how to fix the problem ("Enter a 6-digit pincode"). No "Invalid input".

Field rules (in `frontend/src/shared/schemas/common.ts`):

| Field | Rule | Input help |
|---|---|---|
| Mobile | 10 digits, starts with 6–9; stored as `+91XXXXXXXXXX` | `+91` fixed prefix, numeric keypad (`inputMode="numeric"`) |
| Email | Valid email, stored lower-case | `type="email"` |
| Password | At least 8 characters, at most 72 bytes; the server also refuses common passwords | Show/hide toggle; strength hint |
| OTP | 6 digits | One-time-code autofill (`autoComplete="one-time-code"`) |
| GSTIN | `^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$` + check digit + valid state code | Auto upper-case; the hint says "15 letters and digits" |
| PAN | `^[A-Z]{5}[0-9]{4}[A-Z]$`; must equal GSTIN characters 3–12 | Pre-filled from GSTIN |
| Pincode | 6 digits, first digit 1–9 | Numeric keypad |
| SKU | Up to 40 letters, digits and `- . _ /`, no spaces; stored in capitals | Auto upper-case |
| Slug | Small letters, digits and single hyphens, at most 220 | Follows the name of a new product |
| HSN | 4, 6 or 8 digits | Numeric keypad |
| State | One of the Indian states/UTs in `constants.ts` | Select |
| Money | ₹0.01 – ₹21,00,000 per unit; up to 2 decimals | `MoneyInput` |
| Quantity | Whole number 1–9,999 | `QuantityStepper` |
| Upload | Type and size by purpose (backend.md §7.10) | `FileDrop` shows the allowed types |

---

## 11. Talking to the API

### 11.1 `api-client.ts`
- Base path `/api/v1`, JSON in and out, `credentials: "same-origin"`.
- Adds `Idempotency-Key` (a UUID made once per user action and reused on retries) on every endpoint marked 🔁 in [backend.md §8](backend.md): place order, payment verify, add product, add variant, add vendor, stock adjustment, add purchase, receive purchase, record payment, record refund, record return.
- Throws an `ApiError { status, code, message, fields?, requestId }`.
- Shows the `requestId` in error toasts ("Something went wrong. Reference: req_8F2K…") so staff can report it.
- **On `401`:**
  - store pages go to `/login?next=<current>`;
  - CRM pages go to `/crm/login?next=<current>`;
  - a login page stays where it is and shows the error.
- **`next` must be one of our own paths:** it starts with a single `/`, not `//` or `/\`. Anything else is ignored.
- **On `403 PASSWORD_CHANGE_REQUIRED`:** go to `/crm/account/`.
- **On `403 FORBIDDEN`** in the CRM: show "You don't have access to this. Ask the owner." Never a blank page.

### 11.2 Query keys (`lib/query-keys.ts`)
```ts
export const qk = {
  cart: ["cart"] as const,
  viewer: ["viewer"] as const,
  products: (params: ProductListParams) => ["products", params] as const,
  product: (slug: string) => ["product", slug] as const,
  myOrders: (params: PageParams) => ["my-orders", params] as const,
  myOrder: (no: string) => ["my-order", no] as const,
  crm: {
    orders: (p: OrderFilters) => ["crm", "orders", p] as const,
    order: (id: string) => ["crm", "order", id] as const,
    products: (p: ProductFilters) => ["crm", "products", p] as const,
    product: (id: string) => ["crm", "product", id] as const,
    inventory: (p: InventoryFilters) => ["crm", "inventory", p] as const,
    retailers: (p: RetailerFilters) => ["crm", "retailers", p] as const,
    // …one entry per list/detail
  },
};
```
- After a mutation, invalidate the exact keys it affects. For example, an order status change invalidates `crm.order(id)`, `crm.orders` and the dashboard.
- Default `staleTime`: 30 s for CRM lists and 0 for cart and checkout quotes.

### 11.3 Cart behaviour
- **Logged in:** the cart lives on the server.
  - Quantity changes update the UI immediately and roll back with a toast if the server refuses.
  - The server's response is the final word on prices and stock.
- **Visitors:** a guest cart in `localStorage` (`sv_guest_cart`) holding **only** `{ variantId, quantity }`, never prices.
  - The drawer and page get prices from `POST /store/cart/preview`, which prices for a visitor.
  - **After login or sign-up:** call `POST /store/cart/merge` with the guest items, clear `localStorage`, and refresh the cart. A retailer then sees trade prices.

---

## 12. Auth and permissions in the UI

- **Page guards run in the browser.** A guard component calls `/auth/me` (store) or `/crm/auth/me` (CRM), shows a skeleton while it waits, and then shows the page or redirects:
  - `/account/*` and `/checkout` without a store login go to `/login`;
  - `/crm/*` (except `/crm/login`) without a staff login goes to `/crm/login`;
  - staff with `mustChangePassword` go to `/crm/account/` from every CRM address. The account page omits the sidebar and top bar, so the menu, search and bell make no requests;
  - `/crm/` without `dashboard.view` goes to the first page in the menu that this role may open, and to `/crm/account/` when there is none (`firstPage` in `menu.ts`). Such a role has no bell;
  - `/retailer/application` is guarded by `GET /retailer-application`.
- **Guards are only convenience.** Anyone can download the CRM's HTML and JavaScript, but they contain no data. The PHP API checks the login and permission on every request.
- `usePermissions()` reads `permissions: string[]` from `/crm/auth/me` through TanStack Query. Its cache is shared by all components, so no provider of our own is needed. It asks again when the tab or the window gets the focus, and when the API refuses something with `403`. If another person has logged in, or a right to view something was taken away, everything else in the cache is thrown away and loaded again. After any other change of permissions it is loaded again while the page, and what is typed in it, stays.
  - `usePermissions().can("prices.edit")` decides what to show or disable, and `<PermissionGate permission="…">` hides blocks.
  - Disabled controls carry a tooltip: "Needs permission: Change prices".
- Store and CRM sessions use different cookies. Being logged in to one never logs you in to the other.

---

## 13. Copy and formatting

- **Money:** `new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" })` gives `₹1,23,456.00`.
  - Store pages hide `.00` on whole-rupee prices.
  - CRM tables and invoices always show 2 decimals.
- **Dates:** shown in IST. Store: "24 Dec 2026, 3:42 pm". CRM tables: "24-12-2026 15:42". Relative time ("5 min ago") is used only in the activity feed and the dashboard.
- **Units:** always next to the quantity and price ("12 coils", "per metre").
- **IDs:** order numbers, SKUs, GSTIN and PAN in `font-mono`, with a copy button where useful.
- **Words:** use the glossary in [info.md §2.1](info.md) (Customer, Retailer, Vendor, Staff). Buttons are verbs: "Add to cart", "Place order", "Mark as packed", "Approve retailer".

---

## 14. Accessibility (WCAG 2.1 AA)

- Text contrast ≥ 4.5:1 (≥ 3:1 for large text and UI borders). The values in [color-theme.md](color-theme.md) are contrast-checked. Follow its "never" rules: no small text on red 500, and no red 600 text on charcoal.
- **Keyboard and focus:**
  - Everything works with the keyboard.
  - A visible focus ring (2 px grey 900 outline with a 2 px offset, `--color-focus`) is never removed. It shows on white and on red buttons. On charcoal the ring is white (`--color-focus-inverse`). On the website it is deep red, and white on red surfaces and photos.
  - Dialogs and sheets trap focus and return it to the trigger when they close (Radix does this).
- **Touch targets** are at least 44 × 44 px on the store and on CRM screens used on phones.
- **Labels and errors:** every input has a real `<label>`. Errors are linked with `aria-describedby` and announced.
- **Announcements:** cart updates and status changes are announced through an `aria-live="polite"` region.
- **Status:** never shown by colour alone; badges have text.
- **Reduced motion:** honoured by both Motion and Lenis.
- **Testing:** `@axe-core/playwright` runs on every page in the E2E suite, and serious or critical issues fail the build.

---

## 15. Performance budgets

Measured on a mid-range Android phone over 4G (Lighthouse mobile + real-user Web Vitals):

| Metric | Target |
|---|---|
| LCP (home, listing, product page) | < 2.5 s |
| INP | < 200 ms |
| CLS | < 0.1 |
| First-load JS (product page) | ≤ 170 KB gzipped |

How:
- the built HTML shows the layout at once; the product, price and stock follow from one API call;
- `next/image` with our own loader and correct `sizes`. PHP saves every product photo as WebP in fixed widths (backend.md §7.10), and the loader picks one;
- only the main product image has `loading="eager"` and `fetchPriority="high"`;
- skeletons the same size as the real content, so nothing jumps;
- fonts through `next/font`;
- Razorpay script only on `/checkout`, and form libraries only on pages with forms;
- Embla only on mobile galleries;
- `LazyMotion`.

**Risk:** the main image now waits for the API, so LCP is harder to reach than with server-rendered pages. Measure a real product page on Bluehost early. If it misses the target, the PHP file behind product pages adds a preload link for the main photo.

---

## 16. SEO

- **Fixed pages** (home, about, contact, policies) get their title, description, canonical and Open Graph image at build time.
- **Product, category and brand pages** go through a small PHP file. It takes the built page and fills in the title, description, canonical, Open Graph image and JSON-LD from the database (backend.md §7.16). It answers a real 404 for an unknown slug. After loading, the page also sets the browser title from the API data.
- JSON-LD:
  - `Organization` and `LocalBusiness` on Home and Contact (address, phone, geo);
  - `Product` + `Offer` on product pages, written by PHP **with the customer price only**;
  - `BreadcrumbList` on listing and product pages.
- `/sitemap.xml` is made by PHP from the database, so it is always current. It lists published products, categories, brands and the fixed pages.
- `robots.ts` (built into `robots.txt`) disallows `/crm`, `/account`, `/checkout`, `/cart`, `/retailer` and `/api`, but **allows `/api/v1/store/`**. Google needs that data to see the product content.
- `/search` is not in robots; it uses `noindex`, which Google can only read if it may open the page.
- Clean slugs (`/product/agni-crf60a-led-flood-light`). When a slug changes, the backend keeps the old one and PHP redirects with a 308.

---

## 17. Testing

| Level | Tool | What |
|---|---|---|
| Unit | Vitest | `format.ts` (money, dates), Zod schemas against the shared examples in `shared-tests/` (GSTIN check digit, PAN↔GSTIN match), `PriceBlock` states, `VariantPicker` selection logic, cart merge helper |
| Component | Vitest + Testing Library | Forms show server field errors; `PermissionGate`; `StickySaveBar` dirty-state handling |
| E2E | Playwright (+ axe) | The 10 flows in [info.md §12](info.md), run on the exported site under Apache + PHP (XAMPP) with a seeded database, not on `next dev`, at mobile (390 px) and desktop (1440 px) sizes |
| Visual check | SEO browser (per the team's working rules) | Each finished screen is checked by hand as a real user would: store on mobile + desktop, CRM on desktop + tablet |

E2E must include one check that a **customer session's HTML and API responses never contain a retailer price**. Fetch a product page and its API JSON as a customer and assert that the retailer price is absent.

---

## 18. Frontend build order

CRM work follows the order in [crm-plan.md](crm-plan.md) instead.

Each step follows the team loop: build → lint/type-check → check in the browser → fix → review → next.

0. **Proof:** one dummy product page on Bluehost, through `.htaccess`, PHP and the built page, with the right title, a real 404 and a 308.
1. **Foundation:** tokens, fonts, `components/ui` primitives, `MotionProvider`, Lenis wrapper, `api-client`, formatters, Zod schemas and the shared examples.
2. **Store browsing:** header, home, listing (filters, grid/list), product page, `PriceBlock`, search. Designed on sample data, except search; still to be connected to PHP (section 3.2).
3. **Accounts:** sign-up (customer, retailer with uploads), OTP, login, forgot password, retailer application page.
4. **Cart and checkout:** guest cart, merge, cart drawer and page, checkout, Razorpay, success page.
5. **My account:** orders, order tracking timeline, addresses, profile, business.
6. **CRM shell:** login, layout, nav by permission, dashboard.
7. **CRM catalogue:** categories, product editor, variants and prices.
8. **CRM stock:** inventory, adjustments, vendors, purchases.
9. **CRM orders:** list, detail, status steps, dispatch dialog, invoices, cancel, payments/refunds.
10. **CRM people:** customers, retailer review, staff, roles, settings, activity log.
11. **Hardening:** E2E suite, axe, performance budgets, SEO checks.
