# Spec Delta: CQ Dashboard

Status: **Approved 2026-12-22; implemented and browser-validated 2026-12-22; human review/commit pending.** See [verification record](#verification-record-2026-12-22).

Related: [web-app spec](SPEC-web-app.md) · [queries spec](SPEC-queries.md) · [focused search home spec](SPEC-search-home-focus.md) · [non-landing UI hierarchy spec](SPEC-non-landing-ui-hierarchy.md) · [HRIS feature map intent](../docs/intent/cq-to-hris-feature-map.md) · [queries guide](../docs/queries.md) · [web-app guide](../docs/web-app.md).

## Objective

Add a dedicated, read-only CQ Dashboard destination that presents answers for CQ1–CQ5 on one page, using the existing saved-query catalogue and endpoints. This is the "preserved CQ dashboard" from the confirmed intent map: a separate analytical surface alongside the SPARQL Console, not a replacement for operational HRIS screens and not a new module.

**Why now:** The 2026-12-22 intent confirmed preserving the CQ dashboard as a separate feature while testing whether CQ1–CQ5 can seed a broader HRIS scope. This delta gives that concept a concrete contract. It addresses the deferred "CQ1–CQ5 dashboard panels" item in the [web-app spec](SPEC-web-app.md#out-of-scope-deferred) (backlog item T9, dashboard half) without changing CQ1–CQ5 definitions, parameters, semantics, expected results, or saved-query access.

**Users:** course team and assessors demonstrating CQ1–CQ5 coverage; HR staff and managers who want one page of CQ answers without operating the SPARQL console; developers and data stewards who still use the console for exports and ad hoc queries.

**Success:** with the local graph loaded, a user can open one destination, enter the parameters for a competency question (using catalogue examples or entity-name lookup), run its saved query explicitly, and read the resulting rows — while every existing route, CQ definition, API contract, and console capability remains unchanged.

## Confirmed assumptions (2026-12-22)

1. This is one presentation and interaction delta inside the existing `web-app` module, at `#/dashboard`, labelled **CQ Dashboard**.
2. It uses only the existing `GET /api/queries` and `GET /api/cq/{name}` endpoints. No backend, API schema, query file, ontology, pipeline, SHACL, or dependency change is needed.
3. No query executes on page load or when an input changes; each CQ section runs only after the user activates its Run action.
4. The CQ3 section covers all three parts of the approved CQ3 semantics, including overlapping work history via the existing `cq4_overlapping_employment` query bound to the same X/Y employees.
5. Results use existing table and state conventions with no new export, saved preferences, or deep-link parameter state in this version.
6. This delta supersedes the intent map's 2026-12-22 line marking the preserved CQ dashboard as "documented concept only".

Confirmed by the user on 2026-12-22.

## Current Behavior

The six saved CQ queries run only in the SPARQL console (`#/console`): a user selects one from the saved-query dropdown, fills its typed inputs, and presses Run. The focused Search home offers CQ suggestions that open the console with the matching query selected; Entity and Compare show contextual CQ results; the console also provides ad hoc SPARQL and CSV/JSON/TSV/Turtle exports. There is no single page that presents all CQ1–CQ5 answers.

Existing relevant contracts:

- `GET /api/queries` returns the six saved queries with labels and parameter metadata (name, label, type, required, example).
- `GET /api/cq/{name}` binds and runs one saved query and returns the documented result columns for CQ1–CQ5.
- Query semantics, parameters, result columns, ordering, and the CQ5 lexicographic ranking are fixed by [SPEC-queries.md](SPEC-queries.md).
- The frontend routes and global navigation are described in [SPEC-web-app.md](SPEC-web-app.md), [SPEC-search-home-focus.md](SPEC-search-home-focus.md), and [SPEC-non-landing-ui-hierarchy.md](SPEC-non-landing-ui-hierarchy.md).

## New Behavior

### Destination and navigation

- Add hash route `#/dashboard`, labelled **CQ Dashboard**.
- Add **CQ Dashboard** to the shared navigation as a primary destination, after **Org Chart** and before **SPARQL Console**. Show current-page state consistently using the existing navigation pattern.
- Add the destination to page titles/breadcrumbs and any shared destination list where the other primary destinations appear.
- Keep the existing Search page content, hierarchy, and CQ suggestion flow unchanged. Do not replace the console or change console behavior.
- Existing quick-jump, theme, help/shortcuts, store status, and contextual Entity/Compare returns keep their current behavior. No new keyboard chord is required; the new navigation link must be keyboard reachable.

### Page framing

The dashboard opens with a short, plain-language notice that this is a read-only course/research demo view. It must state that:

- the page runs the same saved CQ queries over the local graph and is not an HRIS;
- reporting, project, and skill relations may be synthetic demonstrations and must not be presented as facts about real named people;
- results are not HR decisions, and the CQ5 result is candidate discovery only.

This notice must not obscure the parameter forms or results at 320 CSS px or 200% zoom.

### CQ sections

The page shows five CQ sections in order (CQ1, CQ2, CQ3, CQ4, CQ5). Query labels, parameter labels, types, required flags, and example values are read from `GET /api/queries`; do not duplicate a second hard-coded query catalogue in the frontend.

| Section | Saved query/queries used | Parameter inputs from the catalogue | Result blocks |
|---|---|---|---|
| CQ1 | `cq1_reports_to` | `manager` (required IRI) | Employees reporting to the manager, with direct/indirect flag |
| CQ2 | `cq2_company_experience` | `company` (required IRI); `minYears` (optional integer); `role` (optional string); `asOf` (optional date) | Employee experience rows at the company |
| CQ3 | `cq3_reporting_path`, `cq3_shared_projects`, and `cq4_overlapping_employment` bound to the same pair | `employeeX`, `employeeY` (required IRIs), one shared pair of inputs | Reporting path; shared projects; overlapping employment between X and Y |
| CQ4 | `cq4_overlapping_employment` | `employee` (required IRI); `other` (optional IRI); `asOf` (optional date) | Overlapping-employment rows |
| CQ5 | `cq5_succession_candidates` | `position` (required IRI); `asOf` (optional date) | Candidate rows, with the candidate-discovery caveat required below |

CQ3's overlapping-work-history block reuses `cq4_overlapping_employment` with `employee` = X and `other` = Y, exactly as the approved [query semantics](SPEC-queries.md#query-semantics) define. It does not add or change query semantics.

If the catalogue cannot be loaded, show a page-level unavailable message with a retry action; do not render a blank dashboard. If an expected query identifier is absent from the catalogue, show an unavailable notice for that section rather than substituting hard-coded metadata.

### Parameter inputs and execution

- Each section renders labelled inputs generated from its catalogue parameter metadata:
  - `iri` inputs are text fields with the existing entity-name lookup behavior (`/api/search`) so a user can search by name and fill the IRI.
  - `int` inputs use a number field; `date` inputs use a date field; `string` inputs use a text field.
  - Optional parameters say "(optional)"; required parameters are marked. Inputs start with the catalogue's example value and can be edited or cleared.
- DOM identifiers and accessible names must be unique per section so repeated parameter names (for example `asOf` in CQ2, CQ4, and CQ5) do not collide.
- Each section has an explicit **Run** action. Activating it runs only that section's query or queries with the current input values. Loading parameters or changing inputs never executes a query.
- Before calling the API, a section checks that required parameters are non-empty and shows an inline field message instead of issuing a request. Invalid formats or IRIs are reported from the endpoint's 400 response.
- CQ3 runs its three result blocks from the same X/Y input values. Each block has its own loading, empty, error, and success state so one failing block does not hide the others.
- No write path is added; the dashboard only reads through `GET /api/cq/{name}`.

### Result presentation

- For each result block, show the query label and its returned rows in an accessible table using the response's `columns` as headers. Preserve the default row order returned by the query. Do not recompute, re-rank, or alter values in the frontend.
- Follow the existing result conventions: null cells render as an em dash, and HR IRI cells render as entity links to `#/entity?iri=…`.
- Display at most 500 rows per result block, consistent with the console, and state how many rows were withheld when the cap applies.
- Provide loading, empty, and error states per result block. Empty results show a plain-language message and keep the inputs available. Errors show the existing structured error behavior with HTTP status/message and a retry path from the section's Run action.
- Unexpected non-bindings results show a clear unsupported-result message instead of failing silently.
- The CQ5 result block must display a visible note that the ordered rows are candidate-discovery support only, not an automated succession, hiring, or promotion decision. It keeps the approved CQ5 ordering and adds no weighted score.

### Accessibility and responsive behavior

- Use headings with a logical structure (page heading, CQ section headings, result-block headings) and form labels tied to their inputs.
- Tables use `<th scope="col">`; wide tables scroll within their result region without creating page-level horizontal scrolling.
- Loading status, empty states, and errors are announced with the app's existing status/alert conventions.
- Everything is operable by keyboard with visible focus and remains usable at 320 CSS px and 200% zoom.
- Follow the existing reduced-motion, theme, and design-token behavior; do not add a second component or token system.

## Commands

No new command is required. Reuse the existing verification commands:

```sh
uv sync && source .venv/bin/activate
pnpm typecheck
pnpm build
python -m pytest tests -q
```

For browser checks, run the local web app with a loaded graph using the existing dev flow (`pnpm dev` or `pnpm build` + `python -m webapp`) and exercise the flows below at desktop and narrow widths.

## Project Structure

Expected ownership:

```text
specs/
  SPEC-cq-dashboard.md            → This delta spec
frontend/src/
  pages/CqDashboard.tsx           → New CQ Dashboard page for #/dashboard
  App.tsx                         → Hash route, navigation entry, page title
  api.ts                          → Existing typed queries/savedQuery wrappers (no endpoint changes)
  components/                     → Reuse or extract parameter-input and bindings-table patterns if needed
  styles.css                      → Existing design tokens and layout styles
docs/
  web-app.md                      → Update after implementation with the new route and behavior
```

No backend files, `queries/`, `ontology/`, pipeline, SHACL, or test fixtures change. The page must not add a dependency or a frontend test runner.

## Code Style

Use the existing TypeScript/React patterns and `api.ts` types. Derive inputs from the catalogue response and reuse existing result helpers; do not duplicate query definitions or metadata. For example, the shape of a section's data flow is:

```tsx
const catalogue = await queries();
const info = catalogue.queries.find((entry) => entry.name === "cq1_reports_to");
if (!info) return <p>Query unavailable.</p>;
const result = await savedQuery(info.name, values);
```

Use descriptive camelCase identifiers, checked `ParamInfo` types, and no `any`. Keep ids unique per section when rendering shared parameter components.

## Testing Strategy

No new dependency or frontend test runner is approved by this delta. The existing Python test suite must remain offline and unchanged.

Verification:

- `pnpm typecheck` and `pnpm build`.
- `python -m pytest tests -q` (confirm existing backend/API/query contract tests still pass; no new tests are needed for an unchanged backend).
- Manual browser checks with the local graph:
  - Open `#/dashboard` from the shared navigation on every primary route; confirm the label, current-page state, page title, and keyboard reachability.
  - Load the catalogue; verify all five CQ sections and all six saved-query result blocks are present with catalogue-derived labels and parameter fields.
  - For each section, run with valid parameters and confirm results match the existing console output for the same query and parameters: columns, default ordering, null rendering, entity links, and row count/withheld message.
  - Verify CQ2 optional filters (`minYears`, `role`, `asOf`) and CQ4 optional `other`/`asOf` can be left empty and that required-empty inputs produce inline messages without requests.
  - Verify CQ3's shared X/Y inputs produce reporting-path, shared-projects, and overlapping-employment blocks; verify one failing block leaves the others usable.
  - Verify the empty state, loading state, 400/502/503/504 error display and retry, catalogue-unavailable state, and high-volume (more than 500 rows) response handling using representative data and synthetic request interception if needed.
  - Confirm CQ5's candidate-discovery note is visible and the approved ordering is unchanged.
  - Verify no query runs on page load or input change.
  - Check keyboard operation, focus visibility, accessible names/states for headings, inputs, tables, and buttons, and reflow at 320 CSS px and 200% zoom.
  - Regression-check Search's content and CQ suggestion flow, Console saved-query selection and exports, and the other existing routes/hash navigation.

Automated checks and expert inspection are not substitutes for real assistive-technology testing or user testing; do not claim WCAG conformance from these checks alone.

## Boundaries

- **Always:**
  - Read query metadata from `GET /api/queries` and execute only through `GET /api/cq/{name}`.
  - Preserve CQ1–CQ5 definitions, parameters, semantics, result columns, ordering, and existing saved-query access.
  - Keep every existing route and capability working; keep Search's approved content hierarchy and CQ suggestion flow unchanged.
  - Require explicit Run per section; keep the dashboard read-only.
  - Use the existing design tokens, accessibility conventions, and offline test rules.
  - Label the page as a course/research demo and keep the CQ5 candidate-discovery caveat visible.
- **Ask first:**
  - Adding any dependency, frontend test runner, backend endpoint, API response shape change, new CQ or query semantics change, or route/label change.
  - Adding result export/download, saved preferences, shareable prefilled dashboard URLs, or scheduled/automatic runs.
  - Changing shared navigation placement or removing any existing feature.
- **Never:**
  - Reimplement CQ semantics in the frontend, duplicate query metadata or definitions, or change CQ1–CQ5.
  - Auto-run a query on page load or input change; add a write/update path.
  - Present synthetic relations as facts about real people, present CQ5 as an automated succession/hiring/promotion decision, claim this is an HRIS, or add real HR data/PII.
  - Commit generated graph data, real HR data, or new dependencies.

## Success Criteria

1. `#/dashboard` is reachable from the shared navigation with the label **CQ Dashboard** and current-page state; all existing primary and contextual routes remain reachable and unchanged, and Search's content and CQ suggestion flow are preserved.
2. The dashboard loads its query metadata from `GET /api/queries` and renders five CQ sections covering all six saved queries (`cq1_reports_to`, `cq2_company_experience`, `cq3_reporting_path`, `cq3_shared_projects`, `cq4_overlapping_employment`, `cq5_succession_candidates`), with a clear catalogue-unavailable state and retry.
3. Each section's inputs are generated from catalogue metadata with correct types, labels, required/optional treatment, example defaults, unique ids, and entity-name lookup for IRI fields.
4. No query executes on page load or input change; each section runs only on explicit Run, calls the existing `/api/cq/{name}` endpoint with catalogue parameter names, and shows the returned columns, values, null rendering, entity links, and default row order without recomputation.
5. CQ3 shows reporting path, shared projects, and overlapping employment for the same X/Y pair, with independent states; one failing block does not hide the others.
6. Per-block loading, empty, error, and retry states work, and results over 500 rows show the displayed/withheld count consistently with the console.
7. CQ5 displays the visible candidate-discovery/not-an-automated-decision note and preserves the approved ordering; the page framing notice covers demo status and synthetic-relation limits.
8. The page is keyboard operable, exposes visible focus and accessible names/states, and works at 320 CSS px and 200% zoom without page-level horizontal scrolling.
9. `pnpm typecheck`, `pnpm build`, and `python -m pytest tests -q` pass; no backend, ontology, pipeline, query, SHACL, or dependency changes are made.

## Out of Scope (Deferred)

- New competency questions, query definitions, parameter changes, weighted CQ5 scoring, or fairness/explainability workflows beyond the visible candidate-discovery note.
- Backend endpoints or response-shape changes, including a combined dashboard endpoint.
- Dashboard exports/downloads, printing, saved dashboard preferences, shareable prefilled dashboard URLs, notifications, or scheduled runs.
- Authentication/role-based views, real HR data, HRIS core features (ESS/MSS, workflows, compliance, payroll, etc.), or provenance data contracts beyond the page notice.
- Any visual redesign of existing routes, console results, Search, Entity, Compare, Org Chart, Overview, Directory, or Quality.
- Adding to the demo walkthrough or onboarding content.

## Verification Record (2026-12-22)

Validation ran against `python -m webapp` serving the built UI and API on `127.0.0.1:8000` with the enriched fictional fixture graph loaded in Oxigraph, using a temporary headless Playwright/Chromium harness outside the repository; no dependency or test runner was added. The fixture graph is small, so high-volume and error cases used synthetic request interception.

- **Static checks:** `pnpm typecheck` passed; `pnpm build` passed (40 modules transformed into `webapp/static`); `python -m pytest tests -q` → 439 passed, 20 skipped; `git diff --check` clean.
- **Routing and navigation:** `#/dashboard` is reachable from the shared navigation with the label **CQ Dashboard** and current-page state. All seven primary routes report the expected current destination and breadcrumb; keyboard activation of the new navigation link works; Search still lists six CQ suggestions and still opens the console without auto-running; contextual return from Entity to CQ Dashboard works.
- **Catalogue and parameters:** all five CQ sections and six saved-query result blocks appear from `GET /api/queries`; inputs have labels, unique ids, and catalogue-derived types/required markers/examples; entity-name lookup fills IRI fields; editing inputs causes no CQ request; required-empty inputs show an inline message without a request; blank optional parameters are omitted from requests.
- **Section runs (real fixture graph):** CQ1 with `employee-Q1001` returns Bob Example and Carol Example with the API columns/order, entity links, and `Showing 2 of 2 rows.`; CQ2 with `company-Q2001`, `minYears=5`, and `role=engineer` returns Bob Example only; CQ3 with `employee-Q1003` and `employee-Q1002` shows reporting path, shared projects, and overlapping-employment blocks and sends `cq4_overlapping_employment` bound to `employee=…Q1003` and `other=…Q1002`; CQ4 with `employee-Q1001` returns three overlap rows; CQ5 with `position-designer` returns Alice Example and displays the candidate-discovery caveat.
- **States and failures:** CQ1 503 retry/recovery and boolean unsupported-result states pass; CQ3 shared-projects 502 leaves reporting-path and overlap usable and Retry recovers; a 600-row synthetic response displays 500 rows with `Showing 500 of 600 rows; 100 withheld.`; catalogue 500/retry recovers; missing `cq5_succession_candidates` and `cq3_shared_projects` catalogue entries show section-unavailable notices; an invalid IRI shows the existing 400 error state; no auto-run or requests on input change were observed.
- **Accessibility and reflow:** heading levels are not skipped (h1 → h2 → h3 → h4), all dashboard inputs have labels, no duplicate DOM ids were found, and no page-level horizontal overflow occurred at 320 CSS px or at 640 px with 2× device scale factor (200% zoom equivalent). Keyboard Tab checks found no focused element obscured by the sticky header; sticky-header `scroll-padding-top` was raised for the seventh navigation destination.
- **Regressions:** existing primary routes and breadcrumbs, Search content and CQ suggestion/console flow, and Console saved-query selection still work. Normal dashboard flows produced no page errors or console warnings/errors; intentional invalid/error requests produced only expected browser network log entries.

**Remaining limitations:** this is expert headless-browser testing, not real assistive-technology testing, task-based usability testing, or tree testing. High-volume and failure states were simulated through request interception because the local fixture graph is small. Headless viewport/device-scale emulation is not identical to browser zoom.

## Open Questions

None. The assumptions above were confirmed with spec approval on 2026-12-22; no backend or CQ definition change is proposed.

## Implementation housekeeping

Completed on 2026-12-22: the web-app guide (`docs/web-app.md`), the web-app spec's deferred dashboard entry and delta link, the backlog T9 dashboard status, README references, and this verification record were updated. The intent map's preserved-CQ-dashboard line was updated on approval. `docs/intent/spec-decisions.md` and CQ1–CQ5 artifacts remain untouched.

## AI Usage

Generative AI (Command Code) drafted this delta from the confirmed 2026-12-22 intent, the approved web-app and queries specifications, and the existing frontend/backend contracts; it implemented and browser-validated the delta on 2026-12-22. The project team owns review and approval of the scope and final specification.
