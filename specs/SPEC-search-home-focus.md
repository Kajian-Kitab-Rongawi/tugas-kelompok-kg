# Spec Delta: Focused Search Home

> **Superseded 2026-12-23 by [Spec Delta: Single-Canvas Frontend](SPEC-single-canvas-frontend.md).** Directory and Graph overview were retired; the landing hero now toggles between Search and SPARQL in one canvas. This file is retained for history.

Status: **Approved by the user on 2026-12-21. Superseded 2026-12-23 by [Spec Delta: Single-Canvas Frontend](SPEC-single-canvas-frontend.md); amended 2026-12-23 (history):** CQ1–CQ5 template suggestions were removed from the landing page; see [amendment 2026-12-23](#amendment-2026-12-23).

Related: [web-app spec](SPEC-web-app.md) · [queries spec](SPEC-queries.md) · [web-app guide](../docs/web-app.md).

## Objective

Refocus the web-app landing page on its primary task: searching for HR graph entities. Move overview and directory-browsing content to separate destinations so those capabilities remain available without competing with search.

**Users:** HR staff and managers searching for people and workforce entities; developers and data stewards who use saved competency queries.

**Success:** a visitor can search from the landing page, while still finding directory browsing, graph overview features, and saved-query templates from the application navigation and the SPARQL console.

## Current Behavior

The `#/` page combines entity search and results with graph statistics, the ontology diagram, graph composition, top-skills and top-employers charts, category-based directory browsing, pinned/recent entities, and competency-query links. Saved CQ templates can also be selected from the SPARQL console.

## New Behavior

### Landing page (`#/`)

- Make entity search the primary content and visual focus.
- Keep query results, loading, empty, and error states associated with entity search on this page.
- Do not show the CQ1–CQ5 template list on the landing page; the SPARQL console's saved-query picker is the entry point for those templates.
- Do not show the directory browser, graph statistics, ontology diagram, composition chart, top-skills chart, or top-employers chart on the landing page.
- Do not show the pinned and recently viewed sections on the landing page. Preserve their existing availability in the quick-jump palette.
- Keep the existing entity search behavior and entity-detail destinations unchanged.

### Saved queries

Saved CQ1–CQ5 templates are discovered and loaded in the SPARQL console: its saved-query picker loads the chosen query's raw template into the editor, and `#/console?cq=<query-name>` remains the shareable deep link. The console does not execute a query until the user explicitly selects Run. Entity and Compare keep their contextual CQ links.

### Separate destinations

- **Directory (`#/directory`, proposed):** move the existing entity-category browser here, preserving its category choices and current browse behavior.
- **Graph overview (`#/overview`, proposed):** move graph statistics, composition, ontology diagram, top skills, and top employers here.
- Keep Org Chart, Entity, Compare, SPARQL Console, and Data Quality routes and their behavior unchanged.
- Provide consistent navigation to Search, Directory, Graph overview, Org Chart, SPARQL Console, and Data Quality. Mark the current destination and use the same labels and placement across pages.

### Information architecture proposal

```text
Search
  Entity search
  Search results
Directory
  Employees
  Companies
  Skills
  Projects
  Org units
  Positions
Graph overview
  Graph statistics and composition
  Ontology diagram
  Top skills
  Top employers
Org Chart
SPARQL Console
Data Quality
Contextual destinations:
  Entity detail (from entity links)
  Compare (from existing comparison actions)
```

The user confirmed the Directory and Graph overview labels and routes. The information hierarchy has not been validated with users.

## Design and Interaction Constraints

- Continue the existing cardless editorial visual system and tokens in `frontend/src/styles.css`. Do not introduce a second component or token system as part of this delta.
- Retain the current React/Vite stack, hash-based navigation, theme behavior, keyboard shortcuts, and responsive conventions.
- Keep search-first content usable at 320 CSS px and at 200% zoom without loss of functionality or page-level horizontal scrolling.
- Keep navigation present and consistently located across routes; ensure each destination has a visible text label and current-page state.
- Follow the existing reduced-motion and visible-focus behavior.

## Commands

No new command is required. Use the existing frontend verification:

```sh
pnpm typecheck
pnpm build
```

For browser verification, run the web app with the local graph available and verify the flows below at 320 px and desktop widths.

## Project Structure

Expected frontend ownership:

```text
frontend/src/pages/Search.tsx       → Focused search landing page
frontend/src/pages/Directory.tsx    → Category-based entity browsing
frontend/src/pages/Overview.tsx     → Graph statistics, ontology, and charts
frontend/src/App.tsx                → Hash routes and consistent global navigation
frontend/src/pages/Console.tsx      → Saved-query picker and free-form editor
```

The page names are proposed; implementation may use existing components or extract them where appropriate. Backend code, query files, and API schemas remain unchanged.

## Code Style

Use the existing TypeScript and React patterns. Do not add `any`, duplicate query metadata in the frontend, or auto-run a query during navigation.

## Testing Strategy

The frontend has no test runner in V1. Do not add a dependency for this delta without approval.

- Run `pnpm typecheck` and `pnpm build`.
- Manually verify search, results, empty/error/loading states, and navigation to an entity.
- Verify the console's saved-query picker loads the intended template and does not run until Run is activated.
- Verify Directory and Graph overview retain the content moved off the landing page.
- Verify global navigation, current-page state, keyboard operation, visible focus, and reflow at 320 px and 200% zoom.
- Use a local graph for successful-data verification; separately verify the console's explicit catalogue-unavailable state.
- IA tree testing and usability testing have not yet been run; plans follow.

## IA Validation Plan

**Goal:** Check whether users can locate search, CQ templates, directory categories, and graph overview content in the proposed hierarchy without relying on visual styling.

**Participants:** HR staff/managers and developers/data stewards who represent the intended audiences. Agree the participant count with the team before testing.

**Tasks:**

1. Find a person by name. Correct location: Search → Entity search.
2. Find where to start the query for employees reporting to a manager. Correct location: Console → saved-query picker.
3. Browse the skills in the graph. Correct location: Directory → Skills.
4. Find the top employers and graph composition. Correct location: Graph overview.
5. Find the reporting hierarchy explorer. Correct location: Org Chart.

**Metrics:** success, first click, and directness.

**Pass criteria:** Agree with the team before running the tree test; do not infer a numeric threshold from this spec.

Labels and groupings are hypotheses until this test is run.

## Usability Validation Plan

Run a moderated task-based check with representative HR staff/managers and developer/data-steward users. Agree participant count and pass criteria with the team in advance.

Tasks:

1. Search for a named employee and open the result.
2. Load a saved query from the console's saved-query picker and confirm the intended template is ready in the editor.
3. Run the prepared query only when ready.
4. Locate and use Directory and Graph overview as separate destinations.

This expert-authored spec and its manual checks do not substitute for usability testing.

## Boundaries

- **Always:**
  - Preserve all existing search, query, directory, overview, entity, comparison, org-chart, and data-quality capabilities.
  - Preserve the existing backend routes, API response schemas, CQ definitions, and read-only console behavior.
  - Use the existing query catalogue and keep direct links/shareable hash routes working.
  - Keep offline tests and build behavior unchanged.
- **Ask first:**
  - Adding dependencies, changing backend/API contracts, changing CQ definitions, removing existing features, or replacing the current design system.
  - Changing the proposed route names or materially changing the global navigation model.
- **Never:**
  - Auto-run a CQ solely because a user selected a saved query in the console.
  - Duplicate query definitions in the frontend or make existing features inaccessible.
  - Add real HR data, PII, or generated graph data to fixtures or documentation.

## Success Criteria

1. The `#/` landing page contains only entity search and its related states/results; it does not contain the CQ1–CQ5 template list, the directory browser, graph overview modules, or pinned/recent sections.
2. Existing search queries, result grouping, and entity links behave as before.
3. Every saved query that serves CQ1–CQ5 remains discoverable in the SPARQL console's saved-query picker.
4. Loading a saved query in the console puts the matching template in the editor; no query executes until the user activates Run.
5. Directory browsing remains available at its separate destination with the existing entity categories and behavior.
6. Graph statistics, composition, ontology diagram, top skills, and top employers remain available at a separate Graph overview destination.
7. Navigation remains consistent across destinations and identifies the current page; no destination is available only through the footer.
8. Search and saved-query loading remain keyboard operable, expose visible focus, and reflow at 320 CSS px and 200% zoom without loss of functionality.
9. `pnpm typecheck` and `pnpm build` pass; no backend/API or dependency changes are required.

## Out of Scope (Deferred)

- Changing search ordering, result limits, query semantics, or API response shapes.
- Redesigning the visual system, entity pages, console results, Org Chart, Compare, or Data Quality.
- Adding advanced search filters, personal query editing, dashboards, or additional saved queries.
- Removing the existing quick-jump palette, pinned/recent storage, or keyboard shortcuts.

## Open Questions

- What participant counts and pass criteria should be used for IA and usability validation?

## Amendment 2026-12-23

The user decided to remove the CQ1–CQ5 template list from the landing page: it cluttered the search-first page and duplicated the SPARQL console's saved-query picker, which loads the same catalogue templates. The `#/console?cq=<query-name>` deep link and Entity/Compare contextual CQ links are unchanged. The affected sections, validation plans, and success criteria above are updated in place; the removal also drops the now-unused CQ shortcut styles from `frontend/src/styles.css`.

## AI Usage

Generative AI assisted in drafting this delta from the confirmed user intent, the implemented frontend, and the approved web-app and queries specifications. The team owns review and approval of the scope and final specification. Generative AI (Command Code) drafted the 2026-12-23 amendment and its implementation.
