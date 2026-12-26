# Frontend — Siddhi Vinayak Power Solutions Store + CRM

How the website and the CRM screens are built. Read [info.md](info.md) first; it defines the business rules, roles and flows. [database.md](database.md) and [backend.md](backend.md) cover the data and the API.

Last updated: 25 Dec 2026.

---

## 1. Principles

1. **Plain and fast for real buyers.** Most buyers arrive on a phone from Instagram or WhatsApp. They should see the price, the stock and the Add to cart button without scrolling.
2. **Simple for non-technical staff.** In the CRM each screen has one main job and one main button. Labels use plain words, and there is plenty of space between elements.
3. **The server decides prices and permissions.** The frontend only shows what the API or server component returns. It never works out which price a user should see, and hiding a button is never the security check (see [backend.md](backend.md)).
4. **Purposeful motion.** Animation explains a change, such as an item going into the cart or a drawer opening. It is never decoration.
5. **One codebase.** The store, the CRM and the API live in one Next.js app (decided in [info.md §10](info.md)).

---

## 2. Tech stack

| Need | Choice | Notes |
|---|---|---|
| Framework | **Next.js**, latest stable, App Router | React Server Components by default; client components only where there is interaction |
| Language | **TypeScript**, `strict: true` | No `any` in shared types |
| Styling | **Tailwind CSS v4** | Design tokens live in `@theme` (section 8.3) |
| UI primitives | **Radix UI**, via shadcn/ui source copied into `components/ui` | Fully restyled to our tokens. The default shadcn look must not ship. |
| Animation | **Motion** (`motion` package, `motion/react`) | Loaded through `LazyMotion` (section 9) |
| Smooth scroll | **Lenis** (`lenis`, `lenis/react`) | Store pages only, never the CRM (section 9) |
| Server state | **TanStack Query** | Client-side fetching, caching and mutations against `/api/v1` |
| CRM tables | **TanStack Table** | Sorting, column visibility, server-side pagination |
| Forms | **React Hook Form** + **Zod** (`@hookform/resolvers`) | Zod schemas are shared with the backend (`src/shared/schemas`) |
| URL state | **nuqs** | Filters, sort and page live in the URL, so lists can be shared and survive a refresh |
| Toasts | **Sonner** | Success and failure messages after actions |
| Icons | **lucide-react** | One icon set, 1.75 px stroke, 20 px default size |
| Carousel | **Embla Carousel** | Product gallery swipe on mobile only |
| File upload | **react-dropzone** | Retailer documents, product photos, vendor invoices |
| Dates | **date-fns** (+ `date-fns-tz`) | Shown in IST (Asia/Kolkata) |
| Payments | **Razorpay Checkout.js** | Loaded only on the checkout page |
| Class helpers | `clsx` + `tailwind-merge` | Via a `cn()` helper |
| Unit tests | **Vitest** + Testing Library | Components and hooks |
| E2E tests | **Playwright** + `@axe-core/playwright` | The flows in [info.md §12](info.md), plus accessibility checks |
| Lint/format | ESLint (`next/core-web-vitals`, `typescript`) + Prettier | Runs in CI and on pre-commit |
| Package manager | **pnpm** | |

Rules:
- Don't add a UI kit (MUI, Chakra, Ant). Radix primitives plus our own styles are enough.
- Check bundle size before adding a client dependency (`next build` output). Nothing above about 15 KB gzipped goes into the store's first load without a reason written in the PR.

---

## 3. Project structure

```
src/
  app/
    (store)/                      # public website — has Lenis, store header/footer
      layout.tsx
      page.tsx                    # home
      products/page.tsx           # all products + filters
      category/[slug]/page.tsx
      brand/[slug]/page.tsx
      product/[slug]/page.tsx     # ?v=<sku> selects a variant
      search/page.tsx
      cart/page.tsx
      checkout/page.tsx
      checkout/success/[orderNumber]/page.tsx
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
        orders/[orderNumber]/page.tsx
        addresses/page.tsx
        profile/page.tsx
        business/page.tsx         # retailers only
      about/page.tsx
      contact/page.tsx
      policies/[slug]/page.tsx    # terms, privacy, shipping, returns, cancellation
    crm/
      login/page.tsx
      (app)/                      # requires a staff session — sidebar shell
        layout.tsx
        page.tsx                  # dashboard
        orders/…  products/…  categories/…  brands/…  inventory/…
        purchases/…  vendors/…  customers/…  retailers/…
        staff/…  roles/…  settings/…  activity/…  account/…
    api/v1/…                      # route handlers — see backend.md
    sitemap.ts  robots.ts  not-found.tsx  error.tsx  global-error.tsx
  components/
    ui/          # primitives: Button, Input, Select, Checkbox, Switch, Dialog, Sheet,
                 # Popover, Tabs, Table, Badge, Skeleton, Field, FileDrop, MoneyInput…
    store/       # Header, SearchBox, CategoryMenu, ProductCard, ProductRow, PriceBlock,
                 # VariantPicker, SpecTable, FilterRail, CartDrawer, QuantityStepper,
                 # OrderTimeline, AddressForm, WhatsAppButton…
    crm/         # Shell, SideNav, PageHeader, FilterBar, DataTable, StatusBadge,
                 # KeyValueList, DocumentViewer, ConfirmDialog, StickySaveBar,
                 # PermissionGate, EmptyState, StatTile…
    motion/      # MotionProvider, presets (fade, slide, pop), Reveal
  hooks/         # useCart, useViewer, useDebounce, usePermissions…
  lib/
    api-client.ts      # fetch wrapper: JSON, errors, Idempotency-Key, request id
    query-keys.ts      # every TanStack Query key in one place
    format.ts          # money (₹, en-IN), dates (IST), phone, units
    cn.ts
  shared/              # imported by BOTH frontend and backend
    schemas/           # Zod schemas (forms + API validation)
    permissions.ts     # permission keys + labels
    constants.ts       # Indian states + GST codes, order statuses, units…
  server/              # backend only (services, db) — see backend.md
  styles/globals.css   # Tailwind + @theme tokens
```

Rules:
- `src/server/**` files start with `import "server-only"`. A client component can never import them.
- Components never import Prisma. Server components get data through services (`src/server/services/*`); client components get it through `/api/v1`.

---

## 4. Rendering, data and caching

| Where | How data is loaded |
|---|---|
| Server components (page first load) | Call the service layer directly with the current **viewer** (`getViewer()` reads the session cookie). No HTTP call to our own API. |
| Client components (interaction) | TanStack Query → `/api/v1/...` |
| Mutations | Always `/api/v1/...` (POST/PATCH/PUT/DELETE) through `api-client.ts` |

### 4.1 Price safety (most important frontend rule)

- The services return **viewer DTOs**. A product reaches the browser with **one** `price` object for the current viewer, never both the customer and retailer prices.
- Store pages read the session, so they render **per request** (dynamic). Shared product content (names, specs, photos) may be cached on the server with cache tags. The cached object is always passed through `toViewerProduct(product, viewer)` before it reaches a component.
- Never put a retailer price into:
  - a statically generated page;
  - `localStorage`;
  - JSON-LD;
  - Open Graph tags;
  - an analytics event.
- Store API responses come with `Cache-Control: private, no-store` (set by the backend). The frontend never adds its own HTTP caching to them.
- After login or logout, call `router.refresh()` and `queryClient.clear()` so no page or query keeps the previous viewer's prices.

### 4.2 Cache tags (server-side product content)

| Tag | Revalidated when |
|---|---|
| `product:<id>` | Product, variant, image or spec saved in the CRM |
| `category:<id>` / `categories` | Category saved |
| `brand:<id>` / `brands` | Brand saved |
| `settings:public` | Public settings saved (contact info, delivery rules, price display) |

The backend calls `revalidateTag()` after the database transaction commits.

---

## 5. Routes

### 5.1 Store

| Route | Who | Notes |
|---|---|---|
| `/` | everyone | Home |
| `/products` | everyone | All products, with filters in the URL |
| `/category/[slug]` | everyone | Category listing (two levels) |
| `/brand/[slug]` | everyone | Brand listing |
| `/product/[slug]` | everyone | Product page; `?v=SKU` picks the variant |
| `/search?q=` | everyone | Results; `noindex` |
| `/cart` | everyone | Visitors see a guest cart (section 11.3) |
| `/checkout` | customer / approved retailer | Visitors are sent to `/login?next=/checkout` |
| `/checkout/success/[orderNumber]` | the order's owner | |
| `/login`, `/signup`, `/signup/customer`, `/signup/retailer`, `/forgot-password` | visitors | Logged-in users are redirected to `/account` |
| `/retailer/application` | pending or rejected retailer (application session) | Status, rejection reason, **Edit and re-submit** |
| `/account/*` | customer / approved retailer | `/account/business` is for retailers only |
| `/about`, `/contact`, `/policies/[slug]` | everyone | |

### 5.2 CRM

Every CRM route checks the permission on the server, in the page and again in the API. The nav hides links the staff member can't use.

| Route | Permission |
|---|---|
| `/crm/login` | none |
| `/crm` (dashboard) | `dashboard.view` |
| `/crm/orders`, `/crm/orders/[id]` | `orders.view` (actions: `orders.update_status`, `orders.cancel`, `payments.record`) |
| `/crm/products`, `/crm/products/[id]` | `catalog.view` (edit: `catalog.edit`; prices: `prices.edit`; cost: `cost_price.view`) |
| `/crm/products/new` | `catalog.edit` |
| `/crm/categories`, `/crm/brands` | `catalog.view` (edit: `catalog.edit`) |
| `/crm/inventory`, `/crm/inventory/[variantId]` | `catalog.view` (adjust: `stock.adjust`) |
| `/crm/purchases`, `/crm/purchases/[id]` | `purchases.view` (create/receive: `purchases.manage`) |
| `/crm/purchases/new` | `purchases.manage` |
| `/crm/vendors`, `/crm/vendors/[id]` | `purchases.view` (edit: `purchases.manage`) |
| `/crm/customers`, `/crm/customers/[id]` | `customers.view` |
| `/crm/retailers`, `/crm/retailers/[id]` | `customers.view` (approve/reject/suspend: `retailers.approve`) |
| `/crm/staff`, `/crm/staff/[id]`, `/crm/roles`, `/crm/roles/[id]` | `staff.manage` |
| `/crm/settings` | `settings.manage` |
| `/crm/activity` | `activity.view` |
| `/crm/account` | any staff (change own password) |

The permission keys are defined in `src/shared/permissions.ts` and listed in [backend.md §6](backend.md).

---

## 6. Store screens

### 6.1 Header (all store pages)
- **Top strip** (thin, charcoal grey 950): "24/7 Industrial Power Solutions", phone `+91 99983 20254`, a WhatsApp link, and for visitors only: *"Shop owner or contractor? Get trade prices →"*, linking to `/signup/retailer`. Text is grey 300; any red text here uses red 400.
- **Under the header:** a 3 px red 600 line, the brand identity line.
- **Main bar:** logo, search box (takes the full middle on desktop, opens a full-screen sheet on mobile), Account and Cart (with item count).
- **Category bar:** top-level categories. Hovering (desktop) or tapping (mobile) shows the second level as a plain list with no images.
- **Sticky on scroll:** only the main bar stays; the strip and category bar scroll away.
- An approved retailer sees a small **"Trade account"** tag next to Account, so they know they are seeing trade prices.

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
- **Empty result:** "No products match these filters", with a **Clear filters** button and the WhatsApp link.

### 6.3 Product page

```
┌──────────────────────────────┬─────────────────────────────┐
│ Gallery (thumbnails + main)  │ Brand · Model no.           │
│                              │ Product name (H1)           │
│                              │ PriceBlock (full)           │
│                              │ VariantPicker               │
│                              │ Stock line                  │
│                              │ Qty stepper  [Add to cart]  │
│                              │ Ask on WhatsApp · Call      │
├──────────────────────────────┴─────────────────────────────┤
│ Specifications (table)   │ Description   │ Downloads       │
├────────────────────────────────────────────────────────────┤
│ More from this category                                    │
└────────────────────────────────────────────────────────────┘
```
- **Desktop:** the buy box on the right is sticky while the gallery scrolls.
- **Mobile:** the order is gallery, name, price and buy box. A bottom bar with price + **Add to cart** stays visible once the main button scrolls off screen.
- **VariantPicker:** buttons for up to 6 options per dimension (e.g. "450 mm / 600 mm / 750 mm"), a select for more. Unavailable options look crossed out but can still be chosen, so the buyer can see "Out of stock".
- **Changing the variant** updates the URL (`?v=SKU`, using `replace`), the price, the stock and the gallery (if that variant has its own photos), without reloading the page.
- **Spec table:** two columns (name, value) with numbers in tabular figures. Long tables show 8 rows and a **Show all specifications** button.
- **Out of stock:** the price still shows. The button is disabled with the label "Out of stock", and **Ask on WhatsApp** becomes the main action.
- **WhatsApp link:** `https://wa.me/919998320254?text=` with a prefilled message ("Hi, I want to ask about <product> (<SKU>)"). The number comes from public settings, not from code.

### 6.4 PriceBlock

One component with every price state, so price wording is the same on every page:

| Viewer | Shows |
|---|---|
| Visitor / customer | **₹1,180** · "incl. GST" · "per piece". If the MRP is higher: ~~₹1,499~~ (muted grey 500) and "21% off" (green #17683A). |
| Approved retailer | Label **Trade price** (neutral badge: grey 700 on grey 100) · **₹1,000 + GST** · "per piece". Under it: "Retail ₹1,180". |
| Any viewer, out of stock | Price shown in muted colour with a grey "Out of stock" badge (grey, because the buyer can't act on it) |

The price itself is always grey 900, never red.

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
- **Online payment:** open Razorpay Checkout with the `razorpayOrderId` returned. On success, call the verify endpoint, then go to `/checkout/success/[orderNumber]`.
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
- **Invoice:** the "Download GST invoice" button appears from Dispatched onwards.
- **Cancel order:** shown only while the buyer is allowed to cancel (Placed or Confirmed). It asks for confirmation and a reason picked from a short list.

---

## 7. CRM screens

### 7.1 Shell
- **Left sidebar:** logo, then nav groups:
  - **Sell:** Orders, Customers, Retailers.
  - **Catalogue:** Products, Categories, Brands.
  - **Stock:** Inventory, Purchases, Vendors.
  - **Admin:** Staff, Roles, Settings, Activity.
- Badge counts on Orders (waiting to confirm) and Retailers (pending).
- **Active menu item:** red 50 background with red 700 text, the only brand red in the CRM shell.
- **Selected table rows:** grey 100, never red.
- **Top bar:** page title area and the staff menu (name, role, Change password, Sign out).
- On tablet the sidebar collapses to icons with labels on hover. On phone it becomes a drawer. The CRM must work on a phone for order status updates, but the main target is desktop.
- **No Lenis in the CRM** (native scrolling), and only minimal motion (section 9).

### 7.2 List page pattern (every index screen)
```
PageHeader:  Title (+ count)                          [Primary action]
FilterBar:   [Search……]  [Status ▾] [Date ▾]  More filters · Clear
DataTable:   sortable columns · row click opens detail · 25 rows/page
Footer:      "1–25 of 312"  ‹ 1 2 3 … ›
```
- At most **3 visible filters**; the rest go under "More filters". Filters live in the URL (nuqs).
- **Status** is always a `StatusBadge` with text, never colour alone.
- **Empty state:** one sentence and one action ("No purchases yet. **Add purchase**").
- **Loading:** skeleton rows the same height as real rows (no layout jump).
- **Shortcut:** `/` focuses the search box.

### 7.3 Detail page pattern
```
← Back to orders
Title  [StatusBadge]                     [Secondary]  [Primary: next step]
┌──────────────────────────────┬────────────────────────┐
│ Main: items / timeline        │ Side: customer, payment│
│                               │ delivery, notes        │
└──────────────────────────────┴────────────────────────┘
```
- **One primary button** (charcoal `crm-action`), which is always the next sensible step (e.g. "Mark as packed").
- Destructive actions (Cancel order, Reject, Deactivate) use the red `danger` style. They always open a `ConfirmDialog` that says what will happen ("Stock for 3 items will be put back"). Because the main button is charcoal and danger is red, Approve and Reject never look alike.

### 7.4 Forms
- **Layout:** one column, labels above fields, helper text below the label, error text below the field in red with an icon.
- **Long forms** (product, purchase) are split into titled sections. A `StickySaveBar` appears when there are unsaved changes: "Unsaved changes · **Discard** · **Save**". Leaving the page with unsaved changes asks for confirmation.
- **Saving:** the Save button shows progress and fields are locked while saving.
  - On success: a toast and fresh data.
  - On a `VERSION_CONFLICT` (someone else saved first): "This product was changed by Priya at 3:42 PM. **Reload** to see the latest." Never overwrite silently.

### 7.5 Key CRM screens

| Screen | What makes it simple |
|---|---|
| **Dashboard** | Four `StatTile`s (New orders today, To dispatch, Retailers waiting, Low stock), each linking to the filtered list. Under them, a "Needs attention" list of the 5 oldest items to act on. No charts in v1. |
| **Order detail** | The primary button moves the order one step. **Mark as dispatched** opens a dialog with the required delivery fields: method, carrier, tracking/LR number or vehicle number, expected date, and the e-way bill number for consignments over ₹50,000. COD orders at Delivered show **Record payment received** (`payments.record`). Prints: packing slip, GST invoice. |
| **Product editor** | Sections in this order:<br>• Basic info<br>• Photos (drag to reorder; the first is the main photo)<br>• Specifications (add/remove rows)<br>• Variants (inline table)<br>• Tax (HSN, GST rate)<br>• Visibility<br><br>The Visibility switch shows a checklist of what is missing before the product can go live. Price cells are read-only without `prices.edit`, and the cost price is hidden without `cost_price.view`. |
| **Price input** (`MoneyInput`) | Type in rupees; it is stored in paise. A live preview reads "Customer pays ₹1,180.00 incl. 18% GST". An "Enter incl. GST" toggle converts for you. The retailer price shows an error if it is above the customer price. |
| **Inventory** | Table of variant, SKU, stock and low-stock level, with an **Adjust** button per row. Adjust opens a dialog: ± quantity, reason (Damaged / Count correction / Sample / Other), note. **History** opens the movement list. |
| **Purchase form** | Vendor (search, with "Add new vendor" inline), invoice number and date, an items table (search a variant by SKU or name; quantity; cost; GST filled in from the product), totals, and the vendor invoice file. Buttons: **Save draft** and **Receive stock**. Receive asks for confirmation: "This adds 120 items to stock. You can't edit this purchase afterwards." |
| **Retailer review** | Split view:<br>• **Left:** details with automatic checks (GSTIN format ✓, PAN matches GSTIN ✓, GSTIN state matches address state ✓/✗).<br>• **Right:** `DocumentViewer`, with tabs per document, image zoom and the PDF inline.<br>• **Bottom bar:** **Reject** (dialog with common reasons to pick plus free text) and **Approve**. |
| **Roles** | Permissions grouped by module, each with a one-line plain explanation. The Owner role is locked. Saving shows how many staff are affected. |
| **Activity** | Read-only feed: who · what · when, with a filter by person, type and date. Rows expand to show before/after values. |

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
| Hilti India, RS Components India, Milwaukee Tool, Moglix, Dribbble CRM dashboards | Checked for the colour theme; see [docs/color-theme.md §6](docs/color-theme.md) | One red accent, a charcoal strip, a red identity line under the header, a neutral-first CRM | All-red bars and headers; several accent colours on one card |

Behance was **not** opened. Run a visual pass on it before the first high-fidelity screens.

### 8.2 Concept: "Panel board"

The UI borrows from the thing the company builds: an electrical panel.
- **Neutral enclosure:** white and light-grey surfaces with thin 1 px dividers instead of shadows.
- **Labelled sections:** small uppercase labels above groups, like breaker labels.
- **One indicator lamp:**
  - On the store, the logo red marks only the brand and the one main action in view (Add to cart, Place order).
  - In the CRM the main button is charcoal and red means danger only.
  - Prices are never red.
  - The full colour rules are in [docs/color-theme.md](docs/color-theme.md).
- **Spec-first:** numbers are set in tabular figures and specs sit in aligned tables, because buyers compare wattage, sweep and cable size.

This combines McMaster's spec-led browsing, IndustryBuying's unit and lead-time clarity, Moglix's filter counts, Schneider's public/trade split, and the client's own red-and-condensed-type identity. It is not a copy of any one of them.

### 8.3 Tokens

**Colour:** [docs/color-theme.md](docs/color-theme.md) is the source of truth. Its values were measured from the logo (red #BE1622, emblem grey #707070, dark #161616), contrast-checked, and come with usage rules for the store and the CRM. Copy its §5 tokens exactly into `src/styles/color-theme.css`; don't invent new colours in components. If the original logo file changes the red (info.md Q11), update that document first, then the CSS.

```css
/* src/styles/color-theme.css — the --sv-red-* and --sv-grey-* scales from docs/color-theme.md §5, unchanged */
:root {
  --sv-red-50: #FFF2F1;  /* … red 100–950 … */  --sv-red-600: #BE1622;  --sv-red-700: #A0171E;  --sv-red-800: #7E1417;
  --sv-grey-0: #FFFFFF;  /* … grey 25–950 … */  --sv-grey-500: #707070; --sv-grey-900: #1C1C1C; --sv-grey-950: #161616;
}

/* src/styles/globals.css */
@import "tailwindcss";
@import "./color-theme.css";

/* Semantic names from docs/color-theme.md §5 → Tailwind utilities (bg-action, text-muted, border-input…).
   Map to the --sv-* scale, never to a variable of the same name. */
@theme inline {
  --color-bg: var(--sv-grey-0);
  --color-bg-subtle: var(--sv-grey-25);
  --color-bg-muted: var(--sv-grey-50);
  --color-bg-selected: var(--sv-grey-100);
  --color-bg-inverse: var(--sv-grey-950);
  --color-border: var(--sv-grey-200);
  --color-border-input: var(--sv-grey-400);
  --color-text: var(--sv-grey-900);
  --color-text-secondary: var(--sv-grey-600);
  --color-text-muted: var(--sv-grey-500);
  --color-text-on-inverse: var(--sv-grey-300);
  --color-brand: var(--sv-red-600);
  --color-focus: var(--sv-grey-900);
  --color-action: var(--sv-red-600);          /* store main button */
  --color-action-hover: var(--sv-red-700);
  --color-action-pressed: var(--sv-red-800);
  --color-crm-action: var(--sv-grey-900);     /* CRM main button (charcoal) */
  --color-crm-action-hover: var(--sv-grey-800);
  --color-danger: var(--sv-red-700);
  --color-danger-bg: var(--sv-red-50);
  --color-success: #17683A;
  --color-success-bg: #EAF5EE;
  --color-warning: #8A4B00;
  --color-warning-bg: #FFF3DC;
  --color-info: #1D4F91;
  --color-info-bg: #EAF1FA;
  --color-neutral: var(--sv-grey-700);
  --color-neutral-bg: var(--sv-grey-100);
  --color-whatsapp: #0E7A3E;
}

@theme {
  /* Type */
  --font-display: "Barlow Condensed", system-ui, sans-serif;  /* store headings only */
  --font-sans: "IBM Plex Sans", system-ui, sans-serif;        /* everything else */
  --font-mono: "IBM Plex Mono", ui-monospace, monospace;      /* SKUs, order numbers, GSTIN */

  /* Radius — small, industrial */
  --radius-sm: 4px;   /* badges, inputs */
  --radius-md: 6px;   /* buttons, cards */
  --radius-lg: 10px;  /* sheets, dialogs */

  /* Motion */
  --ease-standard: cubic-bezier(0.2, 0, 0, 1);
  --duration-fast: 120ms;   /* hover, press */
  --duration-base: 200ms;   /* popovers, toggles, price change */
  --duration-slow: 320ms;   /* sheets, drawers */
}
```

**Typography scale** (rem; body 16 px):

| Use | Font | Size / line-height | Weight |
|---|---|---|---|
| Store page title (H1) | Barlow Condensed | 2.5 / 1.05 (mobile 2.0) | 700 |
| Store section title | Barlow Condensed | 1.75 / 1.1 | 600 |
| CRM page title | IBM Plex Sans | 1.5 / 1.25 | 600 |
| Card / panel title | IBM Plex Sans | 1.125 / 1.35 | 600 |
| Body | IBM Plex Sans | 1.0 / 1.55 | 400 |
| Small / helper | IBM Plex Sans | 0.875 / 1.45 | 400 |
| Section label | IBM Plex Sans | 0.75 / 1.3, uppercase, 0.06em tracking | 600 |
| Price (product page) | IBM Plex Sans, `tabular-nums` | 2.0 / 1.1 | 600 |

- Fonts are loaded with `next/font/google` (self-hosted, `display: swap`), with Latin subsets only in v1.
- Gujarati/Hindi (info.md Q9) would add Noto Sans Gujarati / Noto Sans Devanagari later.
- The CRM doesn't use Barlow Condensed at all; it stays calm with Plex Sans only.

**Spacing:** 4 px base (Tailwind default). Sections on store pages use 64–96 px vertical space on desktop and 40–56 px on mobile. CRM content padding is 24 px, and the gap between form fields is 20 px.

**Layout:** store max width 1280 px with 24 px gutters (16 px on mobile); 12-column grid on desktop, 4 on mobile. The CRM content area is fluid with forms capped at 720 px wide.

**Elevation:** no shadows on cards. Shadows only on things that float above the page (menus, popovers, dialogs, sheets): `0 8px 24px rgb(22 22 22 / 0.12)` (grey 950 at 12%).

**Imagery:**
- Real product photos on `bg-muted` (grey 50) at a consistent 1:1 crop with the product centred.
- No stock photos of people in v1.
- The home page may use real photos of the company's work (panels, switchyards) once the client supplies them.

**Icons:** lucide-react at 20 px (16 px in dense tables). Icons support text; they never replace it, except universally known ones (cart, search, close) which always have an `aria-label`.

### 8.4 Component inventory (build these first, in `components/ui`)

Button (action, crm-action, secondary, ghost, danger, whatsapp; sizes sm/md/lg; loading state) · Input · Textarea · Select · Combobox (searchable) · Checkbox · Radio cards · Switch · Field (label + helper + error wrapper) · MoneyInput · PhoneInput (+91 fixed) · OtpInput (6 boxes, paste support) · FileDrop · Badge / StatusBadge · Tabs · Dialog · ConfirmDialog · Sheet (side + bottom) · Popover · Tooltip · Table primitives · Pagination · Skeleton · EmptyState · Toast (Sonner theme) · Breadcrumbs.

Button variants follow the colour rules:
- **`action`** (store main button): red 600, one per view.
- **`crm-action`** (CRM main button): charcoal grey 900.
- **`secondary`**: white with a grey 400 border.
- **`ghost`**.
- **`danger`** (CRM only): red 700, always followed by a confirmation step.
- **`whatsapp`**: #0E7A3E.

`StatusBadge` takes its colours from the status mapping in [docs/color-theme.md §4](docs/color-theme.md) (text on tint, label always shown):

| Area | Status → tint |
|---|---|
| Orders | Awaiting payment → amber · Placed, Confirmed, Packed, Dispatched, Out for delivery → blue · Delivered → green · Cancelled, Refunded → grey |
| Retailers | Pending → amber · Approved → green · Rejected → red · Suspended → grey |
| Stock | In stock → green · Only N left → amber · Out of stock → grey on the store, red in the CRM |
| Purchases (not in the theme doc; same logic) | Draft → amber · Received → green · Cancelled → grey |

---

## 9. Motion and smooth scroll

### 9.1 Motion setup

```tsx
// components/motion/MotionProvider.tsx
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
| CRM | **only** dialogs, sheets, toasts and popovers | `fast`–`base` |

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
- **Route change:** call `lenis.scrollTo(0, { immediate: true })` when the pathname changes (not when only search params change), so new pages open at the top.
- **Scroll to first form error:** use `lenis.scrollTo(element, { offset: -96 })` to clear the sticky header, then focus the field.
- Let `ReactLenis` run its own animation-frame loop. Don't start a second `requestAnimationFrame` loop or a GSAP ticker for it.
- Check the exact `lenis/react` props against the package README at install time; the core options above are from the Lenis README.
- **No Lenis** under `/crm`, `/checkout` or `/account`. Forms and tables behave best with native scrolling.

---

## 10. Forms and validation

- Every form uses React Hook Form with a Zod schema from `src/shared/schemas`. **The same schema validates the API request on the server**, so the rules match.
- Validation runs on blur first, then on change once a field has an error. All fields are checked on submit, and the page scrolls to and focuses the first error.
- Server errors: the API returns `error.fields` (see [backend.md §4](backend.md)). The form maps them with `setError(path, { message })`. Errors that are not about one field show in a banner above the submit button.
- **Messages:** plain sentences that say how to fix the problem ("Enter a 6-digit pincode"). No "Invalid input".

Field rules (in `src/shared/schemas/common.ts`):

| Field | Rule | Input help |
|---|---|---|
| Mobile | 10 digits, starts with 6–9; stored as `+91XXXXXXXXXX` | `+91` fixed prefix, numeric keypad (`inputMode="numeric"`) |
| Email | Valid email, stored lower-case | `type="email"` |
| Password | At least 8 characters, not a common password | Show/hide toggle; strength hint |
| OTP | 6 digits | One-time-code autofill (`autoComplete="one-time-code"`) |
| GSTIN | `^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$` + check digit + valid state code | Auto upper-case; 15-character counter |
| PAN | `^[A-Z]{5}[0-9]{4}[A-Z]$`; must equal GSTIN characters 3–12 | Pre-filled from GSTIN |
| Pincode | 6 digits, first digit 1–9 | Numeric keypad |
| State | One of the Indian states/UTs in `constants.ts` | Select |
| Money | ₹0.01 – ₹21,00,000 per unit; up to 2 decimals | `MoneyInput` |
| Quantity | Whole number 1–9,999 | `QuantityStepper` |
| Upload | Type and size by purpose (backend.md §7.10) | `FileDrop` shows the allowed types |

---

## 11. Talking to the API

### 11.1 `api-client.ts`
- Base path `/api/v1`, JSON in and out, `credentials: "same-origin"`.
- Adds `Idempotency-Key` (a UUID made once per user action and reused on retries) on every endpoint marked 🔁 in [backend.md §8](backend.md): place order, payment verify, stock adjustment, receive purchase, record payment, record refund, record return.
- Throws an `ApiError { status, code, message, fields?, requestId }`.
- Shows the `requestId` in error toasts ("Something went wrong. Reference: req_8F2K…") so staff can report it.
- **On `401`:**
  - store pages go to `/login?next=<current>`;
  - CRM pages go to `/crm/login?next=<current>`.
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

- `proxy.ts` (called `middleware.ts` before Next.js 16) does a quick **cookie-presence** redirect:
  - `/account/*` and `/checkout` without a store session cookie go to `/login`;
  - `/crm/*` (except `/crm/login`) without a staff cookie goes to `/crm/login`.

  It does no database work and is not the security check.
- The real check runs in each protected **layout or page on the server** (`requireUser()`, `requireStaff(permission)`), and again in every API handler.
- The CRM layout gets `permissions: string[]` for the logged-in staff member and passes them to a `PermissionsProvider`.
  - `usePermissions().can("prices.edit")` decides what to show or disable, and `<PermissionGate permission="…">` hides blocks.
  - Disabled controls carry a tooltip: "Needs permission: Change prices".
- Store and CRM sessions use different cookies. Being logged in to one never logs you in to the other.

---

## 13. Copy and formatting

- **Money:** `new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" })` gives `₹1,23,456.00`.
  - Store pages hide `.00` on whole-rupee prices.
  - CRM tables and invoices always show 2 decimals.
- **Dates:** shown in IST. Store: "24 Dec 2026, 3:42 PM". CRM tables: "24-12-2026 15:42". Relative time ("5 min ago") is used only in the activity feed and the dashboard.
- **Units:** always next to the quantity and price ("12 coils", "per metre").
- **IDs:** order numbers, SKUs, GSTIN and PAN in `font-mono`, with a copy button where useful.
- **Words:** use the glossary in [info.md §2.1](info.md) (Customer, Retailer, Vendor, Staff). Buttons are verbs: "Add to cart", "Place order", "Mark as packed", "Approve retailer".

---

## 14. Accessibility (WCAG 2.1 AA)

- Text contrast ≥ 4.5:1 (≥ 3:1 for large text and UI borders). The values in [docs/color-theme.md](docs/color-theme.md) are contrast-checked. Follow its "never" rules: no small text on red 500, and no red 600 text on charcoal.
- **Keyboard and focus:**
  - Everything works with the keyboard.
  - A visible focus ring (2 px grey 900 outline with a 2 px offset, `--color-focus`) is never removed. It shows on white and on red buttons.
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
- server components by default;
- `next/image` with correct `sizes` and AVIF/WebP, with only the main product image marked `priority`;
- fonts through `next/font`;
- Razorpay script only on `/checkout`;
- Embla only on mobile galleries;
- `LazyMotion`;
- no client-side data fetching for first paint of catalogue pages.

---

## 16. SEO

- `generateMetadata` on every store page: title, description, canonical, Open Graph image (the main product photo).
- JSON-LD:
  - `Organization` and `LocalBusiness` on Home and Contact (address, phone, geo);
  - `Product` + `Offer` on product pages, **with the customer price only**;
  - `BreadcrumbList` on listing and product pages.
- `sitemap.ts` lists published products, categories, brands and policy pages, and is regenerated when catalogue tags change.
- `robots.ts` disallows `/crm`, `/account`, `/checkout`, `/cart`, `/retailer`, `/api` and `/search`.
- Clean slugs (`/product/agni-crf60a-led-flood-light`). When a slug changes, the backend keeps the old one and the page redirects with a 308.

---

## 17. Testing

| Level | Tool | What |
|---|---|---|
| Unit | Vitest | `format.ts` (money, dates), shared Zod schemas (GSTIN check digit, PAN↔GSTIN match), `PriceBlock` states, `VariantPicker` selection logic, cart merge helper |
| Component | Vitest + Testing Library | Forms show server field errors; `PermissionGate`; `StickySaveBar` dirty-state handling |
| E2E | Playwright (+ axe) | The 10 flows in [info.md §12](info.md), run against a seeded database, at mobile (390 px) and desktop (1440 px) sizes |
| Visual check | SEO browser (per the team's working rules) | Each finished screen is checked by hand as a real user would: store on mobile + desktop, CRM on desktop + tablet |

E2E must include one check that a **customer session's HTML and API responses never contain a retailer price**. Fetch a product page and its API JSON as a customer and assert that the retailer price is absent.

---

## 18. Frontend build order

CRM work follows the order in [crm-plan.md](crm-plan.md) instead.

Each step follows the team loop: build → lint/type-check → check in the browser → fix → review → next.

1. **Foundation:** tokens, fonts, `components/ui` primitives, `MotionProvider`, Lenis wrapper, `api-client`, formatters, shared schemas.
2. **Store browsing:** header, home, listing (filters, grid/list), product page, `PriceBlock`, search.
3. **Accounts:** sign-up (customer, retailer with uploads), OTP, login, forgot password, retailer application page.
4. **Cart and checkout:** guest cart, merge, cart drawer and page, checkout, Razorpay, success page.
5. **My account:** orders, order tracking timeline, addresses, profile, business.
6. **CRM shell:** login, layout, nav by permission, dashboard.
7. **CRM catalogue:** categories, brands, product editor, variants and prices.
8. **CRM stock:** inventory, adjustments, vendors, purchases.
9. **CRM orders:** list, detail, status steps, dispatch dialog, invoices, cancel, payments/refunds.
10. **CRM people:** customers, retailer review, staff, roles, settings, activity log.
11. **Hardening:** E2E suite, axe, performance budgets, SEO checks.
