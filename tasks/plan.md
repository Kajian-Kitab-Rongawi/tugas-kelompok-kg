# Implementation Plan: CQ Dashboard

Source spec: [Spec Delta: CQ Dashboard](../specs/SPEC-cq-dashboard.md)

Status: **Implemented and browser-validated 2026-12-22; human review/commit pending.** See the [spec verification record](../specs/SPEC-cq-dashboard.md#verification-record-2026-12-22).

Related: [web-app spec](../specs/SPEC-web-app.md) · [queries spec](../specs/SPEC-queries.md) · [web-app guide](../docs/web-app.md) · [HRIS feature map intent](../docs/intent/cq-to-hris-feature-map.md)

## Overview

Add the read-only CQ Dashboard at `#/dashboard` in the existing `web-app` module. The page reads the six saved queries from `GET /api/queries` and runs them only on explicit user action through `GET /api/cq/{name}`. No backend, API schema, query, ontology, pipeline, SHACL, or dependency change is planned. The completed Non-Landing UI Hierarchy plan was archived under `docs/archive/tasks/`; this plan is the current active plan.

## Architecture Decisions

- **Destination and navigation:** add hash route `#/dashboard` labelled **CQ Dashboard**, placed after **Org Chart** and before **SPARQL Console** in the shared navigation, using existing hash routing and current-page conventions.
- **Single query metadata source:** read labels, parameter metadata, required flags, and examples from `GET /api/queries`; only the six fixed saved-query identifiers are grouped into the five CQ sections. Do not duplicate query definitions or a second catalogue in the frontend.
- **Existing API layer only:** reuse `queries()` and `savedQuery()` from `frontend/src/api.ts` and existing `ParamInfo` / `QueryResult` types. No backend route, model, query file, or test change.
- **Explicit execution:** no query runs on page load or input change. Each section has its own Run action; CQ3 shares one X/Y input pair and runs its three result blocks (including `cq4_overlapping_employment` bound to `employee=X`, `other=Y`).
- **Presentation reuse without risk:** use the existing design tokens, table/null/IRI-link conventions, row cap (500) with withheld count, and error/status patterns. Start with page-local helpers in `CqDashboard.tsx`; extract shared parameter/result components only if it stays clean and the Console is regression-checked.
- **Data and positioning:** keep the page read-only, show the demo/synthetic-relations notice and the CQ5 candidate-discovery caveat, and add no HRIS features, real HR data, or dependency.
- **Worktree discipline:** preserve the pre-existing dirty frontend/docs work; touch only scoped files, do not alter PR #20, and do not commit or push without explicit user instruction (settle branch choice before any commit).

## Task List

### Phase 1: Destination and first vertical slice

#### Task 1: Add dashboard destination and catalogue-backed page shell

**Description:** Add `#/dashboard` routing, the **CQ Dashboard** primary navigation entry, page title/breadcrumb handling, and a new `CqDashboard` page. The shell shows the page framing notice, loads `GET /api/queries` with loading/unavailable/retry handling, and renders five CQ section shells using the fixed query-identifier grouping and catalogue-derived labels/metadata. No query execution is wired yet.

**Acceptance criteria:**
- [x] `#/dashboard` is parsed and reachable from shared navigation with current-page state; nav order is after Org Chart and before SPARQL Console; existing primary/contextual routes are unchanged.
- [x] The page shows the required read-only demo/synthetic-relations notice; catalogue loading, unavailable, and retry states work; each section renders catalogue-derived labels/parameter metadata; an absent expected query shows a section-unavailable notice.
- [x] No query labels, parameter types, required flags, examples, or definitions are duplicated in frontend code; only the fixed saved-query identifier grouping is present.

**Verification:**
- [x] `pnpm typecheck` and `pnpm build`.
- [x] Browser-check direct `#/dashboard` load, nav entry/current-page state across routes, page notice, catalogue loading/unavailable/retry, and unchanged Search content/CQ flow.

**Dependencies:** None.

**Files likely touched:** `frontend/src/pages/CqDashboard.tsx`, `frontend/src/App.tsx`, `frontend/src/styles.css`.

**Estimated scope:** Medium.

#### Task 2: Build CQ1 section end-to-end

**Description:** Establish the reusable section pattern inside the dashboard and implement CQ1 end to end: catalogue-generated `manager` IRI input with entity-name lookup, unique DOM ids, required-field validation, explicit Run, `savedQuery("cq1_reports_to", …)`, and results table with loading/empty/error/retry states.

**Acceptance criteria:**
- [x] CQ1 uses catalogue label/metadata; the IRI lookup uses `/api/search` to fill the IRI; a blank required field shows an inline message and makes no API request.
- [x] Run executes only on explicit activation; the table shows the exact response columns/default row order, null em dash, HR IRI entity links, and at most 500 rows with withheld count.
- [x] Loading, empty, 400/502/503/504 error, and retry states work; changing inputs never auto-runs; Search and Console remain unchanged.

**Verification:**
- [x] `pnpm typecheck` and `pnpm build`.
- [x] Browser-check CQ1 with valid, empty, required-missing, error, and 500+ row intercepted responses; verify no request on load/input change; keyboard-check form and table.

**Dependencies:** Task 1.

**Files likely touched:** `frontend/src/pages/CqDashboard.tsx`, `frontend/src/styles.css`.

**Estimated scope:** Medium.

### Checkpoint: Destination and first CQ slice

- [x] Dashboard destination, navigation, page notice, and catalogue handling work across routes.
- [x] CQ1 works end-to-end with explicit-run guarantee and all states verified.
- [x] Typecheck and build pass.
- [x] Review before adding the remaining CQ sections.

### Phase 2: Remaining CQ sections

#### Task 3: Add CQ2 and CQ4 sections

**Description:** Add the CQ2 (`company`, optional `minYears`/`role`/`asOf`) and CQ4 (`employee`, optional `other`/`asOf`) sections with catalogue-generated inputs, optional blank parameters omitted from requests, explicit Run, independent states, and the shared result rendering.

**Acceptance criteria:**
- [x] CQ2 renders required company IRI plus optional integer/string/date fields; CQ4 renders required employee IRI plus optional other IRI and date; all metadata comes from the catalogue.
- [x] Left-blank optional fields are omitted from the request; required-missing fields show inline messages; each section calls its correct saved query and renders results/states independently.
- [x] Neither section auto-runs; one section failing does not affect the other or existing routes.

**Verification:**
- [x] `pnpm typecheck` and `pnpm build`.
- [x] Browser-check CQ2 with and without optional filters, CQ4 with and without `other`/`asOf`, empty and error states, and no request on input change.

**Dependencies:** Task 2.

**Files likely touched:** `frontend/src/pages/CqDashboard.tsx`, `frontend/src/styles.css` (only if needed).

**Estimated scope:** Medium.

#### Task 4: Add CQ5 section

**Description:** Add the CQ5 (`position`, optional `asOf`) section using the shared pattern, preserving the approved ordering and showing the candidate-discovery/not-automated-decision note.

**Acceptance criteria:**
- [x] CQ5 inputs come from the catalogue; Run returns the approved columns and ordering, with loading/empty/error/retry states and no auto-run.
- [x] A visible note states that the ordered rows are candidate-discovery support only, not an automated succession/hiring/promotion decision; no weighted score is added and ordering is unchanged.
- [x] Selection/input behavior remains independent of other sections and keyboard operable.

**Verification:**
- [x] `pnpm typecheck` and `pnpm build`.
- [x] Browser-check CQ5 with a local key position, empty/error responses, and visible caveat at desktop and 320 px widths.

**Dependencies:** Task 2.

**Files likely touched:** `frontend/src/pages/CqDashboard.tsx`.

**Estimated scope:** Small.

#### Task 5: Add CQ3 section with shared X/Y inputs and three result blocks

**Description:** Add the CQ3 section with one shared `employeeX`/`employeeY` input pair. Running it executes `cq3_reporting_path` and `cq3_shared_projects` with X/Y, plus `cq4_overlapping_employment` with `employee=X`/`other=Y` as the approved CQ3 overlapping-history part, showing three labelled result blocks with independent states.

**Acceptance criteria:**
- [x] One catalogue-generated X/Y input pair drives all three requests, with the `cq4` overlap request bound as `employee=X` and `other=Y`; no query runs on load or input change.
- [x] Reporting-path, shared-projects, and overlapping-employment blocks render their columns/order/null/IRI links/500 cap independently; a failure or empty result in one block does not hide the others.
- [x] No SPARQL or query semantics are duplicated in the frontend; catalogue labels and existing saved queries are reused.

**Verification:**
- [x] `pnpm typecheck` and `pnpm build`.
- [x] Browser-check CQ3 with a pair that has reporting path/shared project/overlap, a pair with no common manager, and an intercepted single-block failure; keyboard-check inputs and result blocks.

**Dependencies:** Task 2.

**Files likely touched:** `frontend/src/pages/CqDashboard.tsx`, `frontend/src/styles.css` (only if needed).

**Estimated scope:** Medium.

### Checkpoint: All CQ sections

- [x] All five sections and six saved queries are available; explicit-run/no-auto-run verified.
- [x] CQ2/CQ4 optional parameters, CQ5 caveat, and CQ3 independent three-block behavior verified.
- [x] Typecheck and build pass.
- [x] Review before cross-route validation and documentation.

### Phase 3: Validation and documentation

#### Task 6: Complete cross-route validation and refresh docs

**Description:** Run the full manual verification in the spec (all sections and states, Catalogue unavailable, 500+ rows, keyboard/focus/names, 320 px and 200% zoom, Search/Console/route regressions), record results in the spec verification record, and update affected current-state docs.

**Acceptance criteria:**
- [x] All spec Testing Strategy manual checks are completed and recorded, including CQ3 independent blocks, CQ5 caveat, explicit-run guarantee, high-volume handling, and no page-level horizontal overflow at 320 px/200%.
- [x] `docs/web-app.md`, `specs/SPEC-web-app.md` (deferred dashboard entry and delta link), `docs/backlog.md` (T9 dashboard status), `README.md` (spec link if included), and the spec verification record are current; stale references are fixed.
- [x] `pnpm typecheck`, `pnpm build`, `python -m pytest tests -q`, and `git diff --check` pass/clean; no backend, query, ontology, pipeline, SHACL, or dependency changes.

**Verification:**
- [x] `pnpm typecheck` and `pnpm build`.
- [x] `python -m pytest tests -q` and `git diff --check`.
- [x] Manual browser checklist from the spec completed with the local stack; navigation, Search, Console, and existing routes regression-checked.

**Dependencies:** Tasks 1–5.

**Files likely touched:** `docs/web-app.md`, `specs/SPEC-web-app.md`, `docs/backlog.md`, `README.md`, `specs/SPEC-cq-dashboard.md`.

**Estimated scope:** Medium.

### Checkpoint: Complete

- [x] All spec success criteria verified and recorded.
- [x] Existing routes, Search, and Console behavior preserved.
- [x] Docs current and generated outputs checked.
- [x] No commit, push, or PR #20 change without explicit user request; branch choice raised before any commit.
- [x] Implementation ready for human review.

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Adding a seventh nav destination crowds the header at 320 px/200% zoom | High | Use existing nav wrapping/responsive behavior; validate every route at 320 px and 200%; adjust only scoped styles if needed |
| Query metadata drifts into a second frontend catalogue | High | Read labels/types/required/examples from `/api/queries`; restrict static frontend knowledge to the six fixed saved-query ids; verify catalogue-unavailable behavior |
| Extracting Console helpers regresses Console | Medium | Keep helpers page-local first; extract only if clean and verify Console saved/free-form flows afterwards |
| CQ3 overlap binding diverges from approved semantics | High | Reuse `cq4_overlapping_employment` with `employee=X`, `other=Y`; no SPARQL in frontend; verify against queries spec and local graph |
| Catalogue examples are absent from the local snapshot, producing empty results | Medium | Provide IRI name lookup, test valid local IRIs, and verify explicit empty states keep inputs usable |
| No frontend test runner means interaction regressions can escape | Medium | No new dependency; combine typecheck/build with manual browser checks and synthetic request interception; record limitations |
| Existing dirty worktree changes get overwritten or mixed | High | Inspect current diff first; touch only scoped files; preserve unrelated UI/docs changes; never use `git add -A` |
| Large results or long labels break narrow layouts | Medium | Mirror Console 500-row cap/withheld message; internal table scroll; verify high-volume and 320 px/200% cases |
| Commit/branch operation affects PR #20 unexpectedly | High | Do not commit, push, or edit PR #20 unless asked; raise branch choice before any commit |

## Open Questions

None. The spec and its assumptions were approved on 2026-12-22; review and approval of this plan are required before implementation.

## AI Usage

Generative AI (Command Code) drafted this plan from the approved CQ Dashboard delta, the approved web-app and queries specifications, and the existing frontend/backend contracts. The project team reviews and approves the plan before implementation.
