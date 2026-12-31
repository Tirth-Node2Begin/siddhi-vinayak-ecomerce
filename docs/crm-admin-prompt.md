# Implementation prompt for the CRM Admin section

Act as lead engineer for **step 3 of the CRM build plan**. Use three subagents to implement Staff, Roles, Settings and Activity log from the existing CRM shell through the PHP API to MySQL. Complete the linked **Change password** page and mandatory first-login flow from step 2. Inspect the repository, briefly describe your plan, then implement, integrate and verify every page.

## What staff must be able to do

An Owner creates a Dispatch clerk role, adds a staff member and hands over a temporary password once. The new employee signs in, changes that password and sees exactly the permitted pages. The Owner removes a permission while the clerk has a page open. The next request respects the change. When the Owner deactivates the clerk, all their devices lose access. A Manager opens Activity log and can see who made each decision, when it happened and what changed.

## Start with the current project

Read the root and frontend agent instructions, current local scope, installed Next.js guides and `README.md`. Read `docs/info.md` §§5.7–5.9, 6, 8 and 12, `docs/crm-plan.md` steps 2–3, `docs/frontend.md` §§5.2, 7, 10–12, the CRM style and colour guides, `docs/backend.md` §§5, 6, 7.10, 7.13–7.14, 8.7 and 8.12, and `docs/database.md` §§4, 6–8 and 10. Compare them with the migrations, seed defaults and live code.

Inspect the CRM menu, generated placeholder pages, shell, account dropdown, login, permission hooks, typed client and query keys. Trace `StaffAuthService`, `StaffSessions`, `Passwords`, the router, permission definitions, `AuditService`, uploads and notification outbox. Reuse working staff login, lockout, logout, session checks and access-denied handling. Preserve existing work and keep changes local to the CRM and its supporting services, tests and documentation.

## Assign the subagents

Settle the typed payloads, field errors, service interfaces, permission checks, session effects and cache keys before parallel edits. Give each worker this prompt and exclusive writable paths. All workers follow the repository's tracked-source and credential rules, use synthetic fixtures and keep credentials out of output, logs, screenshots and test reports. Require focused tests and a handoff with file paths, results and unresolved dependencies.

| Owner | Assignment |
|---|---|
| Lead | Own Activity log end to end, shared route registration, service wiring, CRM client, query keys, menu, shell, command search, common permission tests, documentation and final integration. |
| Staff and account worker | Own staff list, detail, creation and edit forms, account password flow, staff PHP handlers, validators, session revocation and tests. Agree with the lead on the forced-change redirect and the Roles worker on authorization checks. |
| Roles worker | Own roles list and editor, permission catalogue, shared server-side delegation and Owner safeguards, role services and tests. Send the Staff worker the policy interface early. |
| Settings worker | Own settings sections, field schemas, settings PHP service, logo attachments, settings consumers and tests. Coordinate changes to shared uploads and client types through the lead. |

Keep one writer per shared file. Queue assignments if slots are limited. The lead integrates each handoff and runs suites that reset the database one at a time.

## Routes and shared interaction

Replace every Admin menu placeholder and the account placeholder. Once the last placeholder is gone, retire the dynamic placeholder route and its generator if empty. Confirm that all of these routes export and work on a direct reload.

| Page | Addresses | Required access |
|---|---|---|
| Staff | `/crm/staff/`, `/crm/staff/view/?id=<staffId>` | `staff.manage` |
| Roles | `/crm/roles/`, `/crm/roles/view/?id=<roleId>` | `staff.manage` |
| Settings | `/crm/settings/` | `settings.manage` |
| Activity log | `/crm/activity/` | `activity.view` |
| Change password | `/crm/account/` from the account menu | Any signed-in staff member, including a forced change |

Use the repository's static Next.js export, strict TypeScript, TanStack Query, nuqs, React Hook Form, Zod, PHP validators and PDO. Reuse the current Products, Customers and Retailers patterns. Use accessible dialogs for short create forms and the documented detail pages for edits. Keep one primary action per screen.

On lists, place one wide shared search control below the title and one **Filters** button to its right, including on phones. Ctrl+K, Cmd+K and `/` open shared search. Enter searches the current list, preserves filters and resets the page. Use the current filter dropdown with a count and removable chips. Keep list state in the URL, support Back and independently clear search and filters. Preserve the Dashboard's top-bar search. Use local filtering for the complete roles list and document any necessary API extension for Activity search.

Use existing cards, tables, mobile rows, badges, confirmation dialogs, sticky save bar, theme tokens and IST formatting. Handle loading, retry, empty, no matches, missing IDs, access denied and expired sessions. Preserve dirty forms on failed saves, announce errors, restore focus after dialogs and confirm destructive actions with their specific effects.

## Staff

- List name, login email, role, status and last sign-in. Search by name, email or mobile, filter by status and role, and paginate on the server. Distinguish an active account temporarily locked after failed attempts from a deactivated account. Show when a temporary password must be changed.
- **Add staff** collects name, unique normalized email, optional mobile and an assignable role. On success show the generated temporary password in a one-time dialog. Explain that closing it clears the value. Keep it out of URLs, persistent storage, query and mutation caches, audit snapshots and logs.
- Detail shows contact information, current role, account state and last sign-in. Edit name, mobile and permitted role. Follow the API's immutable login email rule. Show recent activity and a filtered log link only with `activity.view`.
- Provide confirmed **Deactivate**, **Reactivate** and **Reset password** actions when permitted. Deactivation, role reassignment and administrative reset revoke all target sessions immediately. Reactivation requires a fresh login. A reset produces a new one-time temporary password and forces a change. Keep historical staff references intact.

## Roles and permissions

- List roles with descriptions, assigned staff counts and the locked Owner label. Open a role to see its permissions and affected staff count. Use the existing fixed permission keys and module descriptions from PHP and the shared frontend definitions.
- Provide **Add role**, edit and confirmed delete for eligible roles. Group checkboxes by module with plain explanations. Show what will be granted or removed and how many people are affected before saving. Use the loaded `version` on PATCH. Offer reload on `409 VERSION_CONFLICT` and preserve the user's proposed choices until they decide.
- Treat the system Owner role as immutable. Only an Owner may assign Owner or administer another Owner. Protect the last active Owner even when requests overlap. Prevent self-deactivation and self-reassignment. Allow deletion only for a non-system role with zero assigned staff, including deactivated accounts.
- Enforce the rules in the PHP router and service. A delegated administrator can grant only permissions they hold and assign only roles within that set. Apply the same ceiling to password resets and guard edits to a role the caller holds against indirect escalation. Use transactions and consistent locking for checks and writes.
- Role permission edits take effect on the next API request. Changing a person's assigned role forces re-login. Refresh menus, quick links, allowed actions, role counts and cached data after changes. Account for custom roles that lack dashboard access.

## Settings

Build one Settings page with labelled sections and a mobile section selector. Use the eight settings keys in `docs/database.md` §6 and the seeded field names, enums, units and defaults. Show a form per key with a focused Save and Discard action, unsaved-change protection, field errors and a last-saved indicator where available.

| Section | Controls |
|---|---|
| Company | Legal name, GSTIN, PAN, state, address, phone, WhatsApp, email, bank details and logo. Use the existing GSTIN, PAN and state checks. Allow the initial blank GSTIN and explain its effect on dispatch. |
| Invoice | Number prefix, footer note and terms. Preview a sample number using the documented financial-year format. Preserve allocated numbers, sequences and historical invoice snapshots. |
| Pricing | Customer and retailer GST display modes and allowed GST rates. Show percentages and store basis points. Refresh the GST choices in Products. |
| Delivery | Flat charge, free-delivery threshold, delivery GST and serviceable pincode prefixes. Show rupees and save integer paise. Explain the empty-prefix default. |
| Payments | Online payments, COD, eligible COD pincode prefixes and payment window. Keep provider credentials in server configuration. |
| Orders | Buyer cancellation cutoff, buyer and staff cancellation reasons and total rounding. Validate status values against repository constants. |
| Retailers | Ordered rejection reasons. Confirm that a saved change reaches the existing Retailer review dialog. |
| Notifications | SMS and WhatsApp switches and staff alert email recipients as supported by the saved contract. Keep delivery and retry jobs in step 8. |

Load saved values over defaults field by field, including older records with missing nested fields. Validate each key independently in PHP and Zod. Save only the selected key and record the actor, time and changed fields in one transaction. Reject unknown keys and unsupported fields. Reuse the existing `COMPANY_LOGO` upload flow for PNG or JPEG up to 2 MB with preview, remove and safe replacement. Respect the documented public and CRM-only field boundaries.

## Activity log

Build a read-only, newest-first feed. Show actor, action, record and IST time, with text for staff, buyer and system events. Filter by staff member, entity type, entity ID, action and date range. Use indexed, stable paging with 25 entries per page. Allow an activity-only role to use the staff filter without requesting the full staff-management API.

Expand a row to show only changed values, with human labels for before and after. Support creations, removals, null values and system events. Link to a record only when the viewer may open it. Include existing catalogue, stock, purchase, retailer, login and administrative events. Keep ordinary order status history on the order timeline.

Reuse the append-only audit writer within each change transaction. Apply the documented action names, minimize stored fields and redact credentials, session data, sensitive identifiers and banking details in the API and display. Respect other field permissions such as cost visibility when showing historical changes. Provide read-only access through the activity endpoint.

## Change password and first login

Replace the temporary-password placeholder in the CRM shell. Route a forced change to `/crm/account/` immediately. Only current-account lookup, password change and logout are available during this state. Ensure the form renders without a redirect loop and suspend protected background requests from the sidebar, search and bell.

Use the existing authenticated PHP password helpers. Collect current password, new password and confirmation with accessible reveal buttons. Check the current password, confirmation, minimum eight characters, common-password rules, null bytes and the 72-byte bcrypt limit. Show clear field errors and prevent accidental double saves.

On success, clear the forced-change flag, revoke the user's other sessions, refresh the current staff identity and return to an allowed CRM destination. Verify the existing lockout behaviour and add the outstanding Owner alert through the local notification outbox once per staff lockout. Use synthetic recipients during tests.

## API and verification

Implement the 16 endpoints in `docs/backend.md` §8.12 plus `POST /api/v1/crm/auth/password/change` from §8.7. Reuse the session guard, typed API client and query keys. Inspect existing middleware for mandatory changes, origin checks, errors and role refresh. Keep the static export free of staff data. Update the HTTP permission matrix for all new routes.

1. Verify Owner creates a custom role and staff member. Confirm the temporary password appears once, mandatory change blocks protected URLs and API requests, the new password works and the old password stops working. Exercise voluntary changes in two simultaneous sessions.
2. Test direct requests and deep links for every default role, anonymous callers and delegated custom roles. Owner manages all four sections. Manager can read Activity. Sales / Orders, Store / Inventory and Accounts can change their own password. Verify a user with only one Admin permission sees only the corresponding pages and data.
3. Race two attempts to remove the last active Owners. Confirm one Owner survives. Test duplicate email, invalid permission keys, self-demotion, assigning a stronger role, resetting a stronger account, deleting a role during assignment, stale saves and immediate session revocation on all devices.
4. Save and reload every settings section. Check older partial JSON, invalid GSTIN, duplicate reasons, money precision, logo replacement failure, changes in Products and Retailers, and transaction rollback. Inspect activity responses and synthetic test logs in-process for confidential values, returning only a pass/fail count.
5. Run the README's PHP, lint, type-check, Vitest and static build checks. Browser-test all seven routes, denied deep links, refresh, keyboard navigation, light and dark themes and widths of 390, 768 and 1440 px. Regression-test shared search, the dashboard and permission-filtered menus.
6. Use an available subagent for an independent read-only review of Owner protection, stale permissions, forced password changes, settings privacy and audit redaction. Fix confirmed findings and rerun affected tests. Update relevant CRM Markdown to match verified behaviour. Report changed routes, worker contributions, actual checks and any gaps. Keep deployment and remote repository changes outside this local task.
