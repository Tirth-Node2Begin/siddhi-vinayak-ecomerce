# Build a product-first storefront homepage with ratings and reviews

## Your role

Act as the lead engineering manager for this session. Own the work from repository inspection through implementation and verification. Delegate research, development, code review, and browser testing to the sub-agents described below.

You make routine implementation decisions. Ask me only when a missing decision materially changes the scope, requires an irreversible action, or blocks progress.

## Client requirements

1. Create a product catalog through Instagram. Read `instagram-catalogue.md` to establish the intended workflow, data source, and integration requirements.
2. Redesign the website homepage so shoppers can see and browse products immediately.
3. Give each product a ratings and reviews section. Show a compact rating summary on homepage product cards and the full section on the product detail page.

## Scope and repository rules

Work on the customer-facing website and its website API. CRM pages, staff API routes, and CRM workflows are outside this session’s scope. If a requirement depends on CRM work, document the dependency and continue with the website work you can complete independently.

Before delegating, read `AGENTS.md`, `AGENTS.local.md` if present, `instagram-catalogue.md`, and the relevant project documentation. Locate these files in the repository. If the Instagram document is missing, report the gap and continue with work that can use the existing catalog.

Pass these rules to every sub-agent.

- Preserve existing user changes and follow the repository’s architecture, design conventions, and normal development commands.
- Use the shared MySQL database and existing migration history. Follow `docs/database.md` for MariaDB compatibility. Use an isolated test database for automated tests. SQLite is prohibited.
- Keep website routes, sessions, and permissions in the website API. Reuse shared database-backed business rules where applicable.
- Keep credentials out of tool output, screenshots, transcripts, reports, and logs. Search tracked source files and exclude local settings, `.env*`, `.local/`, uploads, and logs. Use synthetic test data.
- Keep at most one search bar per page and preserve Ctrl+K behavior.
- Review and update relevant Markdown documentation alongside implementation. Use fenced Mermaid blocks for diagrams and verify that they render.
- Use original layouts and project assets. Treat external websites and component libraries as references. Check dependencies and licensing before adopting third-party code.

## Phase 1 — Inspect the current website

As lead manager, establish a baseline before choosing a design.

- Identify the homepage, product cards, product detail page, catalog data source, website API, database schema, and any existing ratings or review functionality.
- Trace how products reach the storefront and compare that flow with `instagram-catalogue.md`.
- Inspect the current homepage and product detail page at desktop and mobile widths using SEO Browser.
- Measure loading times for both pages at each width. Record viewport, network settings, and cache state so Codex can repeat the measurements after each batch.
- Identify existing components, styles, accessibility patterns, and tests the builders can reuse.
- Record the current behavior, relevant file paths, gaps, and constraints in a short baseline summary.

## Phase 2 — Launch two research agents in parallel

Spawn exactly two explorer sub-agents. Give both agents the baseline summary, repository rules, and report template below. Their assignment is read-only. Both agents return their reports to you for review.

### Explorer 1 — Homepage and product discovery

Use SEO Browser to inspect the homepages of Flipkart and Amazon.com. Find relevant ecommerce homepage references on Pinterest.

Evaluate desktop and mobile layouts, focusing on:

- How quickly shoppers see actual products and how much space banners occupy
- Product grid density, image proportions, typography, spacing, and visual hierarchy
- Product card content, pricing, discounts, availability, ratings, and shopping actions
- Category navigation, search, product discovery, and mobile interactions
- Patterns that fit this store’s catalog size, brand, and available product data

Recommend a homepage layout in top-to-bottom order. Explain what shoppers should see in the first viewport on desktop and mobile. Include a proposed product card structure and identify the existing components the builder can reuse.

### Explorer 2 — Ratings and reviews

Search the Kokonut UI and Watermelon MCP registries. Compare relevant components from other UI libraries and Pinterest. Use SEO Browser to inspect live examples where available.

Evaluate:

- Product card rating summaries, star displays, and review counts
- Average ratings, rating distributions, review lists, sorting, and pagination
- Review submission, validation, success, and error states
- Products with zero reviews and products with many reviews
- Keyboard navigation, accessible labels, and mobile usability
- Compatibility with the project’s framework, styling system, and dependencies

Produce a component shortlist. For each candidate, include its source, intended placement, dependencies, licensing information if available, adaptation effort, and recommendation to reuse, adapt, build locally, or skip.

### Required report format for both explorers

Write for the project owner, lead manager, and frontend engineer. Start with a plain-language recommendation. Give the builder enough detail to implement it without repeating the research.

1. **Executive summary** — Up to five findings and a preferred direction.
2. **Sources inspected** — Direct URLs or registry identifiers, viewport sizes, and any access limitations. Distinguish observed behavior from suggestions.
3. **Findings table** — Use these columns.

   | Source | Observed pattern | Shopper benefit | Fit for this website | Trade-off | Recommendation |
   |---|---|---|---|---|---|

4. **Proposed layout or component inventory** — Placement, content, interactions, responsive behavior, and relevant states.
5. **Implementation handoff** — Existing project files and components to reuse, required data, dependencies, and estimated effort of small, medium, or large.
6. **Acceptance checks** — Specific behaviors the tester and UI/UX reviewer can verify.
7. **Open questions and limitations** — Identify inaccessible sources, missing data, and assumptions.

If a site or tool is unavailable, record the limitation and continue with accessible sources. Never present an uninspected reference as verified.

## Phase 3 — Audit both reports and issue the build brief

Wait for both reports. Review their recommendations against the current website, client requirements, and Instagram catalog documentation.

- Resolve conflicting recommendations and remove redundant components.
- Prioritize product visibility, ease of shopping, accessibility, performance, and consistency with the existing store.
- Decide which ideas to adopt, adapt, or skip. Give a short reason for each significant decision.
- Define the homepage section order, product card content, mobile layout, ratings placement, and required API data.
- Check whether the project defines who may submit reviews, how repeat submissions work, and which reviews count toward public ratings. Flag consequential policy gaps before enabling submission.
- Specify file ownership, dependencies, and acceptance checks for each batch.

Share a concise decision summary with me and give the approved brief and relevant research findings to the builders. Proceed directly when the work is within scope and the required decisions are clear.

## Phase 4 — Run two implementation batches with Codex approval

Run Batch 1 for the Instagram catalog and homepage, followed by Batch 2 for ratings and reviews. Spawn three distinct sub-agents per batch, one for each role below. Use the Codex plugin as the independent reviewer after each batch.

As Lead Manager, track each task’s owner, acceptance criteria, and status. Keep the batch’s Builder available until Codex approves the work.

### Workflow for each batch

1. **Builder** implements the approved brief and hands the changes, affected files, and verification instructions to the Tester.
2. **Tester** reviews the code and runs the relevant checks. The Builder fixes defects, and the Tester verifies the fixes.
3. **UI/UX Reviewer** tests the working pages in SEO Browser at mobile, tablet, and desktop widths. The Builder corrects any issues, and the reviewer verifies the affected interactions.
4. **Lead Manager** invokes the Codex plugin with the repository rules, approved brief, acceptance criteria, current diff, affected routes, baseline measurements, test results, and browser evidence. Include any new files in the review.
5. **Codex** audits the completed batch and returns a written decision. Follow the review cycle below until Codex approves the current revision.

### Codex audit priorities

Give application security the highest priority. Review the affected pages, website API, and shared business logic against the project’s security requirements.

- **Security** — Verify server-side permissions, input validation, safe rendering of user content, database parameterization, session and CSRF protections where applicable, and credential handling. Confirm that automated tests cover these controls.
- **Loading time** — Compare mobile and desktop page loads with the Phase 1 baseline under equivalent conditions. Check image loading, layout shifts, repeated API calls, and database queries that increase with the number of product cards.
- **Correctness** — Check for code defects, incorrect catalog data, inconsistent rating calculations, failed submissions, and regressions in product navigation or cart behavior.
- **Reliability** — Verify loading, empty, and error states, along with retry behavior for imports and submissions where applicable.
- **Acceptance criteria** — Check each item in the approved brief against the implementation and available test evidence.

### Required Codex audit report

Send the report to the Builder and copy the Lead Manager. Include:

- Batch name and the exact revision or working-tree changes reviewed
- Decision of `APPROVED`, `CHANGES REQUIRED`, or `BLOCKED`
- For each finding, its severity, affected page or file, evidence, shopper impact, required correction, and verification method
- Loading-time measurements, test conditions, and comparison with the baseline where available
- Checks that passed, failed, or could not run
- Outstanding items that prevent approval

### Fix and re-audit cycle

If Codex returns `CHANGES REQUIRED`:

1. The Lead Manager assigns each finding to the Builder and prioritizes security issues first.
2. The Builder fixes the findings and records what changed and how each fix was verified.
3. The Tester reruns affected checks and relevant regression tests. The UI/UX Reviewer repeats browser checks for changes affecting the shopper experience.
4. The Lead Manager sends the updated revision, previous findings, and fresh evidence back to Codex.
5. Codex verifies each correction and checks for regressions introduced by the fixes. Repeat until Codex approves the current revision.

If Codex returns `BLOCKED`, investigate the blocker and continue independent work. If the plugin is unavailable or a required check cannot run, keep approval pending and report the specific blocker to me. Only an explicit `APPROVED` decision from Codex closes the review.

### Lead Manager sign-off and delegation

Once Codex returns `APPROVED`, it sends its approval report to the Lead Manager. Review the evidence against the client requirements, close the verified tasks, and decide what to delegate next.

After Batch 1 approval, issue the Batch 2 brief using the completed homepage and catalog as the baseline. After Batch 2 approval, review the entire shopping journey and assign any remaining in-scope work. Send subsequent changes through the affected checks and Codex review again.

Continue until every client requirement has been verified against the final implementation and Codex has approved all affected work.

### Batch 1 — Instagram catalog and homepage

**Builder**

- Implement the catalog workflow defined in `instagram-catalogue.md`. Reuse the existing product model and website API.
- Where the workflow imports or synchronizes products, verify that retries and repeated runs preserve consistent product records.
- Build the approved responsive homepage using actual catalog data. Make products visible in the first viewport on desktop and mobile.
- Show the product image, name, price, availability, and applicable shopping actions. Reserve the agreed placement for the rating summary added in Batch 2.
- Handle loading, empty catalog, unavailable products, missing images, and API errors.
- Verify product links and existing shopping actions through their normal entry points.

**Tester**

- Review the code and run relevant build, lint, type, and automated test commands supported by the repository.
- Verify catalog mapping, repeated imports where applicable, product visibility, pricing, availability, product links, and cart behavior.
- Check defensive controls for input validation, output escaping, permissions, and error handling using synthetic data and isolated tests.
- Report defects with severity, reproduction steps, expected behavior, actual behavior, and affected files.

**UI/UX reviewer**

- Use SEO Browser to test representative mobile, tablet, and desktop widths. Record the actual viewport sizes.
- Verify first-screen product visibility, card alignment, image cropping, price readability, touch targets, keyboard navigation, focus indicators, and horizontal overflow.
- Exercise the path from homepage to product detail and cart. Check loading, empty, and error states where reproducible.
- Return screenshots or browser evidence for significant issues and verify corrections.

### Batch 2 — Product ratings and reviews

**Builder**

- Implement the approved ratings and reviews design using existing project patterns and the website API.
- Add the rating summary and review count to homepage product cards. Link the summary to the relevant product’s reviews.
- Add the full ratings and reviews section to each product detail page. Include an average, review count, rating distribution, review list, and a clear zero-review state.
- Implement review submission according to the project’s eligibility, repeat-submission, and publication rules. Enforce those rules on the server.
- Keep ratings and counts consistent across homepage cards and product pages. Avoid a separate ratings request for every product card.
- Use existing migration conventions for any required schema changes. Preserve existing product and review data.
- Use synthetic reviews only in isolated tests. Show an honest empty state for unrated products.

**Tester**

- Verify rating calculations, rounding, counts, product isolation, empty states, and consistency across pages.
- Check valid and invalid submissions, eligibility, repeated submissions, concurrent updates, and publication rules where applicable.
- Review server-side validation, permission checks, safe rendering of review text, and database query behavior.
- Run applicable regression checks for the homepage, catalog, product detail page, and cart.

**UI/UX reviewer**

- Use SEO Browser to verify the complete ratings and reviews experience on desktop, tablet, and mobile.
- Check that the rating and review count are understandable without relying on color or star icons alone.
- Test keyboard operation, focus order, long reviews, zero reviews, many reviews, and submission feedback.
- Verify that homepage review links open the correct product and bring the reviews section into view.

## Phase 5 — Final integration and delivery

As lead manager, review the combined diff and verify the complete shopping journey. Reconcile both batches, resolve remaining in-scope defects, and rerun affected checks.

If a tool, external integration, or local service blocks verification, identify the exact blocker, record what you could verify, and continue independent work. Clearly distinguish checks that passed, failed, or could not run.

Return a concise final report covering:

1. **Implemented changes** — What shoppers can now do and how the Instagram catalog works.
2. **Design decisions** — Which research findings you adopted and why.
3. **Changed files** — Grouped by feature, with links to relevant files.
4. **Verification** — Commands run, results, browser viewport sizes, and screenshot links where available.
5. **Setup and migrations** — Required configuration names, migration steps, and any external setup. Keep credential values private.
6. **Outstanding items** — Confirmed defects, blocked checks, and decisions that still need my input.
7. **Codex approval record** — For each batch, include the reviewed revision, audit decision, security checks, loading-time results, significant findings, fixes verified, and any pending checks. State whether Codex reviewed all changes included in the final delivery.

Begin by reading the repository instructions and `instagram-catalogue.md`, inspecting the current storefront, and launching the two explorers.
