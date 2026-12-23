# Spec Delta: Single-Canvas Frontend

Status: **Implemented and verified — 2026-12-23.** Approved 2026-12-23 from the user-confirmed intent; this delta supersedes the [focused search home spec](SPEC-search-home-focus.md) and the [non-landing UI hierarchy spec](SPEC-non-landing-ui-hierarchy.md), and amends the pages, navigation, and design-system sections of the [web-app spec](SPEC-web-app.md). The backend API contract, CQ1–CQ5 definitions, and every other module are unchanged.

Related: [web-app spec](SPEC-web-app.md) · [capability map](CAPABILITY-MAP.md) · [queries spec](SPEC-queries.md) · [web-app guide](../docs/web-app.md) · [AI usage policy](../docs/ai-usage-policy.md).

## Objective

Remove the portal-like complexity from the web application and replace the eight destinations with one calm single-canvas surface. The first screen is a large centered search field; a single toggle swaps that hero between entity search and the SPARQL console, and back. Search results, the entity profile, comparison, org chart, and data quality all render in the same canvas.

**Users:** the course demo audience (lecturer and teaching assistants) first, with HR staff and managers as the mental model for "usable in a few clicks" and developers/data stewards as the console and quality users.

**Success:** a visitor lands on the oversized search bar, searches a name, and opens a full entity profile without leaving the canvas; the search ↔ SPARQL toggle works both ways without confusion or auto-execution; every retained capability and all CQ1–CQ5 plus the SHACL report remain demonstrable; `pnpm typecheck` and `pnpm build` pass.

## Current Behavior

The current [web-app spec](SPEC-web-app.md#pages) and its dashboard/form factor deltas describe eight destinations behind a persistent top navigation bar: Search (`#/`), Directory (`#/directory`), Graph overview (`#/overview`), Org Chart (`#/org`), Entity (`#/entity?iri=…`), Compare (`#/compare?a=…&b=…`), Console (`#/console`), and Quality (`#/quality`), plus a context breadcrumb strip, Help menu, Quick-Jump palette, theme and store-status controls.

- The [focused search home spec](SPEC-search-home-focus.md) moved Directory browsing and Graph overview content to separate destinations.
- The [non-landing UI hierarchy spec](SPEC-non-landing-ui-hierarchy.md) added progressive disclosure, facet links, contextual return links, and the shared Help/Shortcuts chrome across the seven non-landing destinations.
- The Console is a free-form read-only SPARQL view with a saved-query picker that loads a CQ template into the editor without running it; `#/console?q=…` and `#/console?cq=<name>` are shareable deep links (see [web-app delta 2026-12-22](SPEC-web-app.md#delta-2026-12-22-saved-query-seeds-the-free-form-sparql-editor)).

## New Behavior

### Single-canvas shell

- One main canvas replaces the portal. There is no persistent destination navigation bar, context/breadcrumb strip, or multi-tab chrome competing with the current task.
- Persistent chrome is limited to a compact utilities row: the product wordmark returning to `#/`, the theme control, the store-status control, and a small low-emphasis **Data quality** text link (plain text, with no live conforms badge or preload). The wordmark returns to the Search hero.
- The canvas shows one primary state at a time: hero search, hero SPARQL, entity profile, comparison, org chart, or data quality.
- Every state renders at 320 CSS px and 200% zoom without page-level horizontal scrolling and remains keyboard operable with visible focus.

### Hero: search and SPARQL toggle (`#/`, `#/console`)

- `#/` shows a large centered entity-search field as the visual focus, with its accessible label and existing search behavior: label substring match against `/api/search`, results grouped by entity type with type-filter pills, `↑`/`↓` selection plus `Enter` to open an entity, and explicit loading, empty, truncated, and error/retry states. No graph statistics, charts, ontology diagram, directory browser, pinned/recent sections, or CQ template list appear on the landing surface.
- A single accessible two-state toggle swaps the hero in place between **Search** and **SPARQL**. Activating it changes the hash to the other mode: `#/` for Search and `#/console` for SPARQL, so refresh and deep links open the matching mode. Toggling does not execute a query and preserves unsubmitted text and results in each mode for the current session.
- The SPARQL hero is the existing free-form console in place: read-only editor, saved-query picker that loads the selected CQ1–CQ5 template into the editor, explicit Run, `Ctrl+Enter` to run, results table or Turtle block, verbatim store errors with HTTP status, history, shareable `#/console?q=…` and `#/console?cq=<name>` deep links, and existing exports. Selecting a saved query never runs it automatically.
- Deferred Console behaviors remain: no syntax-highlighting dependency, no saved-query editing, no `/update` path.

### Console history, editor toolbar, and results (2026-12-23)

- Query history lives in a page-level top-layer sidebar: a native `<dialog>` portaled to `document.body` and opened with `showModal()`, anchored to the right edge, full viewport height (`100dvh`), `min(25rem, 100vw)` wide, with a backdrop. Opening slides it in from the right; closing slides it back out to the right and fades the backdrop before the dialog closes (instant under `prefers-reduced-motion`). Opening or closing it never reflows or shifts the console or hero.
- A right-aligned **History** button with the history icon and query count sits on the "Free-form SPARQL" heading row. The sidebar lists the persisted recent queries (newest first, at most 8 via `storage.ts`), numbered and previewed without `PREFIX` lines; selecting one replaces the editor content and closes the sidebar. Clear history remains available; Close, `Escape`, backdrop click, and navigating away from `#/console` dismiss the sidebar. With no history the sidebar shows an explicit empty state.
- The combined "Editor tools, sharing & history" disclosure is retired. Reset prefixes, Copy query, and Share link live in the SPARQL editor's top bar as icon-and-label buttons (labels collapse to icons under 30rem) beside the line/character count. Query snippets, the detected query-type badge, and prefix-insertion chips are removed; loading status, errors, and results render directly below the editor card.
- Running a query from the Run button or `Ctrl+Enter` scrolls the canvas to the result (or error) with a custom animation: starts at 220 px/s, accelerates at 2800 px/s², caps at 1100 px/s, and decelerates at 2400 px/s² below the sticky utilities bar. A wheel or touch gesture cancels it; `prefers-reduced-motion` jumps instantly. An 80vh tail below the result/error reserves scroll room so the result can always reach the top, and the result card's entrance animation begins after 250 ms (0 ms under reduced motion).

### Entity profile (`#/entity?iri=…`)

- Selecting a search result replaces the hero with the entity profile in the same canvas. A clear back action returns to the previous canvas state; when the entity was opened from search, the search text and results are restored.
- The profile retains all current content and actions: identity banner with types, local IRI, Wikidata badge/link, summary counts, facet coverage/index (facet links open and move focus to their target section), Career timeline/Gantt, Skills, Projects, Organization (organisational unit and reporting hierarchy), Neighbourhood SVG, contextual CQ panels for Company (CQ2), Employee (CQ4), and Position (CQ5), and the copy-IRI action. The Pin action is retired with the pinned/recent storage.
- Progressive disclosure for dense profile sections remains accessible and keyboard operable, preserving every section and empty state.
- Employee profile reporting sections expose the contextual **Open org chart** action, linking to `#/org?iri=<employee-iri>`; all profiles expose the contextual **Compare** action.

### Contextual destinations

| Route | Entry and behavior |
|---|---|
| `#/entity?iri=…` | From a search result or any entity/result link; back restores the previous state. |
| `#/compare?a=…&b=…` | From the entity **Compare** action or direct hash. Retains all current comparison modes and results (shared/unique skills, projects and employers, Position Skill-Gap, CQ3 reporting path, CQ4 employment overlap), search-based pickers, swap, and errors; saved/pinned chips in the pickers are retired with the pinned/recent storage. Returns to its source state (Entity when opened from an entity). |
| `#/org?iri=…` | From the entity reporting section's **Open org chart** action or direct hash. When `iri` is present the explorer expands the ancestor path to that employee, highlights the selected employee's branch with its direct reports visible, and scrolls/focuses that branch while keeping the full hierarchy and live filter available. Direct `#/org` without `iri`, or with an unknown/non-employee `iri`, opens the full hierarchy. Retains the summary metrics and expand/collapse controls, and returns to the previous state. |
| `#/quality` | From the plain **Data quality** link in the utilities row or direct hash. Retains the SHACL report, conformance summary, filters, collapsible shape breakdown, and demo-violations toggle; the backend report and 60 s cache are unchanged. Opens in the canvas and returns to the previous state. It is not fetched or preloaded merely because the shell renders. |

- Back and return actions use the immediately previous canvas state (one-step history), consistent with the previous context-return behavior; a direct deep link with no history returns to the Search hero.
- Unknown or legacy hashes fall back to the Search hero without a broken state.

### Retired destinations

- **Directory** (`#/directory`) and **Graph overview** (`#/overview`) are removed: their routes, navigation entries, components, and links are deleted; visiting either legacy hash lands on the Search hero. Their content (category browser; graph statistics, composition, ontology diagram, top skills/employers) is not relocated elsewhere.
- The persistent top destination navigation, breadcrumb/context strip, and route-progress/scroll-progress/back-to-top decorations are removed as part of the single-canvas simplification.
- The following secondary utilities are **retired** (confirmed 2026-12-23), along with their components, styles, storage keys, and entry points:
  - Quick-Jump palette (`Ctrl+K` and the topbar Jump button).
  - Demo walkthrough modal and Help menu.
  - Keyboard-shortcuts reference modal (`?`) and the `g` chord destination shortcuts.
  - Pin/recent/saved entities: the entity Pin action, recent-entity tracking, pinned storage, and saved/recent chips in the Compare pickers. Theme persistence and the Console's own query history remain; `storage.ts` keeps only those.
- Keyboard shortcuts still supported: `/` to focus search in the Search hero, `t` to cycle Auto/Light/Dark, `Ctrl+Enter` to run in the Console, and `Escape` for the existing cancel/close behavior. Store-status re-check, structured error/retry states, toasts for transient feedback, copy-IRI, and the console's query history and exports remain.

### Design system refinement

- Continue the existing in-house cardless editorial tokens and visual language in `frontend/src/styles.css`; refine scale, spacing, typography, states, and the hero/search-transition presentation. Do not introduce a second design system, component library, or dependency.
- Keep theme behavior (Auto/Light/Dark, persisted, `t` shortcut), reduced-motion handling, visible focus, keyboard operation, table-overflow containment, and the existing structured error states.
- Delete styles and components made dead by the retired destinations; do not leave orphaned portal chrome in the stylesheet.

### Typography scale (2026-12-23)

- Frontend font sizes resolve to a role-based token scale declared in `:root` in `frontend/src/styles.css` instead of ad-hoc `rem` values: `--text-2xs` 0.75rem (badges, micro meta), `--text-xs` 0.8125rem (labels, hints, chips), `--text-sm` 0.875rem (controls, tables, compact body), `--text-base` 1rem (body and content), `--text-lg` 1.125rem (card and section titles), `--text-xl` 1.375rem (banner and stat headings), `--text-2xl` 1.75rem (compact display heading). The responsive hero title/lead/shortcut clamps remain role-specific.
- Map sizes by role rather than nearest value; replace inline `fontSize` values with tokens. Keep SVG-coordinate `px` text sizes (graph labels, gauge, flow diagram) in their own coordinate space.

### Unchanged

- All backend routes and response schemas in `webapp/`, the read-only `/api/query` path, the 60 s quality cache, the saved queries and CQ1–CQ5 definitions, the ontology, pipeline, enrichment, and SHACL shapes.
- All frontend dependency pins; no new dependency is added by this delta.
- Hash-based routing and single-origin static serving from `webapp/static/`.

## Commands

No new command is required. Implementation verification uses the existing commands:

```sh
python -m pytest tests/webapp -v
pnpm typecheck
pnpm build
```

Browser verification runs the local stack (`pnpm dev`, or `pnpm build` + `uv run python -m webapp`) against a loaded graph and covers the manual checklist under Success Criteria.

## Project Structure

Expected frontend ownership (from the [web-app spec](SPEC-web-app.md#project-structure)):

```text
frontend/src/App.tsx              → Single-canvas shell, routes, minimal utilities row, back/return state
frontend/src/pages/Search.tsx     → Search hero, results, type filter, keyboard navigation
frontend/src/pages/Console.tsx    → SPARQL hero/console, saved-query picker, results, exports
frontend/src/components/ConsoleHistory.tsx   → History trigger and top-layer query-history sidebar
frontend/src/pages/Entity.tsx     → Entity profile in the canvas, contextual Compare/Org Chart actions
frontend/src/pages/Compare.tsx    → Comparison in the canvas, return to source
frontend/src/pages/OrgChart.tsx   → Org chart in the canvas, return to source
frontend/src/pages/Quality.tsx    → Data quality in the canvas, return to source
frontend/src/pages/Directory.tsx  → Deleted
frontend/src/pages/Overview.tsx   → Deleted
frontend/src/components/CommandPalette.tsx   → Deleted (Quick-Jump retired)
frontend/src/components/DemoWalkthrough.tsx  → Deleted
frontend/src/components/ShortcutsModal.tsx   → Deleted
frontend/src/components/useModalFocus.ts     → Deleted if no modal remains
frontend/src/storage.ts           → Keeps theme + console query history only
frontend/src/styles.css           → Refined existing tokens; retired portal/utility styles removed
tests/webapp/                      → Unchanged offline backend tests
```

## Code Style

Use the existing TypeScript and React patterns. No `any` in the TypeScript API layer; keep route parsing, request calls, and SPARQL/HTTP details in `api.ts`, `storage.ts`, and component-local state as today.

```tsx
// frontend/src/App.tsx
type CanvasMode = "search" | "sparql";
// The hero toggle updates the hash between "#/" and "#/console" without executing a query.
```

## Testing Strategy

The frontend still has no approved test runner; do not add one without approval.

- `python -m pytest tests/webapp -v` stays offline and green (backend unchanged).
- `pnpm typecheck` and `pnpm build` must pass.
- Manual browser verification against the local graph with representative data, including loading, empty, error, and high-volume/long-content states for search, entity, compare, org chart, console, and quality.
- Keyboard-only operation, focus order/visibility, theme modes, deep links, legacy hash fallback, and 320 CSS px / 200% zoom; confirm no page-level horizontal scrolling.
- Confirm selecting a saved query loads its template without executing it, and that toggling modes neither executes a query nor loses unsubmitted input.
- Confirm the Console history sidebar opens and closes in the top layer without shifting the canvas, persists queries across reloads, dismisses on `Escape`/backdrop/navigation, and that Run scrolls to the result (with reduced-motion fallback) and exposes Reset prefixes, Copy query, and Share link in the editor bar.
- Confirm the retired utilities are gone (no `Ctrl+K` palette, Demo walkthrough, `?` shortcuts modal, `g` chords, Pin button, or saved/recent chips) and that `/`, `t`, and `Ctrl+Enter` still work; verify `#/org?iri=…` focuses the selected employee's branch and direct `#/org` still shows the full hierarchy.
- Record the verification evidence in a new Verification Record section once implemented; expert inspection is not a claim of WCAG 2.2 AA conformance.

## Boundaries

- **Always:**
  - Preserve the `/api/*` contract, read-only console, CQ1–CQ5 definitions, and backend behavior.
  - Keep every retained capability reachable in the canvas and state every empty/missing data case explicitly.
  - Validate IRI inputs as today; keep the app on `127.0.0.1` and offline tests Oxigraph-free.
  - Keep the existing design tokens/language, theme behavior, keyboard access, 320 px reflow, and visible focus.
  - Update affected docs, `SPEC-web-app.md` pages/links, and stale references when the change ships, and credit generative AI per the policy.
- **Ask first:**
  - Any new dependency, backend/API change, CQ change, or additional route/destination.
  - Restoring or adding any retired utility or destination (Quick-Jump, demo guide, shortcuts modal, pin/recent/saved, Directory, Graph overview), or removing any capability retained by this delta.
  - Changing the hash route names or the one-step return model.
- **Never:**
  - Add a second design system or component library, or import YASGUI/Cytoscape from a CDN.
  - Call Oxigraph `/update`, auto-run a saved query on selection, or write SPARQL results back to the store.
  - Commit `webapp/static/`, generated graphs, real HR data, or PII.
  - Remove a retained feature silently to reduce visual density.

## Success Criteria

1. `#/` is a single centered search hero with minimal utilities chrome and no top destination navigation, no Directory/Overview content, and no lingering portal sections.
2. The hero toggle swaps search and SPARQL console in place, mirrors `#/` ↔ `#/console`, preserves unsubmitted text, and never auto-executes a query.
3. Searching returns grouped results with type filters, keyboard selection, and explicit loading/empty/truncated/error states; selecting a result opens the entity profile in the same canvas with a working back action that restores search state.
4. The entity profile retains all current sections, empty states, copy-IRI, and contextual CQ panels; Compare and Org Chart are reachable contextually from the profile, `#/org?iri=…` focuses the selected employee's branch, and both return via one-step history.
5. Compare, Org Chart, Console, and Data Quality retain their current capabilities (minus retired pin/saved chips); Data Quality is reachable from the plain-text utility link and is not preloaded by the shell.
6. `#/directory`, `#/overview`, Quick-Jump, the Demo walkthrough, the `?` shortcuts modal, `g` chord shortcuts, and pin/recent/saved storage/UI are removed; legacy Directory/Overview hashes land on `#/`; dead components/styles and portal chrome are gone.
7. Existing theme, store status, error/retry states, toasts, reduced motion, keyboard access (`/`, `t`, `Ctrl+Enter`, `Escape`), 320 px layout, and 200% zoom behavior remain intact with no page-level horizontal overflow.
8. `python -m pytest tests/webapp -v`, `pnpm typecheck`, and `pnpm build` pass; no backend contract or dependency pin changes.

## Out of Scope (Deferred)

| Item | Why deferred |
|---|---|
| Stack replacement or meta-framework | Confirmed out of scope for this overhaul; keep React 19 + Vite + TypeScript. |
| New features beyond simplification (natural-language search, dashboards, saved-query editing, auth) | Not part of the confirmed single-canvas simplification; needs its own spec. |
| Directory and Graph overview pages | Intentionally retired with this delta; re-add only if user testing shows a task requires browsing without a query. |
| Backend/API changes or new endpoints | Backend stays as-is; no new data or services. |
| Frontend test runner (Vitest/Playwright) | No new dependency without approval; verification remains build + manual browser checks. |
| i18n, mobile-native layout, production deployment | Existing scope limits remain; responsive to 320 px only. |
| Real HR data, PII, and network-backed tests | Prohibited by project rules. |

## Open Questions

None. The three draft questions were resolved by the user on 2026-12-23:

1. **Secondary utilities:** retired — Quick-Jump palette, demo walkthrough, keyboard-shortcuts reference, `g` chord shortcuts, and pin/recent/saved storage and UI.
2. **Org Chart context:** from an entity, `#/org?iri=<employee-iri>` focuses/expands the selected employee's branch; direct `#/org` shows the full hierarchy.
3. **Quality entry:** plain **Data quality** text link, with no live conforms badge or preload.

## Verification Record (2026-12-23)

Verified against the production build (`pnpm build`) served by FastAPI on `127.0.0.1:8010`, backed by an offline `FakeStore` over `tests/webapp/fixtures/graph.ttl` (including a quality graph fetch); no Docker/Oxigraph container or real HR data was used.

- **Static checks:** `python -m pytest tests/webapp -v` → 161 passed, 8 skipped; `pnpm typecheck` and `pnpm build` pass (31 modules transformed into `webapp/static/`); `git diff --check` is clean.
- **Typography scale (2026-12-23):** all `font-size` declarations in `styles.css` (including the Console history sidebar) and the 13 inline TSX sizes resolve through `--text-2xs`–`--text-2xl`; remaining literals are the three responsive hero clamps and four SVG-coordinate `px` labels. `pnpm typecheck`, `pnpm build`, and the offline suite pass again; a headless Chrome sweep at 320 px and 1440 px across `#/`, `#/console`, entity, compare, org chart, and data quality measured zero page-level horizontal overflow (`scrollWidth === clientWidth`).
- **Console refinement (2026-12-23):** verified against the local dev stack with headless Chrome at 1440×900 and 320×800. The History button (history icon + count) opens a top-layer modal sidebar (`:modal` true, 400×900 right-anchored, 25rem) with no shift of the hero column; it shows the empty state at zero history, lists previewed history items after a run, selecting one replaces the editor content and slides the sidebar back out to the right before closing (dialog remains open with `console-history-slide-out` mid-animation and closes after 180 ms), dismisses the same way on Close, `Escape`, and hash navigation away from `#/console`, and survives a page reload from `localStorage`; Clear history removes the stored key and returns to the empty state. Reset prefixes / Copy query / Share link sit in the editor bar and the old disclosure is absent. Running a query scrolls to the result (`scrollY` 723, result top 59 px with a 51 px header, 720 px scroll tail) with a computed 0.25 s result animation delay; under emulated `prefers-reduced-motion: reduce` the delay is 0 s and the jump is instant. At 320 px the sidebar is 320×800 with zero dialog or page overflow, and all routes remain at zero page-level horizontal overflow.
- **Browser checks:** `#/`, `#/console` (including `?q=` and `?cq=` deep links), `#/entity` (employee, skill, invalid-IRI 400), `#/compare` (direct and opened from Entity), `#/org` (direct, valid employee focus, invalid `iri`), and `#/quality` (direct and from the plain utility link); `#/directory` and `#/overview` normalized to `#/`. Search → Entity → Back restored the query and results; the Search ↔ SPARQL toggle preserved unsubmitted text/results in both modes and focused `#search` / `#sparql`; Console mounted and fetched `/api/queries` only on first activation; selecting `cq5_succession_candidates` loaded the template without running it; `Ctrl+Enter` ran a free-form query and rendered two rows; `#/` loaded only `/api/health` with no quality preload; Pin and saved/recent Compare chips were absent; `/` focused search, `t` cycled theme to Light and persisted, `?` and `Ctrl+K` opened no dialogs, and `g` did not navigate.
- **Overflow and reflow:** a same-origin iframe sweep at 320 CSS px and 640 CSS px (equivalent viewport width for 200% zoom on a 1280 px window) measured `documentElement.scrollWidth === clientWidth` on every route with no page-level horizontal overflow; Compare's wide table scrolled inside its contained wrapper as intended.
- **Retirement sweep:** `rg` over `frontend/src` finds no references to Directory, Overview, Quick-Jump/CommandPalette, DemoWalkthrough, ShortcutsModal, OntologyDiagram, useModalFocus, pin, or recent storage/UI.

**Success criteria:** all eight are met. Criteria 1–2 were verified on `#/` and `#/console` (centered hero, minimal utilities, toggle both ways, hash mirroring, focus, preserved input/results, no auto-run); criteria 3–5 on Search, Entity, Compare, Org Chart (`?iri=` branch focus and invalid fallback), Console deep links, and Quality (plain utility link, no preload); criterion 6 by the retirement sweep and legacy-hash navigation; criterion 7 by the theme, keyboard, and overflow/reflow checks; criterion 8 by the static checks.

**Limitations:** this is expert browser/keyboard inspection, not a claim of WCAG 2.2 AA conformance. Screen-reader testing, real-data/high-volume load checks, and user research/tree testing were not run; headless viewport/device-scale emulation is not identical to browser zoom.

## AI Usage

Generative AI (OpenCode assistant) drafted this delta on 2026-12-23 from the user-confirmed statement of intent, the user's resolutions to its open questions, the course guideline and topic files, the approved web-app and UI-direction specs, and the implemented frontend structure; it also implemented the delta, ran the browser verification above, and refreshed the affected specs and guides. On 2026-12-23 the same assistant added the typography scale tokens above and migrated existing CSS and inline font sizes to them at the user's request. The same assistant also prototyped the Console history placement, folded the approved top-layer sidebar, editor toolbar, and results-scroll styling into production, and removed the throwaway prototype files. The team owns review and approval of the scope and final specification.
