# Implementation prompt for CRM Products

Act as the senior full-stack engineer responsible for the Products module in this repository. Implement it end to end, from the existing staff CRM through the PHP API to MySQL. Start by inspecting the working tree and briefly state your plan. Then implement, test and verify the result.

## Staff workflow

An inventory clerk adds a street light with two variants, **70 W · 5700 K** and **100 W · 4000 K**. The clerk saves a draft, adds photos and specifications, and sees which SKUs still need prices. A manager finds the draft by the second SKU, sets customer and retailer prices for both variants and publishes it. Sales staff can look it up and read it. A later price change preserves the amounts on existing orders.

Use this workflow to judge each design decision. A staff member should always know what is saved, whether the product is visible on the website and what they can do next.

## Start in the repository

1. Follow the root and frontend agent instructions, including local scope and the installed Next.js guides. Preserve work in progress, especially the shared search and filter changes. Keep credentials out of searches, output and tests.
2. Read `README.md` and the files in `docs/`. Use `info.md` §§3.3, 5.2 and 6 for business rules, `crm-plan.md` step 4 for the build plan, `frontend.md` §§5.2 and 7 for screens, `crm-style.md` and `color-theme.md` for presentation, `backend.md` §§4, 6, 7 and 8.8 for the API and `database.md` §§4, 7 and 8 for invariants. Check field names and constraints against the numbered migrations.
3. Inspect the Dashboard, Orders list and detail, vendor creation form, CRM menu, shared search, query keys, permissions and `frontend/src/lib/crm-api.ts`. Inspect `backend/src/routes.php`, staff sessions, upload and audit services, GST helpers and the demo catalogue. Check which endpoints exist before adding code.
4. Limit this delivery to Products and its dependencies. Load the category tree and brand list from the database for the editor and filters. Leave separate management screens, stock adjustments, purchases, storefront work and bulk imports for their own modules. Edit source files and keep generated deployment files out of the changes.

## Connect the existing CRM

Use the existing Next.js static export, strict TypeScript, Tailwind tokens, TanStack Query, nuqs, React Hook Form and Zod. Follow the static page and browser-only loading patterns in Orders. Use the same shell, typography, cards, spacing, light and dark themes, plain wording and one primary action per screen.

- Replace the Products placeholder in the menu and static section generator. Build `/crm/products/`, `/crm/products/new/` and `/crm/products/view/?id=<uuid>`. The last route supports viewing and permitted edits. Handle a missing, malformed or unknown ID and a denied direct visit.
- Reuse the existing page header, filter bar, data table, pagination, status badges, form fields, dialogs and sticky save bar. Add only missing controls using the shared conventions. Keep Dashboard, Orders and Vendors working.
- Extend the typed CRM API functions and query keys. Dashboard and Orders currently use sample data. Wire Products to persistent PHP endpoints under `/api/v1/crm`. Use the real staff session and `/crm/auth/me` for identity and permissions. Implement the minimum missing staff authentication needed to exercise Products. Keep fixtures in development or tests. Wait for the session before fetching products and clear staff-specific cached data on session changes.

## Product list

Show the title, matching count and **Add product** for editors. Follow Orders for sorting, 25-row pagination, row links, phone cards and returning to the same list after editing. Show the main photo, name and model, brand, category, variant count, publication state and last update. Keep the name and state legible on phones.

- Use one shared search control below the title. Extend the existing command search so Ctrl+K, Cmd+K and `/` work. Enter searches the whole product list by name, model, brand, category, SKU or variant label, including partial codes. Permission-filter quick links. Preserve the Dashboard's top-bar search.
- Place one **Filters** button to its right at every width. Show the active count. Put category, brand and state (Draft, Published, Archived) in the existing side drawer on desktop and bottom sheet on phones. Keep `q`, `category`, `brand`, `state`, `sort` and `page` in the URL. Reset the page on changes. Clear search and filters independently.
- Include loading, retry, empty catalogue, no matches and out-of-range page states. After changes refresh affected detail, list and search results.

## Product editor

Use one column of titled sections in this order. Make read-only details easy to scan. Keep variant editing usable on a phone.

1. **Basic info**. Name, unique slug, brand, two-level category selector, model number, short and full descriptions, unit and optional PDF datasheet. Use the schema's units. Preserve old slug redirects on rename.
2. **Photos**. Upload, preview, remove and reorder. First photo is primary. Support alt text and optional assignment to a variant of this product. Provide keyboard and touch alternatives to dragging. Show upload progress, errors and retry.
3. **Specifications**. Add, remove and reorder name/value rows such as IP rating and beam angle. Keep these distinct from the options that identify a SKU.
4. **Variants**. Use an inline editor for unique SKU, label, structured options, order, active state, low-stock threshold, optional MRP and both selling prices. Show stock on hand as read-only and cost only when allowed. Deactivate discontinued SKUs. Preserve historical references.
5. **Tax**. Validate HSN as 4, 6 or 8 digits. Use configured GST rates and apply the product's tax fields and unit to every variant.
6. **Visibility**. Show the current state, **Show on website** and a checklist with links to missing fields or SKUs. Create as draft. Allow publish, unpublish, archive and restore. Confirm archive and disruptive changes. Archive also unpublishes. Restore returns to Draft.

Show Save and Discard while dirty, warn before leaving, focus the first invalid field, map PHP errors to the correct row, lock controls during submission and show success only after confirmation. Respect the separate endpoints for draft creation, variants, prices, images, specs and publication. Save new variants before linking their photos. Track returned IDs and versions, preserve unsaved sections on failure and retry without duplicating records. Publish only after the intended edits succeed.

## Enforce the rules in PHP and mirror them in the editor

- **Permissions.** Check the staff session in the router and enforce permissions in the service. Require `catalog.view` for reads and `catalog.edit` for catalogue changes and visibility. Require `prices.edit` for MRP and both selling prices, including inline creation. Make prices read-only without it. Reject price fields on general edits. Include `costPricePaise` in responses only with `cost_price.view`. Purchases supply cost and Inventory owns stock movements. Reject direct edits to cost and stock.
- **Pricing.** Accept rupees with up to two decimals. Store integer paise excluding GST and rates in basis points. Reuse the TypeScript and PHP GST helpers for half-up conversion, an **Enter incl. GST** toggle and a live Indian-currency preview. Show the actual payable amount if rounding changes it. Allow both selling prices to be blank on a draft. When priced, require two positive values with retailer ≤ customer. If MRP is present, require customer ≤ MRP. Validate on both sides.
- **Publication.** Require a photo, at least one active variant and both selling prices on every active variant. Apply the same checks to subsequent edits of a published product. Block an invalid edit with a clear way to unpublish first. Return `422 PUBLISH_CHECK_FAILED` with `missing` entries identifying affected SKUs. Keep incomplete drafts editable. An archived product must be restored before publication.
- **Persistence.** Implement the product, variant, price and lookup contracts in `docs/backend.md` §8.8 using the existing PHP router, validators, services and PDO. Use the existing tables. Enforce unique SKUs and slugs, valid relationships and server-side filtering, sorting and paging. Maintain search text after relevant changes, slug redirects and the documented audit events in the same transaction as each write.
- **Concurrent edits.** Send the loaded product or variant version on versioned writes. On `409 VERSION_CONFLICT`, preserve local input, show who changed the product and when if available, and offer Reload. Prevent conflicting publication and variant changes from leaving an invalid published record. Preserve stock, cost and order snapshots during catalogue saves.
- **Files.** Reuse `POST /api/v1/crm/uploads` for JPEG, PNG or WebP photos and the optional PDF, up to 10 MB each. Follow the existing purpose, content, ownership and expiry checks. Attach uploads in the record transaction. Preserve existing valid attachments during reorder and replacement. Keep staff-only data and prices out of public static files.

## Prove it works

1. Exercise the street-light workflow with synthetic data on the isolated test database. Reload after each handoff and search by the second SKU. Test a missing photo, zero active variants, one unpriced active SKU, duplicate SKU, invalid HSN, failed upload, stale edit, archive and restore. Confirm a priced variant with zero stock can be published.
2. For a test GST rate of 18%, enter ₹1,180.00 including GST and verify that the saved customer price is 100,000 paise. Reject a retailer price of ₹1,000.01 excluding GST. Accept ₹900.00 excluding GST. Verify the same results after reload and confirm an existing order retains its original price.
3. Exercise all default roles through the UI and direct API requests. Store / Inventory can create an unpriced draft. Owner and Manager can set prices. Sales receives a 403 on a price write. Accounts can see costs. Check the raw JSON for cost omission when access is denied. Test a direct visit without a staff session.
4. Add focused Vitest and PHPUnit coverage, shared validation cases and the role matrix for new endpoints. Test the shared search, URL history, unsaved changes, publishing checks, upload handling, price rounding and concurrent saves. Verify Dashboard and Orders still work.
5. Run the PHP tests and frontend lint, type-check, tests and static build using the commands in `README.md`. Check exported deep links, keyboard operation, accessible labels and errors, both themes and layouts at 390, 768 and 1440 px. Report actual results and identify any blocked checks.
6. Update affected CRM Markdown, preserving unrelated work. Return the routes, changed files, verification results and any remaining integration gaps. Keep the implementation local.
