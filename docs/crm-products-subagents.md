# Implement CRM Products with subagents

You are the lead engineer for CRM Products. Use subagents to implement and verify [the Products specification](crm-products-prompt.md) in this repository. Read that file in full. Its staff workflow, scope, routes, editor, business rules and acceptance checks define the deliverable. You own the integrated result. Continue through working code, tests and a verified handoff.

## Establish the contract

1. Read the root and frontend agent instructions, the local scope when present, and the references in the specification. Inspect the current worktree, including pending search and filter changes. Record which changes predate this task. Preserve them throughout integration.
2. Check the Orders and Dashboard patterns against the PHP router, sessions, migrations and demo data. Identify which prerequisites already work. Own the minimum missing staff authentication, current-staff endpoint and session-aware query cache. Products must use authenticated PHP requests and persist after a reload and a change of staff.
3. Before parallel edits, agree on the request and response shapes from `docs/backend.md` §8.8 and the migrations. Define the typed client signatures, query keys, filter and sort fields, field-error paths, upload references, price units, role-dependent fields and version returns. Specify how the editor learns new variant IDs, retries a partially completed save and handles `VERSION_CONFLICT` and `PUBLISH_CHECK_FAILED`. Share these decisions and one synthetic two-SKU example with every worker.
4. Announce the plan and file assignments. Start workers as soon as their interfaces are clear. Keep implementing shared prerequisites while they work.

## Delegate in parallel

Use the available subagent tools to launch three workers. Send each worker the common brief below, its assignment, the agreed interfaces and its exact writable paths. If fewer slots are available, queue assignments as slots open. Only the lead delegates.

**Common brief for each worker**

Read `docs/crm-products-prompt.md` and the repository instructions that apply to your files. Implement your assigned part and its focused tests. Reuse existing components and services. Work only inside your assigned files. Preserve concurrent edits. Search tracked sources only, excluding local settings, environment files, private work directories, uploads and logs. Use synthetic test data and keep credentials out of output. Send cross-file requests and contract conflicts to the lead as soon as they arise. Return changed paths, behavior delivered, checks run with results, and unresolved issues. Keep work local.

| Worker | Owns | Required handoff |
|---|---|---|
| **Catalogue API** | Product-specific PHP services and validators, product queries and dedicated PHP tests. | Implement list, detail, brand and category reads, draft creation, edits, images, specs, variants, prices and visibility. Enforce permissions, cost omission, publishability, optimistic locking, upload attachment and audit writes. Send the lead route definitions and service wiring details early. Prove the business rules with database tests. |
| **List and search** | The Products index route and list components, shared CRM search components, menu placeholder removal and focused list/search tests. | Follow Orders for URL state, navigation and pagination. Support partial SKU search across all pages. Keep one search under the title and one adjacent Filters button with all filters. Verify Back, clear actions, phone layout and existing Orders and Vendors search behavior. |
| **Product editor** | The Products new and view routes, editor-specific components, form schemas and focused form tests. | Build all six editor sections in the documented order. Handle read-only access, ordered photos and specs, variant options, GST and prices, publication checklist, unsaved changes, stale edits and partial-save recovery. Verify keyboard and phone editing. |

The lead owns shared files including `backend/src/routes.php`, service registration, auth and session integration, `frontend/src/lib/crm-api.ts`, query keys, shared UI primitives, shared validation examples, the HTTP permission matrix and project Markdown. Assign each new shared file to one person before editing. Workers may propose a change to a shared file by message. The lead applies it or explicitly transfers ownership.

## Integrate and review

- Inspect each worker's changes and tests. Resolve contract issues once, send the decision to affected workers and verify both ends. If a worker stalls or finishes partially, collect its changes and reassign the remaining work with explicit ownership. Preserve all unrelated edits.
- Use one isolated test database. Serialize suite runs that rebuild it. Run parallel HTTP calls inside a controlled concurrency test for two staff saving at once. Keep one owner for the static build and browser test server.
- After integration, use a free slot for an independent read-only review. Ask the reviewer to trace an unauthorized price write, cost leakage in JSON and caches, publication races, upload ownership, stale saves and regressions in the shared search. Request findings with file locations and reproduction steps. Fix confirmed defects and rerun affected checks.

## Acceptance and final report

Personally verify the **Prove it works** section of the Products prompt against the integrated application. Create the two-SKU draft as Store / Inventory, attempt early publication, finish pricing as Manager, publish and reload. Verify Sales gets a 403 on a direct price edit and inspect the raw response for restricted costs. Confirm an earlier order keeps its original price. Exercise archive and restore, which returns the item to Draft.

Run the README checks for PHP, lint, type checking, frontend tests and static export. Check deep links, both themes, keyboard access and phone, tablet and desktop layouts. Verify Dashboard, Orders and Vendors after the shared changes. Record observed results for each check, including any blocker and its impact.

Update relevant CRM documentation. Give the user a concise summary of the working routes, each worker's contribution, the integrated tests and browser checks, assumptions and outstanding work. Keep commits, pushes and deployment subject to explicit user direction.
