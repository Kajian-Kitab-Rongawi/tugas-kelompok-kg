# Implementation Plan: Single-Canvas Frontend

Status: **Complete — 2026-12-23.** See the [Spec Delta: Single-Canvas Frontend](../../../specs/SPEC-single-canvas-frontend.md) and the [todo](todo-single-canvas-frontend.md).

Source spec: [`specs/SPEC-single-canvas-frontend.md`](../../../specs/SPEC-single-canvas-frontend.md) (approved 2026-12-23)

## Overview

Replace the eight-destination editorial portal with one single-canvas React surface: a large centered entity-search hero with a two-state Search ↔ SPARQL toggle, results and entity profiles in the same canvas, contextual Compare/Org Chart/Quality destinations, and the existing design tokens refined rather than replaced. Directory, Graph overview, top navigation, breadcrumbs, Quick-Jump, demo walkthrough, shortcuts modal, `g` chords, and pin/recent/saved utilities are retired. The FastAPI backend, `/api/*` contract, CQ1–CQ5 definitions, dependency pins, and offline tests remain unchanged.

## Architecture Decisions

- **Hash routes stay; unknown/legacy hashes fall back to `#/`:** keep `#/`, `#/console` (`?q=`, `?cq=`), `#/entity?iri=…`, `#/compare?a=…&b=…`, `#/org` (new optional `?iri=…`), and `#/quality`. No router dependency is added.
- **Hero state survives route changes:** keep the Search/Console hero workspace mounted but hidden when another canvas state is active (lazy-mount Console on first SPARQL activation to avoid fetching `/api/queries` on initial `#/` load). The toggle mirrors `#/` ↔ `#/console`, moves focus to the active input, and never runs a query.
- **One-step back uses in-app previous hash:** `App` records the previous hash on in-app hash changes; pages receive the return target, and direct deep links with no in-app history fall back to `#/`. Existing contextual return behavior for Entity/Compare is generalized instead of duplicated per page.
- **Org Chart branch focus uses existing data:** `#/org?iri=<employee-iri>` derives the ancestor path from `fetchOrgEdges()`, expands ancestors plus the selected employee (so direct reports are visible), highlights and scrolls/focuses it; unknown/non-employee `iri` falls back to the full hierarchy.
- **Retirements are sequenced by dependency:** retire App imports first, then delete retired components/pages, then strip pinned/recent storage from Entity/Compare, then remove dead API/icon helpers; every task ends with a clean typecheck/build.
- **Design system refinement stays in-house:** edit the existing tokens and rules in `frontend/src/styles.css`; no component library, CSS framework, router, or test runner is added. Dead portal/utility CSS is pruned in a dedicated pass after visual refinement.

## Task List

Detailed acceptance criteria and verification live in [`todo-single-canvas-frontend.md`](todo-single-canvas-frontend.md) (local ignored checklist). Ordered tasks:

### Phase 1: Single-canvas shell and hero

- [x] Task 1: Single-canvas App shell and route model
- [x] Task 2: Search/SPARQL hero toggle with state preservation

### Checkpoint: Shell and hero
- [x] `pnpm typecheck` and `pnpm build` pass
- [x] `#/` and `#/console` toggle works both ways, deep links work, no auto-run, no top nav/modals
- [x] Review with human before continuing

### Phase 2: Contextual destinations and retirements

- [x] Task 3: Org Chart branch focus and Entity contextual action
- [x] Task 4: Delete retired pages/components
- [x] Task 5: Retire pin/recent/saved storage and UI
- [x] Task 6: Remove dead API helpers and unused icons

### Checkpoint: Contextual flows and retirements
- [x] `python -m pytest tests/webapp -v`, `pnpm typecheck`, `pnpm build` pass
- [x] Search → Entity → Compare → Entity, Entity → Org Chart (`?iri` focus), Quality from utility link, Console deep links all work in one canvas
- [x] Retired utilities/routes return Search hero and leave no imports in `frontend/src`

### Phase 3: Design refinement and cleanup

- [x] Task 7: Refine design tokens, shell, hero, and canvas states
- [x] Task 8: Prune dead portal/utility CSS and verify no orphaned styles

### Checkpoint: Design and cleanup
- [x] Typecheck/build clean; all canvas states usable at 320 CSS px and 200% zoom with no page-level horizontal scroll
- [x] Theme Auto/Light/Dark, keyboard focus, loading/empty/error states verified manually
- [x] No references to retired components/routes remain in source

### Phase 4: Documentation and final verification

- [x] Task 9: Update spec status, links, and capability map
- [x] Task 10: Refresh README, web-app guide, architecture, and C4 diagrams
- [x] Task 11: Final verification record, code review, and freshness sweep

### Checkpoint: Complete
- [x] Every success criterion in `SPEC-single-canvas-frontend.md` is verified and recorded
- [x] Offline tests and frontend build pass; no backend/dependency diff
- [x] `git diff --check` clean; docs/spec links refreshed
- [x] Ready for human review; do not commit unless explicitly asked

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Hero state lost when toggling or returning from Entity | High | Keep hero workspace mounted and hidden; lazy-mount Console on first use; manually test toggle deep links and Entity → Back restoring search text/results. |
| Retired components still imported after storage/API cleanup | Med | Delete in dependency order (retired components → storage consumers → dead helpers) and run `pnpm typecheck` after each task. |
| Org Chart path expansion fails on multiple roots, cycles, or non-employee IRIs | Med | Build parent/path map from the already cycle-guarded forest, expand only path + selected employee, fall back to full tree on unknown/non-employee `iri`. |
| Pruning `styles.css` removes selectors still used by retained pages | Med | Prune only classes tied to deleted components/routes after a repo-wide class-name grep; verify every retained canvas state visually at desktop/320/200% in three themes. |
| Previous-hash back returns to wrong state after direct deep links or toggling | Med | Track previous hash only on in-app hash changes; fallback to `#/` when null; verify Entity/Compare/Org/Quality from search, console, entity, and direct links. |
| Docs/C4 diagrams drift after retiring views and utilities | Low | Update `docs/architecture.dsl` and regenerate `docs/c4/README.md` with `docs/c4/export.sh` when Structurizr CLI is available; otherwise record the environment limitation in the spec verification record. |

## Open Questions

None. All spec open questions were resolved by the user on 2026-12-23 (retire secondary utilities, focus selected employee branch in Org Chart, plain-text Data Quality link).

## AI Usage

Generative AI (OpenCode assistant) drafted this plan on 2026-12-23 from the approved single-canvas spec and the current React/FastAPI implementation; implementation, verification, and documentation refresh followed the same day. The user/team owns review and approval.
