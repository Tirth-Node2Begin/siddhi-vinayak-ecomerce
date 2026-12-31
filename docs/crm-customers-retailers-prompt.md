# Implementation prompt for CRM Customers and Retailers

Act as the lead full-stack engineer for step 7 of this repository's CRM build plan. Use subagents to implement **Customers** and **Retailers** under Sell, from the existing Next.js screens through the staff PHP API to MySQL. Briefly state the plan, then build, integrate, test and verify the result.

## Two staff workflows

**Customers** answers a support call. A salesperson finds a buyer by phone, checks the default delivery address, opens the buyer's last order and returns to the same filtered list. If the buyer has a retailer application, the salesperson can open its review history.

**Retailers** helps a manager decide who can buy at trade prices. A manager opens the oldest pending application from the dashboard, compares the business details with the documents and rejects an unreadable certificate with a clear reason. When the retailer resubmits, staff see the replacement and earlier decision. Approval removes the application from the waiting count. A later suspension immediately signs the retailer out.

## Establish the scope and shared contract

Read the root and frontend agent instructions, local scope, `README.md` and the relevant project docs. Start with `docs/info.md` §§3, 5.6, 6 and 12, `docs/crm-plan.md` step 7, `docs/frontend.md` §§5.2 and 7, `docs/crm-style.md`, `docs/color-theme.md`, `docs/backend.md` §§4–7 and 8.11, and `docs/database.md` §§4, 7 and 8. Follow the installed Next.js guides before writing frontend code.

Inspect the working tree and preserve ongoing changes. Trace staff login, permissions, the Products HTTP client, Orders navigation, menu placeholders, shared search, the Dashboard tile, sidebar count and bell. Check `backend/src/routes.php`, migrations, demo records, upload, audit, GSTIN and store session helpers. Verify which Dashboard and Orders calls still use sample data.

Keep the work within the staff CRM and its supporting services. The public application and resubmission forms belong to the store. Test incoming applications and replacements with synthetic fixtures. Keep the Customer directory read-only. Use the existing tables, staff sessions, validators, query keys and CRM components.

Before parallel edits, share the exact request and response types, URL parameters, ID mapping, permissions, error codes and one synthetic linked customer and retailer profile with the workers. Use `users.id` for Customers and `retailer_profiles.id` for Retailers. Return explicit cross-links so an agent never has to guess which ID it received.

## Delegate the work

Launch three subagents with the available tools. Give each this prompt, the agreed contract and exclusive writable paths. Queue assignments if slots are limited. Each worker must preserve pending edits, follow repository source-search and credential rules, use synthetic data, run focused tests and report changed paths, test results and integration needs. Send shared-file requests to the lead.

| Owner | Work and files |
|---|---|
| Lead | Own shared PHP route registration, frontend API types and functions, query keys, menu, shared search, Dashboard and Orders integration, role-matrix tests and documentation. Implement these while the workers build their parts. |
| PHP worker | Own dedicated CRM customer and retailer queries, services, validators, transactional decisions, document access checks and their PHP tests. Send route signatures and service registration needs to the lead early. |
| Customers worker | Own the two Customers routes, customer components and their tests. Implement the directory, profile, address book, order history and links to retailer review. |
| Retailers worker | Own the two Retailers routes, review components, private document viewer, action dialogs and their tests. Implement the queue, checks, review timeline and permitted actions. |

Assign shared files to one writer at a time. Coordinate any change to a shared interface before callers depend on it. The lead reviews and integrates each handoff, fixes gaps and owns the final verification.

## Navigation and list behaviour

Replace both menu placeholders and remove them from the generated placeholder sections. Use the existing static export and browser-loaded route patterns. Build four addresses.

| Address | Purpose |
|---|---|
| `/crm/customers/` | Buyer directory |
| `/crm/customers/view/?id=<userId>` | Read-only profile, addresses and orders |
| `/crm/retailers/` | Application queue and account status |
| `/crm/retailers/view/?id=<profileId>` | Review, documents and decisions |

Follow Orders and Products for page header, count, data table, linked rows, mobile cards, skeletons and 25-row server pagination. Use **one** shared search control below the title. Ctrl+K, Cmd+K and `/` open it. Enter searches the entire current list. Place one **Filters** button to its right. Use the existing dropdown at every width with immediate changes, a count, removable chips and independent clearing of search and filters.

Keep query, filters, supported sorting and page in the URL with nuqs. Reset pagination on changes. Restore list state on Back. Provide distinct empty, no-match, retry, invalid ID, missing record and access-denied states. Preserve Dashboard's top-bar search. Use the existing theme tokens, status labels, IST dates and Indian rupee formatting.

## Customers

- In Filters, let staff search or browse the City dropdown, choose Joined from and Joined to, and drag both ends of the Orders range. Include customers with zero orders when the range starts at zero.

- Show both buyer types. Support `q` by name, business name, mobile or email, a `type` filter for Customer or Retailer, a `city` filter matching the default address or, if absent, the business city, and a documented sort allowlist. Show name, type, contact, city, joined date and order count. Show only Customer or Retailer in the Type column. Flag disabled accounts beside the name and show retailer approval on the profile.
- Open a profile with contact details, verification indicators, account status and registration date. List saved addresses with the default clearly labelled. Show an empty state for a buyer without addresses or orders. Link retailer accounts to their application.
- Show order history with order number, date, order and payment statuses and total. Match by the stored user ID, even when two people share a name. Respect `orders.view` for individual orders and links. Reuse the Orders detail route with matching persisted IDs. Check that a real order opens from the profile. Implement the minimum missing read integration if the existing detail screen still relies on sample data.

## Retailers

- In Filters, let staff search or browse the City dropdown and choose Submitted from and Submitted to. Both lists include both endpoints of each date range in Indian time.

- Default to Pending first, oldest submissions first within Pending. Search by business, contact or mobile. Filter by business city and status. The available statuses are `PENDING`, `APPROVED`, `REJECTED` and `SUSPENDED`. Show business name, contact, location, masked PAN, submission time and text status. Link each row to its review.
- Put the decision buttons alongside search at the same height. From 768 px, place Business info and verification results on the left and stack Contact above History on the right. Align the tops and bottoms of both columns. Stack the cards on phones. Place Documents across the full width below the cards. Show submission count and a chronological history with actor, time, status change and reason. Link back to the customer profile.
- Compute GSTIN format and check digit, PAN match against characters 3–12 and state comparison on the server using the project helpers. Flag an address-state mismatch as a warning that still permits approval. Staff check the documents manually.
- Build an accessible tabbed viewer for the GST certificate, PAN card, shop photo and optional Udyam or licence. Support inline PDF, image zoom, loading, retry and missing-document states. Keep the action bar reachable without covering the document or keyboard focus.
- Show permitted actions for the current state. Confirm decisions, explain the effect of suspension, and require a trimmed reason of 1–500 characters for rejection or suspension. For rejection, use the configured common reasons and allow free text. Preview the wording the retailer will see. Prevent duplicate submissions. Show the confirmed status and refresh related data after success.

## PHP contract and review rules

Use the existing same-origin client and staff router under `/api/v1`. Extend `frontend/src/lib/crm-api.ts` and the central query keys. Serve the lists and details with the four GET endpoints in `docs/backend.md` §8.11. Use `customers.view` for reads and private documents. Check `retailers.approve` for every decision. Enforce access in PHP and guard direct page visits. Respect `orders.view` independently.

Implement the four POST actions under `/crm/retailers/{id}/` with the documented `from` field.

| Action | Expected state | Result and effects |
|---|---|---|
| `approve` | Pending | Require an active GST certificate, PAN card and shop photo. Set Approved, reviewer and time. Revoke application sessions so the retailer must log in again for full access. Queue the approval notification. |
| `reject` | Pending | Save Rejected with the reason visible to the applicant. Queue the rejection notification with that reason. Only the retailer can resubmit and return to Pending. |
| `suspend` | Approved | Record the reason and set Suspended. Revoke all of that buyer's sessions immediately in the transaction. Verify the next session check denies trade access. |
| `reactivate` | Suspended | Return to Approved and queue the reactivation notification. Revoked sessions stay revoked. |

Lock the profile, check the expected state and current documents, then save each decision, review event, audit entry, applicable notifications and session revocations atomically. On a stale decision return `409 INVALID_STATUS_TRANSITION`, reload the record and show what changed. Keep action reasons and validation errors readable. Use the existing notification outbox and synthetic recipients for tests.

## Private data and live counts

- Mask PAN on the server in list and search responses using the pattern `ABCDE****F`. GSTIN contains PAN, so omit or mask it in those responses too. Return full identifiers and active document references only in authorized review detail. Keep personal data out of static builds, public media, persistent browser caches and logs.
- Load private previews through the existing `GET /api/v1/crm/files/{uploadId}` path. Check staff access, document purpose, attachment and active ownership on each request, including downloads. Refuse expired, superseded or deleted records. Preserve private no-store headers. Clear previews and sensitive query data when the reviewer changes, loses permission or signs out.
- Use the same live pending records for the Retailers queue, sidebar badge, Dashboard **Retailers waiting** count and oldest date, and review links in the bell and **Needs attention**. The tile opens `/crm/retailers/?status=PENDING`. Each review link opens its actual profile. Refresh the affected lists, details and counts after every decision. Preserve the other dashboard features.

## Verify and report

1. Exercise all four routes in the exported site. Test a customer with two saved addresses, a same-name buyer, no orders, and a retailer whose profile and user IDs differ. Verify correct links, page history, pending counts and refresh after another staff member acts.
2. Test a rejection, corrected resubmission fixture, approval, suspension and reactivation. Verify required documents, reason validation, state warnings, session revocation and exactly one event, audit entry and expected set of queued notifications per successful action. Race two reviewers over HTTP and verify only one decision commits.
3. Test direct URLs, JSON, document links and writes for every default role and a signed-out visitor. Owner and Manager can decide. Sales / Orders and Accounts can read. Store / Inventory is denied. Check masking, document replacement, cache clearing and read-only access with direct HTTP tests.
4. Run focused Vitest, PHPUnit and database tests, then the checks from `README.md`. Verify keyboard navigation, inline PDF and image viewing, focus, light and dark themes, and layouts at 390, 768 and 1440 px. Regression-check Dashboard, Orders, Products and Vendors.
5. Have a free subagent independently review permissions, privacy, transitions and concurrency. Resolve confirmed findings and rerun affected checks. Update relevant CRM Markdown. Report changed routes and files, each agent's contribution, checks actually run and any blocked verification. Keep changes local.
