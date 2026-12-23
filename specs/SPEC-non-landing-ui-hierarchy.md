# Spec Delta: Non-Landing UI Hierarchy

> **Superseded 2026-12-23 by [Spec Delta: Single-Canvas Frontend](SPEC-single-canvas-frontend.md).** The seven non-landing destinations, shared Help/Shortcuts chrome, Quick-Jump, and context strip were retired in favor of one canvas with minimal utilities. This file is retained for history.

Status: **Implemented and browser-validated on 2026-12-22; superseded 2026-12-23 by [Spec Delta: Single-Canvas Frontend](SPEC-single-canvas-frontend.md); human review/commit pending (superseded).** Approved by the user on 2026-12-21; UX defaults recorded 2026-12-21; see [approved decisions](#approved-ux-decisions) and [verification record](#verification-record-2026-12-22).

Related: [web-app spec](SPEC-web-app.md) · [focused search home spec](SPEC-search-home-focus.md) · [web-app guide](../docs/web-app.md) · [archived plan](../docs/archive/tasks/plan-non-landing-ui-hierarchy.md).

## Objective

Reduce visual and cognitive competition across the web app's seven non-landing destinations without removing capabilities or changing their data, routes, APIs, or backend behavior.

**Users:** HR staff and managers exploring the graph, profiles, organizational structure, and comparisons; developers and data stewards using SPARQL and data-quality views.

**Success:** users can identify each destination's primary task and find its secondary information and controls without losing access to any existing feature.

This is one presentation-hierarchy delta within the existing `web-app` module. It does not create a new module or alter the approved Search landing-page direction.

## Current Behavior

The current frontend exposes these non-landing destinations:

| Route | Current content |
|---|---|
| `#/directory` | Category filters and entity results |
| `#/overview` | Graph statistics, composition, ontology diagram, top skills and employers |
| `#/org` | Reporting hierarchy, summary metrics, filtering, and expand/collapse controls |
| `#/entity?iri=…` | Entity profile, career, skills, projects, reporting relationships, neighbourhood, actions, and contextual queries |
| `#/compare?a=…&b=…` | Summary metrics and detailed shared/unique, skill-gap, reporting-path, and employment-overlap comparisons |
| `#/console` | Saved queries, free-form SPARQL, editor tools, history, results, and exports |
| `#/quality` | Validation status, filters, summary metrics, shape breakdown, and findings |

The shared shell provides global destinations and utilities, breadcrumbs, shortcut hints, help/shortcut dialogs, and store status. The checked-out interface uses the project's in-house tokens and cardless editorial visual language.

The audit was source-based. Rendered density, real-data behavior, and assistive-technology behavior have not been verified in a running browser.

## Proposed New Behavior

1. **Shared shell and wayfinding**
   - Clarify the visual hierarchy between primary destinations and contextual destinations/actions.
   - Group Help and Shortcuts together while keeping Quick-Jump, Theme, and store status directly visible.
   - Reduce repeated prompts while preserving access to all current destinations and utilities.
   - Make the current location understandable on every destination and provide a clear return path from contextual Entity and Compare routes.
   - Apply shared-shell changes consistently, including on Search where needed, without changing Search content or its search-first hierarchy.

2. **Directory**
   - Preserve the existing compact category-browse and results experience.
   - Do not add decluttering changes unless implementation evidence or user testing identifies a specific issue.

3. **Graph overview**
   - Make the graph-at-a-glance information visually primary.
   - Keep statistics and the ontology diagram visible; allow the composition and top-distribution charts to collapse, expanded by default, while retaining every statistic, link, diagram, and chart.

4. **Org Chart**
   - Compact the four summary metrics into a lower-emphasis summary row above the hierarchy explorer.
   - Preserve current tree, initial expansion behavior, filtering, per-branch controls, and global expand/collapse controls.

5. **Entity**
   - Establish a clear profile-first hierarchy for identity and key facts.
   - Keep the identity banner, actions, summary counts, and facet index visible. Keep Career and Skills expanded.
   - Collapse Projects, an Organization group (Organisational unit and Reporting Hierarchy), Neighbourhood, and contextual CQ insights behind clearly labeled, accessible disclosures.
   - Facet-index links must open the corresponding collapsed section and move the user to its content.
   - Retain all profile data, actions, links, and empty states. Validate the approved grouping across representative entity types.
   - The shell return link follows the immediately previous route. Ensure any page-level return link agrees with that one-step history path; remove a duplicate only when the shell provides the equivalent path.

6. **Compare**
   - Lead with comparison summary metrics and group detailed results by comparison topic.
   - Retain all current comparison modes, metrics, and detailed results.
   - Return to the route from which Compare was opened. The shell's return link follows immediate navigation history; after returning from Compare to Entity, Entity may link back to Compare.
   - Ensure the page-level return action does not override the context-aware shell return path; remove it only if the shell provides the equivalent path.

7. **SPARQL Console**
   - Make query execution and results the primary visual focus.
   - Group less-frequent editor utilities and history as secondary controls; make the visual result summary optional if that reduces competition.
   - Keep the saved-query dropdown as the single query selector and remove the duplicate query cards; retain all saved queries, inputs, free-form editing, history, and export actions.

8. **Data Quality**
   - Keep validation status and findings easy to scan.
   - Group filters with the results and allow the shape-breakdown chart to collapse, collapsed by default, preserving its click-to-filter behavior and demo violations.

These decisions were confirmed by the user on 2026-12-21. Final section grouping and responsive presentation must still be checked in the implementation; no content or capability may be removed.

## Approved UX Decisions

- Group Help and Shortcuts; keep Quick-Jump, Theme, and store status directly visible.
- Keep the Entity identity banner, actions, counts, and facet index visible; keep Career and Skills expanded; collapse Projects, Organization (unit and reporting), Neighbourhood, and contextual CQ insights behind labeled disclosures. Facet links open their target section.
- Use one-step navigation history for the shell return link; Compare returns to its source route, and after Compare → Entity, Entity may return to Compare. Existing page-level returns must agree with the shell path or be removed only when duplicated.
- Keep the Console's saved-query dropdown as the single selector; remove the duplicate query cards.
- Keep Overview statistics and the ontology diagram visible; allow its composition and top-distribution charts to collapse, expanded by default.
- Allow the Quality shape-breakdown chart to collapse, collapsed by default.
- Compact Org Chart metrics into a lower-emphasis summary row.
- Proceed on the current branch after checking overlapping diffs; preserve existing dirty work and do not alter PR #20.

## Design and Interaction Constraints

- Continue the existing in-house design tokens and cardless editorial visual language in `frontend/src/styles.css`; do not introduce a second design system or new dependency.
- Preserve all routes, data, API contracts, query definitions, export formats, filtering, keyboard shortcuts, error/retry states, and existing user capabilities.
- Do not change the Search page's content or approved information architecture. Shared-shell consistency changes may apply there but must not displace its search-first purpose.
- Keep all functionality available at 320 CSS px and 200% zoom, with visible keyboard focus and no page-level horizontal scrolling.
- Prefer progressive disclosure only when its impact on discoverability and task completion is verified; do not make a feature inaccessible merely to reduce initial visual density.
- Follow WCAG 2.2 Level AA as the review target. Source inspection alone does not establish conformance.

## Testing Strategy

No new dependency or frontend test runner is approved by this delta. Reuse:

```sh
pnpm typecheck
pnpm build
```

Once implementation is separately approved:

- Manually verify all seven scoped routes with representative data, including long Entity profiles, both Compare pairings, a large Org Chart, high-volume Quality results, and long Console results.
- Verify loading, empty, and error states, theme modes, and return navigation.
- Test keyboard-only operation, focus order and visibility, focus not obscured, control names/states, and screen-reader announcements for any new disclosure controls.
- Test at 320 CSS px and 200% zoom; inspect table overflow and target sizes.
- Perform task-based usability checks with representative HR staff/managers and developers/data stewards. Agree participants and pass criteria with the team before testing.
- If labels, destination grouping, or navigation hierarchy change, tree-test the text-only structure. Agree participant count and pass criteria before testing.

Automated checks and expert inspection are not substitutes for browser verification, assistive-technology testing, or user research. Do not claim WCAG conformance without evaluating the applicable criteria.

## Success Criteria

1. All seven scoped destinations have an identifiable primary purpose and a clear visual hierarchy between primary and secondary information.
2. Every existing capability, route, result, filter, action, saved query, and export remains available; no backend/API/query behavior changes.
3. Directory remains a compact category-browsing experience unless testing supports a specific change.
4. Entity, Overview, Org Chart, Compare, Console, and Quality retain all information and controls; collapsible content is clearly labeled, keyboard operable, and its state is exposed to assistive technology.
5. Shared navigation groups Help/Shortcuts, keeps Quick-Jump/Theme/store status visible, and communicates current location; Compare preserves entry context.
6. Search remains search-first; no landing-page content or direction is revisited.
7. The interface remains operable by keyboard and usable at 320 CSS px and 200% zoom; no scoped task is blocked by newly introduced disclosure or navigation behavior.
8. `pnpm typecheck` and `pnpm build` pass, and the manual browser and user-validation checks above are recorded before the change is considered complete.

## Verification Record (2026-12-22)

Validation ran against the local dev stack (`localhost:5173`, FastAPI `127.0.0.1:8000`, Oxigraph `localhost:7878`) with a temporary Playwright/Chromium harness outside the repository; no dependencies or test runner were added.

- **Static checks:** `pnpm typecheck` and `pnpm build` pass; `git diff --check` is clean.
- **Layout/focus/heading/AX sweep:** 11 route states (Search, Directory, Graph overview, Org Chart, employee/company/position Entity, employee/employee and employee/position Compare, Console, Quality) at 1280×900, 320×720, and 640×450 at 2× device scale factor (headless 200% zoom equivalent). No page-level horizontal overflow, no missing visible focus ring, no heading-level jumps, and no focused control off-screen or obscured by sticky shell chrome.
- **Theme modes:** Light, Dark, and Auto across all eight route destinations at 320 and 1280 reported no page-level horizontal overflow.
- **Interaction checks (95 assertions):** Search query/result, CQ suggestions, and keyboard `Enter` to Entity; Directory six category controls and results; shared Help menu keyboard toggle, `?` and `Ctrl+K` dialogs, focus trap, Escape close, and focus restore; contextual returns across Directory → Entity, Entity → Compare, Compare → Entity → Compare, and swap; Entity facet links open collapsed disclosures and move focus to their targets (Projects/Organization summaries, Career/Skills headings); Overview charts expanded by default and collapsible by Space/Enter; Org Chart four-item metric description list and live filter; Company/Position/Skill profiles, contextual CQ2/CQ5, and empty states; Compare summary, topic groups, both pairings, and headings; Console single saved-query dropdown with 6 queries, explicit run, free-form editor, tools/history disclosure, history, exports, and `Ctrl+Enter`; Quality clean/demo states, collapsed shape chart by default, keyboard open, shape click-to-filter, severity filter, and filtered-empty state.
- **Loading/empty/error and high-volume/long-content states (synthetic responses via request interception):** Entity loading, 503, retry, and recovery; Compare loading, 503, and loading reset when both IRIs clear; Search empty and 503; Org Chart loading, empty, and 503; Console 200-row results, 400 error, and 0-row results at 1280 and 320; long Entity profile (18 employments, 35 skills, 35 projects, 35 reports/chain) at 1280 and 320 with disclosures opened by keyboard; high-volume Quality (120 findings across 15 shapes) at 320 with the shape chart collapsed by default, keyboard open, and internal table scrolling. No page-level horizontal overflow in these states.
- **Defects fixed during validation:** Career/Skills facet focus targets; Help menu clipping at 320px and focus return to the Help summary when launching dialogs; sticky-header focus scrolling (`scroll-padding-top`); absent-Wikidata facet made non-interactive; duplicate hardcoded error-page Search returns removed from Entity/Compare; Compare loading reset on cleared pair.
- **Remaining limitations:** This is expert browser/keyboard/AX-tree inspection, not a claim of WCAG 2.2 AA conformance. Real assistive-technology testing (screen readers), task-based usability testing, and tree testing were not performed; participant counts and pass criteria remain open. High-volume/long-content checks used synthetic intercepted responses because the demo store is small. Headless viewport/device-scale emulation is not identical to browser zoom. Several pre-existing inline links and controls (for example timeline links and the Quality demo checkbox) remain below 24 CSS px in one dimension; newly introduced disclosure summaries and Org toggle targets were raised to roughly 24px, but a full legacy target-size pass was not undertaken. Only a pre-existing missing `/favicon.ico` request logs a 404.

**Amended 2026-12-23:** the Search CQ1–CQ5 suggestion list and Clear chip were removed per the [focused search home amendment](SPEC-search-home-focus.md#amendment-2026-12-23); the Search CQ-suggestion assertion in the 2026-12-22 record above predates that removal.

## Boundaries

- **Always:**
  - Preserve all current user-facing capabilities and backend/API behavior.
  - Keep the existing in-house design system and project dependency set.
  - Validate discoverability and accessibility of any new grouping or disclosure.
  - Keep the focused Search landing-page direction unchanged.
- **Ask first:**
  - Deciding which Entity or other page sections are collapsed by default.
  - Changing the global navigation model or contextual destination placement.
  - Changing Compare's return destination or context-retention behavior.
  - Removing a duplicate control, if its distinct use is not established.
  - Adding dependencies, changing API contracts, or altering saved-query behavior.
- **Never:**
  - Remove data, routes, actions, filters, query options, or exports solely to reduce visual density.
  - Make features available only through hover, color, or an inaccessible control.
  - Change the Search landing page's approved content direction or CQ selection behavior.

## Out of Scope (Deferred)

| Item | Why deferred |
|---|---|
| Search landing-page content or information architecture | Its direction is approved and is explicitly outside this delta. |
| New capabilities, data, API routes, query definitions, or backend changes | The proposal is limited to presentation hierarchy. |
| Replacing the in-house design system | No evidence in the audit justifies a system replacement. |
| User research execution and numeric pass thresholds | Requires team agreement on participants and criteria before testing. |

## Open Questions

1. What participant counts and pass criteria should be agreed for usability and IA validation?

## Implementation Preconditions (completed)

- The user approved proceeding on the current branch; overlapping diffs in the dirty worktree were inspected and pre-existing changes preserved.
- The 2026-12-20 frontend portal redesign delta and PR #20 were checked for conflicts; this delta did not alter that PR's disposition.

## AI Usage

Generative AI assisted with the source-based UX audit, drafting this specification delta, implementing the UI hierarchy changes, and running the browser-based validation. The project team owns review and approval of its scope and decisions.
