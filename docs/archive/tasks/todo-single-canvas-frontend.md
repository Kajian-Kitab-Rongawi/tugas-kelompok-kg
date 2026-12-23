# TODO: Single-Canvas Frontend

Status: **Complete — 2026-12-23.** Implementation and verification recorded in [`SPEC-single-canvas-frontend.md`](../../../specs/SPEC-single-canvas-frontend.md#verification-record-2026-12-23).

Source spec: [`specs/SPEC-single-canvas-frontend.md`](../../../specs/SPEC-single-canvas-frontend.md) (approved 2026-12-23)
Plan: [`plan-single-canvas-frontend.md`](plan-single-canvas-frontend.md)

## Task 1: Single-canvas App shell and route model

**Description:** Rebuild `App.tsx` around one canvas: remove the top destination nav, context/breadcrumb strip, scroll/route progress, back-to-top button, Help menu, and modal state; render the compact utilities row (wordmark → `#/`, theme control, store status, plain `Data quality` link); parse the new route model (`#/`, `#/console`, `#/entity`, `#/compare`, `#/org?iri=`, `#/quality`, unknown/legacy → Search); track in-app previous hash for one-step back/return.

**Acceptance criteria:**
- [x] `NAV`, topbar destination links, context strip, route/scroll progress, back-to-top, Help/modal state, `g` chords, `?`, and `Ctrl+K` handling are removed from `App.tsx`.
- [x] Utilities row shows wordmark, persisted Auto/Light/Dark theme control, store-status re-check, and plain `Data quality` link only.
- [x] Routes resolve as specified; `#/directory`, `#/overview`, and unknown hashes land on `#/`; `#/org?iri=` parses the `iri` param.
- [x] App records the previous in-app hash; direct deep links start with no previous hash so return falls back to `#/`.
- [x] `t` theme shortcut, `Escape`, `/` search focus, and `Ctrl+Enter` console behavior remain unaffected.
- [x] App no longer imports Directory, Overview, or retired modal components.

**Verification:**
- [x] `pnpm typecheck`
- [x] `pnpm build`
- [x] Manual: visit each route hash and a legacy hash; theme cycles and persists; store status click re-checks; Data quality link opens `#/quality`.

**Dependencies:** None

**Files likely touched:**
- `frontend/src/App.tsx`
- `frontend/src/styles.css` (only shell additions/removals needed for Task 1 markup)

**Estimated scope:** Medium (2 files)

---

## Task 2: Search/SPARQL hero toggle with state preservation

**Description:** Make `#/` a centered oversized search hero with a single accessible two-state Search ↔ SPARQL toggle that swaps the hero in place and mirrors the hash between `#/` and `#/console`. Keep the Search and Console state alive across toggles and route changes; lazy-mount Console on first SPARQL activation; move focus to the active primary input; preserve `#/console?q=` and `#/console?cq=` deep links and no-auto-run behavior.

**Acceptance criteria:**
- [x] `#/` renders the large centered search field as the primary focus; no graph stats/charts/ontology/directory/CQ list/pinned sections appear.
- [x] Toggle is keyboard accessible with visible pressed/selected state; activating Search ↔ SPARQL updates the hash and moves focus to `#search` or `#sparql`.
- [x] Unsubmitted search text/results and console SPARQL text/results survive toggling and returning from an entity profile during the session.
- [x] Console is not mounted/fetched until first activated unless `#/console` is the initial route; saved-query selection loads the raw template without running it.
- [x] `#/console?q=…` seeds the editor; `#/console?cq=<name>` selects/loads that query without executing it.
- [x] Existing search behavior remains: grouped results, type-filter pills, `↑`/`↓` + `Enter`, explicit loading/empty/truncated/error states.

**Verification:**
- [x] `pnpm typecheck`
- [x] `pnpm build`
- [x] Manual: search then toggle to SPARQL and back; type in both modes; open an entity and go back; test both console deep links and confirm no query runs until Run/Ctrl+Enter.

**Dependencies:** Task 1

**Files likely touched:**
- `frontend/src/App.tsx`
- `frontend/src/pages/Search.tsx`
- `frontend/src/pages/Console.tsx`
- `frontend/src/styles.css`

**Estimated scope:** Medium (4 files)

---

## Checkpoint: After Tasks 1–2

- [x] `pnpm typecheck` and `pnpm build` pass
- [x] Single canvas renders Search hero at `#/`, SPARQL hero at `#/console`, toggle works both ways
- [x] No top destination nav, breadcrumbs, modal triggers, or progress/back-to-top chrome
- [x] Human review before continuing

---

## Task 3: Org Chart branch focus and Entity contextual action

**Description:** Support `#/org?iri=<employee-iri>` so opening Org Chart from an employee profile focuses that employee's branch: expand ancestor nodes plus the employee (direct reports visible), highlight the branch, scroll/focus it, while keeping the full hierarchy, metrics, expand/collapse controls, and filter. Add the Employee reporting-section **Open org chart** link with the employee IRI; keep all other Entity profile content and contextual actions.

**Acceptance criteria:**
- [x] Employee profile reporting section shows **Open org chart** linking to `#/org?iri=<encoded employee iri>`.
- [x] `#/org?iri=<valid employee>` expands path root → employee and the employee node, highlights it, scrolls/focuses it, and still allows full-tree filter/expand/collapse.
- [x] Direct `#/org` opens the full hierarchy with existing initial expansion; unknown or non-employee `iri` falls back to the full hierarchy without error.
- [x] App supplies the `iri` param to OrgChart; one-step return from OrgChart returns to the source canvas state.

**Verification:**
- [x] `pnpm typecheck`
- [x] `pnpm build`
- [x] Manual: Entity (employee) → Open org chart highlights that employee; direct `#/org` and invalid `?iri=` show full tree; filter and expand/collapse still work; Back returns to entity.

**Dependencies:** Task 1

**Files likely touched:**
- `frontend/src/App.tsx`
- `frontend/src/pages/Entity.tsx`
- `frontend/src/pages/OrgChart.tsx`
- `frontend/src/styles.css` (selected-branch highlight styles)

**Estimated scope:** Medium (4 files)

---

## Task 4: Delete retired pages/components

**Description:** Delete the source files for retired views and modal/portal components now that App no longer imports them: Directory, Overview, OntologyDiagram, CommandPalette, DemoWalkthrough, ShortcutsModal, useModalFocus. Keep build green before storage/API cleanup.

**Acceptance criteria:**
- [x] Files deleted: `frontend/src/pages/Directory.tsx`, `frontend/src/pages/Overview.tsx`, `frontend/src/components/OntologyDiagram.tsx`, `frontend/src/components/CommandPalette.tsx`, `frontend/src/components/DemoWalkthrough.tsx`, `frontend/src/components/ShortcutsModal.tsx`, `frontend/src/components/useModalFocus.ts`.
- [x] No source imports any deleted file.
- [x] No remaining UI references to Directory, Graph overview, Quick-Jump, Demo walkthrough, or keyboard-shortcuts modal.

**Verification:**
- [x] `rg` finds no imports of deleted files/components
- [x] `pnpm typecheck`
- [x] `pnpm build`

**Dependencies:** Tasks 1–3 (App must stop importing them first)

**Files likely touched:**
- Deleted files listed above (no other source edits intended)

**Estimated scope:** Small (deletions only)

---

## Task 5: Retire pin/recent/saved storage and UI

**Description:** Remove pinned/recent entity storage and saved chips: remove Pin button/state and recent-entity push from Entity; remove pinned/recent imports and the Saved chips section from Compare's entity pickers; trim `storage.ts` to theme persistence and console query history only.

**Acceptance criteria:**
- [x] `storage.ts` exports only theme helpers (`readTheme`, `writeTheme`, `applyTheme`, `ThemeMode`) and query history helpers (`readQueryHistory`, `pushQueryHistory`, `clearQueryHistory`); no `RecentEntity`, recent/pinned keys, or pinned/recent functions remain.
- [x] Entity profile has no Pin button/toast/recent-tracking side effect; copy-IRI and other actions remain.
- [x] Compare pickers have search autocomplete and swap only; no "Saved:" chips or pinned/recent reads.
- [x] Console history still works and persists; theme still persists.

**Verification:**
- [x] `pnpm typecheck`
- [x] `pnpm build`
- [x] Manual: entity pin absent; compare saved chips absent; console history and theme persistence still work.

**Dependencies:** Task 4

**Files likely touched:**
- `frontend/src/storage.ts`
- `frontend/src/pages/Entity.tsx`
- `frontend/src/pages/Compare.tsx`

**Estimated scope:** Small (3 files)

---

## Task 6: Remove dead API helpers and unused icons

**Description:** Remove frontend API helpers and queries used only by retired pages, and unused icon exports after deleted views.

**Acceptance criteria:**
- [x] Remove Directory/Overview helpers from `api.ts`: `fetchGraphOverview`, `fetchTopSkills`, `fetchTopCompanies`, `fetchDirectory`, their query constants, and `GraphOverview`/`SkillStat`/`EntityClass` types if no retained caller uses them.
- [x] Retained API functions still used by current pages (`health`, `search`, `entity`, `neighbourhood`, `queries`, `savedQuery`, `adHocQuery`, `quality`, `fetchOrgEdges`, `fetchPositionRequiredSkills`, and existing types) are unchanged in behavior and signatures.
- [x] Unused icon exports/imports (for example `BuildingIcon`, `DatabaseIcon` if unreferenced) are removed; used icons remain.

**Verification:**
- [x] `rg` confirms no references to removed helpers/types/icons
- [x] `pnpm typecheck`
- [x] `pnpm build`
- [x] `python -m pytest tests/webapp -v` (backend untouched, sanity pass)

**Dependencies:** Task 4

**Files likely touched:**
- `frontend/src/api.ts`
- `frontend/src/components/Icons.tsx`

**Estimated scope:** Small (2 files)

---

## Checkpoint: After Tasks 3–6

- [x] `python -m pytest tests/webapp -v` passes
- [x] `pnpm typecheck` and `pnpm build` pass
- [x] Manual canvas flows: Search → Entity → Compare → Entity; Entity → Org Chart focused branch → Back; Console deep links; Quality from Data quality link
- [x] Retired routes (`#/directory`, `#/overview`) fall back to `#/`; retired utilities are absent
- [x] Review diff with human before design pass

---

## Task 7: Refine design tokens, shell, hero, and canvas states

**Description:** Refine the existing cardless editorial design system in `styles.css` (plus minimal markup tweaks only where needed) for the single-canvas UX: stronger hero presence and typography scale, calm minimal utilities rail, clear canvas state transitions (without noisy progress bars), consistent spacing/type controls across Entity, Compare, Org Chart, Console, and Quality, improved visible focus and touch targets, and clean 320 px / 200% zoom reflow. No second design system or new dependency.

**Acceptance criteria:**
- [x] Hero search/SPARQL toggle is visually primary, centered, and responsive; utilities rail stays low-emphasis and accessible.
- [x] Existing Light/Dark/Auto tokens are refined consistently; reduced-motion behavior preserved; no page-level horizontal scroll at 320 px or 200% zoom.
- [x] Entity/Compare/OrgChart/Console/Quality keep all content and disclosures while aligning to the refined type/spacing hierarchy.
- [x] Focus rings are visible on all interactive controls; retired portal/utility chrome is no longer rendered.
- [x] No CSS-only behavior removes capabilities or hides controls inaccessible to keyboard.

**Verification:**
- [x] `pnpm typecheck`
- [x] `pnpm build`
- [x] Manual browser sweep at desktop + 320 px + 200% zoom in Auto/Light/Dark across all canvas states (loading, empty, error)
- [x] Keyboard-only pass: `/`, `t`, `Ctrl+Enter`, toggles, disclosures, filters, back/return actions

**Dependencies:** Tasks 1–6

**Files likely touched:**
- `frontend/src/styles.css`
- `frontend/src/pages/Search.tsx` / `Console.tsx` / `App.tsx` (only small markup/class changes if required)

**Estimated scope:** Large (styles-focused, 1–4 files)

---

## Task 8: Prune dead portal/utility CSS and verify no orphaned styles

**Description:** Delete CSS rules/classes for retired pages, top navigation, breadcrumbs/context strip, progress/back-to-top, modals, Help, quick-jump, directory/overview, pin/recent chips, and other removed elements. Keep shared tokens, retained page styles, print/motion rules, and any classes still referenced by retained components.

**Acceptance criteria:**
- [x] Every removed selector has zero references in `frontend/src` (source grep) before deletion; retain shared selectors used by retained pages.
- [x] `styles.css` contains no dead portal/utility/retired-page blocks; no unrelated visual regressions.
- [x] No dead helper/export leftovers in frontend source.

**Verification:**
- [x] `rg` grep for removed class names yields no references
- [x] `pnpm typecheck`
- [x] `pnpm build`
- [x] Manual smoke pass on every retained canvas state in Light/Dark at desktop and 320 px

**Dependencies:** Task 7

**Files likely touched:**
- `frontend/src/styles.css`

**Estimated scope:** Medium (1 file, large diff)

---

## Checkpoint: After Tasks 7–8

- [x] `pnpm typecheck` and `pnpm build` pass
- [x] Visual/keyboard/theme checks clean at desktop, 320 px, 200% zoom
- [x] No retired source/class references remain
- [x] Human review before docs updates

---

## Task 9: Update spec status, links, and capability map

**Description:** Fold the approved delta status into source-of-truth docs: update `SPEC-web-app.md` pages/delta links/status references; mark `SPEC-search-home-focus.md` and `SPEC-non-landing-ui-hierarchy.md` as superseded by the approved delta; update `CAPABILITY-MAP.md` web-app row with the new spec/description; add the actual verification record to `SPEC-single-canvas-frontend.md`.

**Acceptance criteria:**
- [x] `SPEC-single-canvas-frontend.md` status reflects approved + implemented and records verification evidence (commands/results/manual checks) with date.
- [x] `SPEC-search-home-focus.md` and `SPEC-non-landing-ui-hierarchy.md` clearly state superseded by `SPEC-single-canvas-frontend.md` (history retained).
- [x] `SPEC-web-app.md` pages/navigation references reflect the single-canvas delta and link it.
- [x] `CAPABILITY-MAP.md` web-app row links the new delta and describes the current single-canvas UI; no stale eight-view claims remain.

**Verification:**
- [x] Review changed status/links manually; run `git diff --check`
- [x] Link targets exist

**Dependencies:** Tasks 7–8 (needs final verification evidence)

**Files likely touched:**
- `specs/SPEC-single-canvas-frontend.md`
- `specs/SPEC-web-app.md`
- `specs/SPEC-search-home-focus.md`
- `specs/SPEC-non-landing-ui-hierarchy.md`
- `specs/CAPABILITY-MAP.md`

**Estimated scope:** Medium (5 docs files)

---

## Task 10: Refresh README, web-app guide, architecture, and C4 diagrams

**Description:** Update user/architecture docs to describe the single-canvas app: README web-app sentence and spec table; `docs/web-app.md` pages/routes/controls/verification sections (replace stale Directory/Overview/Quick-Jump/Help notes); `docs/architecture.md` view descriptions/decisions; `docs/architecture.dsl` container/component descriptions and regenerate `docs/c4/README.md` via `docs/c4/export.sh` if Structurizr CLI is available (record limitation if unavailable).

**Acceptance criteria:**
- [x] README no longer claims Directory/Graph overview pages; links the single-canvas spec.
- [x] `docs/web-app.md` accurately documents current routes (`#/`, `#/console`, `#/entity`, `#/compare`, `#/org?iri=`, `#/quality`), minimal utilities, removed utilities, and verification instructions; stale eight-view/Quick-Jump/Directory/Overview text removed or marked historical.
- [x] `docs/architecture.md` and `docs/architecture.dsl` describe one canvas + contextual destinations; generated `docs/c4/README.md` refreshed if CLI exists (otherwise note skipped regeneration in spec verification).
- [x] No broken relative links in touched docs.

**Verification:**
- [x] `git diff --check`
- [x] Manual link check on touched docs
- [x] `docs/c4/export.sh` output clean if run

**Dependencies:** Task 9

**Files likely touched:**
- `README.md`
- `docs/web-app.md`
- `docs/architecture.md`
- `docs/architecture.dsl`
- `docs/c4/README.md` (generated)

**Estimated scope:** Medium (5 files)

---

## Task 11: Final verification record, code review, and freshness sweep

**Description:** Run the full verification set, review the diff for correctness/quality/scope, simplify dead code, and confirm docs/specs/links/tests counts are fresh. Do not commit/push unless the user explicitly asks.

**Acceptance criteria:**
- [x] `python -m pytest tests/webapp -v` passes offline; no backend, API, ontology, query, pipeline, or dependency files changed.
- [x] `pnpm typecheck`, `pnpm build`, and `git diff --check` pass.
- [x] Every Success Criterion in `specs/SPEC-single-canvas-frontend.md` is checked with evidence or noted limitation (including browser verification at 320 px/200% and themes).
- [x] No dead imports/components/styles; no lingering Directory/Overview/Quick-Jump/Demo walkthrough/ShortcutsModal/pin references in active source/docs.
- [x] `git status --short` shows only intended changes plus preserved pre-existing untracked files.

**Verification:**
- [x] Commands above pass
- [x] Code review + simplification checklist completed (`code-review-and-quality`, `code-simplification`)
- [x] Freshness sweep on README/spec/guide/C4 links

**Dependencies:** Tasks 9–10

**Files likely touched:** None expected (verification only; fixes in place if found)

**Estimated scope:** Small (verification)

---

## Final Checkpoint

- [x] All Success Criteria verified and documented
- [ ] Human sign-off received
- [ ] Commit only when user asks
