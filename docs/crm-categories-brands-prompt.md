# Implementation prompt for CRM Categories and Brands

Act as the lead full-stack engineer for the remaining catalogue work in step 4. Use subagents to implement **Categories** and **Brands** in the staff CRM, including the screens, PHP endpoints, MySQL persistence, integration with Products and tests. Inspect the working tree, briefly state your plan, then implement and verify the result.

## Staff workflow

A member of the Store / Inventory team creates **Lighting**, adds **Street lights** beneath it, uploads a category photo and adds a brand with its logo. The clerk opens **Add product**, selects those entries and saves a draft. Later, a manager moves Street lights to **Outdoor lighting** and renames the brand. The same product appears under the new parent and is searchable by the new names. A salesperson can browse both lists and open the matching products. Staff can see why a category is in use before they try to delete it.

## Inspect the existing implementation

Follow the root and frontend agent instructions, local CRM scope and the installed Next.js guides. Read `README.md`, `docs/info.md` §§5.2 and 6, `docs/crm-plan.md` step 4, `docs/frontend.md` §§5.2 and 7, the CRM style and colour guides, `docs/backend.md` §§6, 7.10, 7.16 and 8.8, and the catalogue rules in `docs/database.md`. Check the numbered migrations and current source before deciding field limits or contracts.

Start with `ProductQueryService.php`, `ProductService.php`, `UploadService.php`, `ProductTest.php`, the Products list and editor, and the current CRM search and filters. Products already reads a two-level category tree and a flat brand list. Verify the existing GET routes and upload purposes, then add the missing management operations. Keep the work in the CRM and its supporting services. Preserve pending edits, especially shared changes from Customers and Retailers.

## Coordinate the subagents

Agree on the response fields, mutation bodies, upload references, validation errors, usage counts and cache keys before parallel edits. Give every worker this prompt and exclusive writable paths. Each worker follows the project search and credential rules, uses synthetic test data, runs focused tests and returns file paths, results and integration needs.

| Owner | Assignment |
|---|---|
| Lead | Own route and service registration, shared TypeScript API and query keys, menu, shared search and upload controls, Products integration, role matrix and Markdown. Build these while the workers implement their parts. |
| PHP worker | Own catalogue management services, validators, lookup queries and dedicated PHP tests. Implement hierarchy validation, unique addresses, redirects, attachment handling, safe mutations and product search updates. Coordinate any edits to existing product services with the lead. |
| Categories worker | Own the Categories route, tree, category form, move and delete interactions, and their component tests. |
| Brands worker | Own the Brands route, list, brand form, logo and status actions, and their component tests. |

Assign each shared file to one writer at a time. Queue work as slots open. The lead resolves interface changes, integrates the work and verifies the complete workflow.

## Shared page behaviour

Replace the two **Catalogue** menu placeholders with static routes at `/crm/categories/` and `/crm/brands/`. Use the same shell, page header, table, phone cards, pagination, form fields, dialogs, notifications and theme tokens as Products. A short create or edit form can open in a shared accessible dialog. Show one primary action, **Add category** or **Add brand**, for staff with edit access.

- Place exactly one shared search control below the title. Extend the existing list search so Ctrl+K, Cmd+K and `/` open it and Enter searches the whole list. Match names and slugs. Keep the dashboard's top-bar search.
- Put one **Filters** button to the right of search, including on phones. Use the current dropdown, active count, removable chips and independent clearing of search and filters. Apply changes immediately. Keep search, filters, sort and page in the URL. Back and refresh must restore the same list.
- Show a matching count, skeletons, first-use and no-match states, retry, missing-record and access-denied messages. Use labelled status badges and keyboard-accessible row actions. Preserve input on failed saves, show field errors inline, guard unsaved changes and prevent double submission.

## Categories

1. Display expandable parent rows with indented children. Show image or fallback, name, slug, sort order, status and linked product count. Order siblings by sort order, then name, then ID. Keep a matching child's parent visible during search. Group filters for level, parent and active status. Keep families together across pages.
2. Support **Add category**, **Add subcategory** and **Edit**. Include name, editable slug, optional top-level parent (`parentId`), optional description, optional photo (`imageUploadId`) and display order (`sortOrder`). Preselect the parent when adding a child. Show the resulting path before saving a move.
3. Enforce two levels in PHP and the form. Refuse missing parents, self-parenting, cycles, a third level and moving a parent with children beneath another category. Allow moving a leaf to another root or promoting it to the top level. Preserve product IDs and assignments.
4. Confirm **Delete category** by name. Allow deletion only when there are zero linked products in any state and zero children, including inactive children. Recheck inside the write transaction. Explain a refusal using the actual blocking counts and links to the records staff can resolve. Keep all references intact on failure.

## Brands

1. Show logo or initials, name, slug, active state and linked product count. Support name sorting and an All, Active or Inactive filter. Link the count to the matching Products filter.
2. Provide **Add brand**, **Edit**, **Deactivate** and **Reactivate**. Edit name, slug and optional logo (`logoUploadId`). Explain the effect on linked products in the deactivation dialog. Keep existing assignments and historical orders intact. Use the documented active-state switch for retiring a brand.
3. Require a unique brand name and slug under the database's comparison rules. Trim input. Put duplicate-name and duplicate-address errors beside their fields. Keep a brand's identity stable through rename, deactivation and reactivation.

## API and data integrity

Use the typed CRM client, TanStack Query, nuqs, React Hook Form and Zod. Use PHP validators and services with the existing staff router, PDO and transactions. Follow the documented routes under `/api/v1/crm`.

| Resource | Read | Write |
|---|---|---|
| Categories | `GET /categories` returns roots with `children` | `POST /categories`, `PATCH /categories/{id}`, `DELETE /categories/{id}` |
| Brands | `GET /brands` returns the ordered list | `POST /brands`, `PATCH /brands/{id}` including `isActive` |
| Images | Existing public media URLs | `POST /uploads` with multipart `file` and `purpose` |

- Enforce `catalog.view` on reads and `catalog.edit` on changes and uploads, in PHP and in the UI. Guard direct page visits. Test all default roles through HTTP.
- Preserve the full unfiltered `{ items: [...] }` responses used by `getCategories()` and `getBrands()`. Extend them compatibly for management fields, image URLs and counts. Keep query-specific results separate from the complete selector data. Use the existing schema lengths and constraints. Share validation examples between Zod and PHP.
- Suggest a slug from the name on creation and allow manual edits. Keep an existing address stable until staff explicitly change it. Check live and historical slugs within each entity type. Save old addresses in `slug_redirects` for the existing 308 resolver. Support reclaiming the same record's former slug and prevent another record from claiming it. Clean up redirects belonging to a deleted category.
- Reuse the upload service for JPEG, PNG and WebP up to 5 MB. Use `CATEGORY_IMAGE` and `BRAND_LOGO` respectively. Provide preview, replace, remove, progress, cancel and retry. Validate purpose, ownership and expiry. Attach the new file and release the replaced file in the same successful transaction. Keep the original when saving fails. Use the returned image URL for previews.
- Serialize competing hierarchy edits and guard concurrent assignments during deletion. Use field-specific conflicts and actionable reload messages. Follow the project's activity-log conventions. Use a new numbered migration only if a documented schema gap requires one.

## Integrate with Products

Use the same IDs across lists, editor and filters. Parent category counts and Products links must agree on inclusion of children and product states. Label the counted scope clearly. Include archived products in deletion checks even when the default Products filter hides them.

Rebuild affected `products.searchText` after a brand rename, category rename or move. Include products under a renamed parent and preserve model numbers, SKUs and variant labels. Reuse the existing search-text builder. Invalidate affected category, brand, product list, detail and search queries after successful writes. Preserve unsaved editor input during refresh.

Follow the existing Product API rule for inactive selections. Existing products may retain their saved assignments. New selections require active entries. Verify both dropdowns and direct API writes. Handle a branch with an inactive parent consistently in the editor and server, and document the chosen behaviour.

## Acceptance and handoff

1. Run the staff workflow on isolated synthetic data. Refresh after each save. Verify both management pages, product creation, parent filtering, partial-name search, filtered-list return and updated search results after the move and rename.
2. Test third-level nesting, reciprocal concurrent moves, a deleted parent, duplicate brand names, slug conflicts, repeated renames, reclaiming a slug, deleting an empty category and blocking deletion for a draft, archived product or child. Verify old addresses resolve through existing redirect tests.
3. Test invalid, oversized, expired and wrong-purpose uploads, failed replacements and a successful removal. Verify inactive brand retention, rejection of a new inactive assignment and reactivation. Check direct API calls with read-only and signed-out sessions.
4. Run focused Vitest and PHPUnit tests, the HTTP permission matrix and README checks for PHP, lint, type checking, tests and static export. Verify direct page loads, keyboard navigation, accessible dialogs, both themes and layouts at 390, 768 and 1440 px. Regression-check Products, Orders, Customers, Retailers and Vendors.
5. Use a free subagent for a read-only review of tree integrity, redirects, shared lookup compatibility and file ownership. Fix confirmed issues and rerun affected tests. Update relevant CRM documentation, including the build status and actual API contracts. Report the routes, changed files, agent contributions, checks run and any remaining gaps. Keep changes local.
