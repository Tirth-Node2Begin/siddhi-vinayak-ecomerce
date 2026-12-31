# Implementation prompt for the CRM Stock module

Act as the lead full-stack engineer for step 5 of the CRM build plan. Use three subagents to build **Inventory**, **Purchases** and **Vendors** under Stock. Deliver working staff pages, PHP endpoints, MySQL persistence and tests. Inspect the working tree, explain the plan briefly, then implement, integrate and verify the complete workflow.

## The workflow to deliver

A warehouse clerk opens **Low stock** on the Dashboard, finds a cable coil by SKU and checks its history. The clerk starts a purchase, adds a vendor inline, enters the bill and saves a draft. Stock stays at two coils. When five coils arrive, the clerk confirms receipt. Inventory now shows seven, and the history links to the purchase. A damaged coil brings the balance to six with a signed adjustment. An accountant can trace the change back to the vendor's invoice.

## Start with the repository

Follow the root, local and frontend agent instructions, including the installed Next.js guides. Protect pending changes. Search tracked sources only, exclude private and generated data, keep credentials out of output and use synthetic fixtures. Apply these rules to every worker.

Read `README.md`, `docs/crm-plan.md` step 5 and its open questions, `docs/info.md` §§5.3–5.4, 6 and 12, `docs/frontend.md` §§5.2 and 7, the CRM style and colour guides, `docs/backend.md` §§4, 6, 7.9–7.10 and 8.9, and `docs/database.md` §§4, 7 and 8. Check the migrations, demo transactions, role definitions and existing tests.

Inspect the menu, static placeholder generator, Dashboard low-stock tile, Products editor, Orders detail, vendor list and new-vendor form. Vendors currently saves to an in-memory sample. Replace those calls with persistent API requests and reuse the existing form and validation. Check for work added since this prompt was written. Limit the delivery to Stock and the CRM integrations required by these workflows.

## Assign the work

Before parallel edits, agree on the typed requests, responses, query keys, field errors, variant picker, vendor creation callback and stock service interface. Give each worker this prompt and exclusive file ownership. Ask workers to send integration needs early and return changed files and test evidence.

| Owner | Responsibility |
|---|---|
| Lead | Own shared PHP route and service registration, typed CRM client and query keys, menu, command search, upload types, Dashboard integration, permission matrix and Markdown. Implement these while the workers build their modules. |
| Inventory worker | Own Inventory pages, adjustment dialog, history, inventory PHP queries and validators, `StockService.php` and focused tests. Supply the receipt operation used by Purchases. |
| Purchases worker | Own purchase pages, line editor, invoice attachment UI, PHP purchase service and validators, transaction orchestration and focused tests. Use the agreed stock service and vendor picker. |
| Vendors worker | Own vendor pages, reusable inline vendor form and selector, PHP vendor queries, writes, validators and tests. Report the selector interface early so the purchase form can integrate it. |

Give each shared file a single writer. Queue workers as slots open. The lead resolves contract changes, integrates all three parts and runs the final checks. Serialize suites that rebuild the test database.

## Navigation and shared behaviour

Activate Inventory and Purchases in the existing Stock menu. Reuse the static export, typed API client, TanStack Query, nuqs, form components, React Hook Form, Zod and shared validation examples. Follow the current Products and Orders patterns for links and browser-only data loading.

| Page | CRM routes |
|---|---|
| Inventory and variant history | `/crm/inventory/`, `/crm/inventory/view/?id=<variantId>` |
| Purchases, add and view or edit draft | `/crm/purchases/`, `/crm/purchases/new/`, `/crm/purchases/view/?id=<purchaseId>` |
| Vendors, add and view or edit | `/crm/vendors/`, `/crm/vendors/new/`, `/crm/vendors/view/?id=<vendorId>` |

Each index has a title and matching count. Put one shared search control below the title and one **Filters** button to its right, including on phones. Support Ctrl+K, Cmd+K and `/`. Extend command search for Inventory and Purchases. Use the existing dropdown with active count, removable chips and independent clearing. Keep filters, search, supported sort and page in the URL. Reset pagination on changes, preserve Back navigation and paginate 25 rows at a time. Use inline selectors inside the purchase form for vendor and SKU lookup.

Reuse shared tables, mobile cards, text status badges, skeletons, empty and no-match states, retry, access-denied and missing-record screens. Use IST dates, Indian currency formatting, accessible dialogs and the existing themes. Keep unsaved edits on failure, guard navigation, show field-specific errors and provide a clear reload option for stale data.

## Inventory

- Show one row per variant with product, variant label, SKU, brand, category, on-hand quantity with unit, low-stock level and status. Search by SKU, product, model or variant. Group category, brand and stock filters together. A parent category includes its children.
- Use the same live query rules for the Dashboard and Inventory. Count low stock when `0 < stockOnHand <= lowStockLevel` and out of stock when `stockOnHand = 0`. Keep counts disjoint. The Dashboard tile adds both and links to `/crm/inventory/?stock=low`, so that filtered view must include both groups. `stock=out` shows zero only. Respect the active-variant rules and preserve history for discontinued SKUs.
- **History** opens the variant with its current balance and paginated movements, newest first. Show time, type, signed change, resulting balance, reason, note, staff and permitted source links. Filter by dates and movement type. Support purchase receipt, order placed, order cancelled, return and adjustment entries.
- **Adjust** opens a dialog showing the SKU, unit, current quantity, signed change and expected balance. Require a nonzero integer and one of Damaged, Count correction, Sample or Other. Require a note for Other. Confirm the effect before saving. Reject a negative balance on the server. Keep threshold editing in Products.

## Vendors

- Connect the existing list and add form to the database. Add server paging, search by business, contact, phone or GSTIN, active filtering and working detail links. Show company, contact, address, GSTIN, notes, active state and recent purchases linked to their details.
- Reuse the vendor schema and field limits in the UI and PHP. Require the name, normalize optional blanks to null and validate supplied phone, email, GSTIN, state and pincode. Enforce unique GSTIN when supplied. Show duplicate errors at the field.
- Support edit, confirmed deactivation and reactivation. Retain historical purchase links. Offer active vendors for new purchases. Reuse the same form for **Add new vendor** inside Purchases, select the saved vendor and preserve every invoice field and item already entered.

## Purchases

- List purchase number, vendor, invoice number and date, status, total and received date. Search by purchase number, vendor or invoice. Filter by Draft, Received or Cancelled, vendor and date range. Open the saved record with its items, totals, notes, invoice and staff timestamps.
- Build the form around vendor, invoice number and date, line items, totals, attachment and notes. Find variants by SKU or name. Show the selected SKU, label and unit, positive whole quantity, unit cost excluding GST, GST from the product and line total. Resolve duplicate variant lines before submission so each SKU has one unambiguous received cost. Keep multi-line entry usable by keyboard and phone.
- Accept rupees, calculate in integer paise and use GST basis points. Recalculate taxable amounts, rounded line tax and totals in PHP on save using the existing GST helpers. Persist the purchase line snapshots. Reserve a unique purchase number through the existing `PURCHASE` document sequence. Reject a duplicate invoice number for the same vendor among non-cancelled purchases with `409 CONFLICT`.
- Attach an optional private PDF, JPEG or PNG up to 10 MB through the existing `PURCHASE_INVOICE` upload flow. Check purpose, uploader and expiry. Attach or replace the file transactionally. Offer progress, retry, authorized preview and download through the staff file endpoint.
- **Save draft** persists edits. **Receive stock** saves pending edits first, then asks for confirmation with the exact quantities and consequences. Show the saved number if a draft succeeds and receipt fails so staff can resume safely. **Cancel draft** requires confirmation. Drafts and cancellations leave stock and latest costs untouched. Received and Cancelled records are read-only. Correct received quantities through a documented adjustment.

## Server rules and integration

Implement the 13 endpoints in `docs/backend.md` §8.9 under `/api/v1/crm` using the project's PHP router, validators, services and prepared statements. Reuse existing lookup, transaction, idempotency, audit and upload helpers. Support a direct variant-history URL with the variant summary in the movements response. Document any small contract extensions needed for the picker or live counts.

- **Permissions.** Require `catalog.view` for inventory and history, `stock.adjust` for adjustments, `purchases.view` for purchases, vendors and attached invoices, and `purchases.manage` for their mutations and invoice upload. Check permissions in PHP on every request and guard the UI, deep links and source links. Follow the documented pricing rule pending client confirmation. Staff with `purchases.view` see purchase amounts. Only `cost_price.view` permits the current variant cost in catalogue and inventory responses. Omit that field from unauthorized JSON, including picker results.
- **Request bodies.** Send `{ variantId, quantityChange, reason, note? }` for adjustments. Create drafts with `{ vendorId, vendorInvoiceNumber, vendorInvoiceDate, items: [{ variantId, quantity, costPricePaise }], invoiceUploadId?, notes? }`. Send edits with the saved `version`. Receive and cancel each take `{ version }`. Handle `409 VERSION_CONFLICT` and `409 INVALID_STATUS_TRANSITION` by offering to reload the saved purchase.
- **Stock ledger.** Route every live stock write through `StockService.php`. Write the signed movement, `stockAfter`, relevant source ID, staff ID and audit entry in the same transaction as the balance change. Keep history append-only. Stock changes preserve the variant edit version. Enforce nonnegative balances under concurrent requests.
- **Exactly-once receipt.** For adjustment and receipt, create a UUID `Idempotency-Key` per action and reuse it on retry. Follow the router's existing replay and error conventions. Check the purchase version on edit, receive and cancel. Lock the draft, validate its state, process variants in sorted ID order, add stock, update each latest cost, insert one `PURCHASE_RECEIVED` movement per variant and record receipt details and audit. Commit together. A failure on any line rolls back every line. A second staff member must see the saved result or a conflict.
- **Refresh.** Invalidate affected inventory, movement, purchase, vendor, product and Dashboard query keys. Replace the sample low-stock count with live figures. Keep unrelated Dashboard data working. Preserve product prices and existing order snapshots.

## Prove the result

1. Start with two coils and a low-stock level of three. Draft five coils at ₹100.00 each with a synthetic GST rate of 18%. Verify ₹500.00 taxable, ₹90.00 GST and ₹590.00 total. Reload the draft and confirm stock is still two. Receive it once, verify seven coils and a latest cost of 10,000 paise. Record one damaged coil. Verify six on hand, matching history and the updated Dashboard tile.
2. Send parallel HTTP requests to the local server using separate staff sessions and different keys to receive the same draft. Verify one receipt, one movement per variant and one receipt audit event. Also test same-key replay, changed-body key reuse, receive versus cancel, a stale draft, two deductions competing for one remaining unit and rollback after a failed second line. Reconcile each tested variant's ledger with its stored balance.
3. Cover vendor persistence, inline creation, duplicate GSTIN, cancelled invoice-number reuse, inactive vendors, invalid quantities, missing Other notes, private file access and cost omission. Test every endpoint against each default role and signed-out requests. Check that Store / Inventory can receive stock, Accounts can review purchases, and Sales / Orders can view inventory.
4. Run the README checks for PHP, frontend lint, type checking, Vitest and static build. Verify exported deep links, search, URL history, keyboard access, both themes and layouts at 390, 768 and 1440 px. Regression-check Dashboard, Products, Orders and existing CRM lists.
5. Use an available subagent for a read-only review of transaction boundaries, permissions, duplicate receipts and private invoices. Resolve confirmed findings and rerun affected checks. Update the relevant Markdown and report routes, worker contributions, checks actually run, assumptions and remaining gaps. Keep work local.
