# Website and CRM integration plan

The website (`storefront/`) shows and collects. The CRM (`frontend/`, `/crm`) manages. Both use one MySQL database, through two separate PHP APIs. The website has no admin side: staff add, edit and delete everything in the CRM.

This plan puts the requirements of [storefront-integration-prompt.md](storefront-integration-prompt.md) and the product findings of [instagram-catalogue.md](instagram-catalogue.md) in order. [backend.md](backend.md) and [database.md](database.md) keep the detailed rules.

## 1. How it fits together

```mermaid
flowchart LR
  buyer([Buyer]) --> web["Website<br/>storefront/ · 3100"]
  staff([Staff]) --> crm["CRM<br/>frontend/ · 3200"]
  web --> webapi["Website API · 8084<br/>/store/*"]
  crm --> crmapi["Staff API · 8083<br/>/crm/*"]
  webapi --> rules["Shared PHP rules<br/>backend/src/"]
  crmapi --> rules
  webapi -->|sv_store: reads the public catalogue, adds enquiries| db[(MySQL)]
  crmapi -->|sv_app: reads and changes| db
  crmapi --> media["Photos and files<br/>backend/public/media"]
  media --> webapi
```

| | Website API | Staff API |
|---|---|---|
| Local address | `http://localhost:8084/api/v1` | `http://localhost:8083/api/v1` |
| Routes | `backend/src/website-routes.php` | `backend/src/routes.php` |
| Web root | `backend/public-website/` | `backend/public/` |
| Settings | `backend/config.website.php` | `backend/config.php` |
| Database user | `sv_store`: no access to cost prices, staff, roles, buyers, purchases or the activity log. Of orders it sees only what was sold and when | `sv_app` |
| Login | None yet. Buyer sessions (`sv_session`) come in phase 3 | Staff sessions (`sv_staff`) |

A saved change is visible on the website on the next page load. Nothing is copied between the two sides, so there is nothing to synchronise.

## 2. What staff change, and where it shows

| Website shows or collects | Changed in the CRM under | Permission | Tables | State |
|---|---|---|---|---|
| Products, options, photos, specifications | Products | `catalog.edit` | `products`, `product_variants`, `product_images`, `product_specs` | Phase 2 |
| Products found on Instagram | `leads.csv` and `import-instagram.php` make a draft ([how](instagram-catalogue.md#how-a-lead-becomes-a-product)). Staff finish and publish it under Products | `catalog.edit` | `products`, `product_specs`, `product_sources` | Built. Every row still waits for staff |
| The product in the hero of the home page | Settings, Website: the newest, or the most sold of a day, week, month or all time ([rules](backend.md)) | `settings.manage` | `settings`, `orders`, `order_items` | Built. Until phase 3 only orders in the CRM count, not the website's own |
| The order of the products on the home page | No switch in the CRM yet, so only the demo data has featured products. Without any, the newest come first. Sold out is always last | – | `products.isFeatured` | The website is ready. The CRM needs a **Featured** switch on the product editor |
| Prices, MRP | Products | `prices.edit` | `product_variants` | Phase 2 |
| Buy online or request a quote | Products, Visibility | `catalog.edit` | `products.sellingMode`, `products.leadTime` | Phase 2 |
| Stock | Inventory, Purchases | `stock.adjust`, `purchases.manage` | `product_variants`, `stock_movements` | Phase 2 |
| Categories | Categories | `catalog.edit` | `categories` | Phase 2 |
| Brands | No CRM screen: removed at the client's request on 01-01-2027. A product keeps the brand it has, and staff can't change it | – | `brands` | Read only: the name on products and the filter on Products |
| Phone, email, address | Settings, Company | `settings.manage` | `settings` | Phase 2 |
| Contact messages and quote requests | Enquiries | `enquiries.view`, `enquiries.manage` | `enquiries`, `enquiry_events` | Phase 2 |
| Services | No CRM screen yet: text in `storefront/src/data/store.ts` | – | – | Phase 2b |
| Buyer accounts, addresses | Customers | `customers.view` | `users`, `addresses`, `user_sessions` | Phase 3 |
| Retailer registration | Retailers | `retailers.approve` | `retailer_profiles`, `retailer_documents` | Phase 3. The CRM side works |
| Cart, orders, payments, invoices | Orders | `orders.*`, `payments.record` | `orders` and its related tables | Phase 3. The CRM opens one order; its list and steps still use sample data |

## 3. Rules

- **Price or quote is a choice.** `sellingMode` is `BUY_ONLINE` or `REQUEST_QUOTE`. A missing price never turns a product into a quote.
- **Buy online** needs a photo, an active variant and both selling prices before it can be published.
- **Request a quote** needs a photo, an active variant and a description of what is made. It needs no price, and the website API never sends one, even if the CRM has it.
- **An enquiry never moves stock.** It keeps the product name, variant and SKU as they were when the buyer asked.
- **The buyer picks a real variant.** The website offers only combinations that exist, and the cart holds the ID of the variant.
- **The website API decides what is public.** It names every field it sends. Cost price, retailer price and staff data are never among them, and on a PC its database user can't read them. On cPanel that needs Bluehost's help ([database.md §7.1](database.md)); without it, only the code protects them.

```mermaid
sequenceDiagram
  actor Buyer
  participant Web as Website
  participant API as Website API
  participant DB as MySQL
  participant CRM as CRM
  actor Staff
  Buyer->>Web: Sends the quote form
  Web->>API: POST /store/enquiries with an Idempotency-Key
  API->>DB: Checks the product, saves the enquiry and its number
  API-->>Web: ENQ-000001
  Web-->>Buyer: Shows the number
  Staff->>CRM: Opens Enquiries
  CRM->>DB: Reads through the staff API
  Staff->>CRM: Assigns it, adds a note, changes the status
  CRM->>DB: Saves the change and the activity log entry
```

```mermaid
stateDiagram-v2
  [*] --> New
  New --> InProgress: Someone takes it
  InProgress --> Quoted: Price sent
  Quoted --> Won
  Quoted --> Closed
  InProgress --> Closed
  New --> Closed
  Closed --> InProgress: Reopened
```

The CRM lets staff choose any status, because calls don't always follow the usual order. Every change is recorded.

## 4. Phases

State on 1 January 2027: phases 1 and 2 are built and checked on a PC. The rest is open.

| Phase | Result | Done when |
|---|---|---|
| 1. Two APIs | Separate routes, settings, web root and database user. One migration history | Each API answers only its own routes. `sv_store` can't read a cost price |
| 2. Catalogue and enquiries | The website shows the CRM's products. Messages and quote requests appear in the CRM | A product changed in the CRM changes on the website. A website enquiry opens in the CRM |
| 2b. Services | Services have a CRM screen and come from the database | No website content that staff should change is left in code |
| 3. Accounts and orders | Registration, login, addresses, cart, checkout, payments and tracking use MySQL. SQLite is removed from `storefront/` | A website order appears in the CRM, moves stock once, and its status shows in the buyer's account |
| 4. Going live | Hosting for the website, server settings, backups and the acceptance tests | The five test cases of the prompt pass on staging |

Until phase 3 is finished, the website's accounts, addresses and orders stay in its old SQLite file and **staff can't see those orders in the CRM**. Don't take real orders through the website before then.

## 5. Decisions needed before phase 3

1. **Payment.** Razorpay, cash on delivery, or "we confirm first, then you pay"? Today the website takes no payment. The CRM settings have online payment on and cash on delivery off, but there are no Razorpay keys.
2. **Checking mobile numbers.** Which SMS provider sends the code? The database expects a verified mobile number. The website registers people without one.
3. **Delivery.** What does delivery cost, and to which pincodes? The settings now say free, everywhere.
4. **Where the website runs.** `storefront/` makes its pages on a Node.js server at each visit. Bluehost shared hosting has no Node.js. Either the website gets a host that has it, or its pages are changed to load the catalogue in the browser.
5. **Real catalogue.** The products in the database are demo data. Prices, stock and most specifications have to come from the client.

## 6. Going live and going back

- Run `migrate.php`, then `seed.php`, then create `sv_store` with the rights in [database.md](database.md). Migrations `005` and `006` only add columns and tables, so the previous version of the code keeps working on the new database.
- To go back, put the previous code back. Leave the new tables in place, so no enquiry is lost.
- Roles that already exist, other than Owner, don't get the enquiry permissions by themselves. The Owner ticks them under Roles.
