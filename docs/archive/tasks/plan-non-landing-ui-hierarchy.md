# Implementation Plan: Non-Landing UI Hierarchy

Source spec: [Spec Delta: Non-Landing UI Hierarchy](../../../specs/SPEC-non-landing-ui-hierarchy.md)

## Overview

Reduce competing visual emphasis across the seven non-landing destinations while preserving every existing capability and the approved Search page direction. This is a frontend-only change in the existing `web-app` module. No API, query, backend, or dependency changes are planned.

## Architecture Decisions

- Reuse the existing in-house design tokens and components; do not add a design system or dependency.
- Treat the shared shell as the foundation, then implement page-specific hierarchy changes in focused route slices.
- Keep all content and controls available. Use grouping or disclosure only after the open UX decisions are resolved and the behavior is verified.
- Preserve the Directory experience unless validation identifies a specific issue; include it in regression checks.
- Leave Search page content and CQ flow unchanged. Any shared-shell changes must be checked on Search for regressions.
- User-approved decisions (2026-12-21): group Help/Shortcuts while keeping Quick-Jump, Theme, and store status visible; compact Org Chart metrics; collapse secondary Entity sections; keep Overview charts collapsible but expanded by default; keep the Quality chart collapsible but collapsed by default; use one-step return history (Compare returns to its source; Entity may return to Compare after that); keep the Console dropdown and remove duplicate query cards.
- Entity grouping approved (2026-12-21): identity banner, actions, counts, facet index, Career, and Skills remain visible; Projects, Organization (unit/reporting), Neighbourhood, and contextual CQ insights collapse. Facet links open their target section.
- Inspect overlapping diffs in the dirty worktree before implementation; preserve pre-existing changes and do not alter PR #20.
- Use `tasks/todo.md` as the local, ignored checklist defined by project convention; this plan remains the reviewable implementation plan.

## Task List

### Phase 1: Resolve decisions and establish shared hierarchy

#### Task 1: Resolve UX decisions (complete)

**Description:** Agree the initial visibility of Entity sections, the navigation treatment of contextual routes, Compare's return behavior, which global utilities remain directly visible, whether Console selection controls are redundant, and the relative priority of summary charts/panels. Record decisions in the delta spec before implementation.

**Acceptance criteria:**
- [x] Each implementation choice affecting behavior or information hierarchy has an explicit answer or is explicitly deferred from this implementation.
- [x] The spec records the approved decisions and remains the source of truth before code changes begin.
- [x] No decision removes a capability or changes backend/API behavior.

**Verification:**
- [x] User approved the spec and selected the implementation defaults on 2026-12-21.

**Dependencies:** None. Completed before this plan's implementation phase.

**Files touched:** `specs/SPEC-non-landing-ui-hierarchy.md`.

**Estimated scope:** Small (complete).

#### Task 2: Clarify shared navigation and contextual wayfinding

**Status:** Complete; browser and keyboard verification recorded 2026-12-22.

**Description:** Implement the approved hierarchy for global destinations, grouped Help/Shortcuts, current-location feedback, and contextual Entity/Compare navigation. Keep Quick-Jump, Theme, and store status visible; preserve Search content and CQ flow.

**Acceptance criteria:**
- [x] All destinations and utilities remain reachable with clear labels and current-location feedback.
- [x] Entity and Compare have the approved return behavior.
- [x] Shared navigation remains consistent and does not displace Search's approved content hierarchy.

**Verification:**
- [x] `pnpm typecheck` and `pnpm build`.
- [x] Browser-check main-route navigation/current location, Search content, Help keyboard toggle, and contextual Compare-to-Entity navigation.
- [x] Keyboard-check navigation order, visible focus, and focus visibility at 320 CSS px and 200% zoom equivalent (headless Chromium viewport/DSF emulation).
- [x] Fixed Help menu 320px clipping/focus return to summary and sticky-header focus scrolling; contextual return verified across Directory, Entity, Compare, and direct loads.

**Browser note:** Validation ran against the local UI/API/Oxigraph stack; results are recorded in the spec's Verification Record (2026-12-22). Real assistive-technology and user-testing checks remain out of scope/limitations.

**Dependencies:** Task 1.

**Files likely touched:** `frontend/src/App.tsx`, `frontend/src/styles.css`, and only shared navigation components if required.

**Estimated scope:** Medium.

### Checkpoint: Shared shell

- [x] Shared navigation behavior is approved and works across all routes.
- [x] Search content and CQ flow remain unchanged.
- [x] Type-check and build pass.
- [x] Review before continuing to route-specific hierarchy changes.

### Phase 2: Route-specific hierarchy

#### Task 3: Refine Graph overview and Org Chart hierarchy

**Status:** Complete; browser/keyboard/reflow checks recorded 2026-12-22.

**Description:** Make overview-at-a-glance information primary, allow secondary charts to collapse while expanded by default, and compact Org Chart metrics while retaining all diagrams, distributions, tree behavior, and controls.

**Acceptance criteria:**
- [x] Overview retains all statistics, links, composition, ontology, and top-distribution content with a clear primary/secondary grouping.
- [x] Org Chart retains its current initial tree state, filtering, branch controls, and global expand/collapse actions.
- [x] Directory remains unchanged unless an evidenced issue is separately approved.

**Verification:**
- [x] `pnpm typecheck` and `pnpm build`.
- [x] Browser-check overview links/charts and Org Chart filter/expand behavior with representative data.
- [x] Confirm Overview charts start expanded and can still be collapsed.
- [x] Check narrow and zoomed layouts (320px and 200% zoom equivalent, including Overview graph keyboard focus not obscured).

**Dependencies:** Tasks 1 and 2.

**Files likely touched:** `frontend/src/pages/Overview.tsx`, `frontend/src/pages/OrgChart.tsx`, `frontend/src/styles.css`.

**Estimated scope:** Medium.

#### Task 4: Refine Entity profile hierarchy

**Status:** Complete; browser/keyboard/reflow checks recorded 2026-12-22.

**Description:** Keep the profile banner, actions, counts, facet index, Career, and Skills visible. Place Projects, Organization (unit/reporting), Neighbourhood, and contextual CQ insights behind labeled disclosures; facet links open their target section. Align or remove the hard-coded page-level return link when the shell provides an equivalent contextual path.

**Acceptance criteria:**
- [x] Identity and key facts have the approved priority.
- [x] Career, skills, projects, organizational unit, reporting, neighbourhood, actions, and contextual queries remain available.
- [x] Facet links open the corresponding section when it is collapsed.
- [x] Page-level return navigation agrees with the shell's contextual path and does not send Directory-origin users to Search.
- [x] Any disclosures have clear accessible names/states and do not make a primary task harder to complete.

**Verification:**
- [x] `pnpm typecheck` and `pnpm build`.
- [x] Browser-check employee and company profiles, disclosures, facet links, empty states, actions, and contextual links.
- [x] Keyboard-check all disclosures and verify at 320 CSS px and 200% zoom equivalent for employee/company/position/skill and long synthetic profiles.
- [x] Fixed Career/Skills facet focus targets, made absent Wikidata facet non-interactive, and removed duplicate error-page Search return.

**Dependencies:** Tasks 1 and 2.

**Files likely touched:** `frontend/src/pages/Entity.tsx`, `frontend/src/styles.css`.

**Estimated scope:** Medium.

#### Task 5: Refine Compare summary and detail grouping

**Status:** Complete; browser/keyboard/reflow checks recorded 2026-12-22.

**Description:** Lead with approved summary information and organize all comparison results by topic, preserving both comparison pairings and all analyses. Compare returns to its immediate source route; the shell uses one-step navigation history. Align or remove the hard-coded page-level return link when the shell provides an equivalent contextual path.

**Acceptance criteria:**
- [x] Summary and detailed results follow the approved hierarchy.
- [x] Skills, projects, employers, contexts, skill-gap, reporting-path, and employment-overlap results remain available when applicable.
- [x] Return navigation matches the decision recorded in the spec.
- [x] The page-level return action does not send users to Search when their entry context was Directory or Entity.

**Verification:**
- [x] `pnpm typecheck` and `pnpm build`.
- [x] Browser-check employee/employee and employee/position comparisons and return navigation.
- [x] Check narrow and zoomed layouts; verified loading/error states and reset when both IRIs clear; removed duplicate error-page Search return.

**Dependencies:** Tasks 1 and 2.

**Files likely touched:** `frontend/src/pages/Compare.tsx`, `frontend/src/styles.css`.

**Estimated scope:** Medium.

#### Task 6: Refine Console controls and results hierarchy

**Status:** Complete; browser/keyboard/reflow checks recorded 2026-12-22.

**Description:** Make query execution and results primary, retain the saved-query dropdown as the single selector, and remove duplicate query cards without reducing saved-query or free-form capabilities.

**Acceptance criteria:**
- [x] All saved queries, inputs, free-form editing, history, sharing, and exports remain available.
- [x] Queries run only after explicit user action; the console remains read-only.
- [x] Results remain usable and legible with long outputs.

**Verification:**
- [x] `pnpm typecheck` and `pnpm build`.
- [x] Browser-check saved and free-form modes, selection/input behavior, run, errors, history, and exports.
- [x] Keyboard-check disclosure and inspect long results at desktop width.
- [x] Inspect narrow and zoomed layouts, including 200-row long results, 400 error, and empty results at 1280 and 320 (synthetic via interception).

**Dependencies:** Tasks 1 and 2.

**Files likely touched:** `frontend/src/pages/Console.tsx`, `frontend/src/styles.css`.

**Estimated scope:** Medium.

#### Task 7: Refine Data Quality hierarchy

**Status:** Complete; browser/keyboard/reflow checks recorded 2026-12-22.

**Description:** Align filters with findings, prioritize validation status and results, and allow the shape chart to collapse, starting collapsed, while preserving its navigation behavior.

**Acceptance criteria:**
- [x] Status, counts, filters, findings, shape breakdown, and demo violations remain available.
- [x] Shape selection continues to filter findings.
- [x] Empty state remains understandable; loading/error states retain existing behavior.

**Verification:**
- [x] `pnpm typecheck` and `pnpm build`.
- [x] Browser-check clean, demo, filtered, and filtered-empty findings states.
- [x] Browser-check a high-volume findings set (120 findings across 15 shapes via interception; chart starts collapsed, keyboard open, click-to-filter, internal table scroll at 320px).
- [x] Check narrow and zoomed layouts.

**Dependencies:** Tasks 1 and 2.

**Files likely touched:** `frontend/src/pages/Quality.tsx`, `frontend/src/styles.css`.

**Estimated scope:** Medium.

### Checkpoint: Route slices

- [x] Every scoped page retains its full capability set.
- [x] No page-specific change conflicts with shared navigation or Search.
- [x] Type-check and build pass.
- [x] Review open accessibility and discoverability questions before final integration.

### Phase 3: Cross-route validation and documentation

#### Task 8: Complete cross-route UX/accessibility validation and refresh docs

**Status:** Complete for implementation-level browser/keyboard/AX-tree validation; real assistive-technology and user/tree testing remain documented limitations.

**Description:** Validate the implemented hierarchy across all seven scoped routes and shared shell, record manual findings, and update route/UI documentation only where it has become stale.

**Acceptance criteria:**
- [x] Directory is verified unchanged or any proposed change has separate approval.
- [x] All seven destinations and Search regression checks pass.
- [x] Relevant WCAG 2.2 AA checks, including keyboard, focus, reflow, target size, names/states, and status messages, are recorded without claiming conformance from automated checks alone.
- [x] User-testing/tree-testing results or explicit remaining limitations are documented.
- [x] `docs/web-app.md` and other directly affected docs accurately describe the resulting routes and interactions.

**Verification:**
- [x] `pnpm typecheck && pnpm build`.
- [x] Complete the manual checks in the spec with representative data and a running browser (recorded in spec Verification Record, 2026-12-22).
- [x] `git diff --check`.
- [x] Review all updated docs and generated outputs for freshness.

**Dependencies:** Tasks 2–7.

**Files likely touched:** `docs/web-app.md` and only docs proven stale by the final behavior.

**Estimated scope:** Medium.

### Checkpoint: Complete

- [x] All spec success criteria are met for implementation-level validation; real AT and user validation remain open limitations.
- [x] No unreviewed severity 3 or 4 UX findings remain from browser/keyboard/AX-tree validation.
- [x] Manual browser/accessibility results and user-validation limits are recorded.
- [x] Documentation is current and the change is committed; this plan is archived under `docs/archive/tasks/`.

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Current audit is source-based; runtime density may differ | Proposed hierarchy may not address real friction | Verify with a running browser, representative graph data, and task-based user sessions before finalizing |
| Progressive disclosure hides information users need | Reduced discoverability or added task steps | Resolve priorities first; test primary and secondary tasks with representative users |
| Shared-shell changes regress the approved landing page | Search focus/navigation state could be disrupted | Include Search regression checks while preserving its approved content and CQ flow |
| Multiple page tasks edit shared styles | Visual drift or conflicting edits | Implement sequentially, reuse existing tokens, and validate after each route slice |
| Worktree already contains unrelated dirty changes | Accidental overwrites or misleading validation | Inspect diffs before implementation; touch only approved files and do not clean unrelated artifacts |
| Existing web-app portal redesign delta is pending review | UX plan could build on an unsettled base implementation | Resolve the spec's open question about PR #20 / the base delta before implementation |
| No frontend test runner exists | Some interaction regressions may escape automated checks | Do not add test dependencies without approval; use typecheck/build plus focused browser and keyboard verification |

## Open Questions

- Agree participants and pass criteria for IA/usability testing before running those tests.

## AI Usage

Generative AI assisted with drafting this plan, implementing the hierarchy changes, and running/recording browser validation. The project team owns review and approval decisions.
