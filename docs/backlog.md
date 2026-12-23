# Task backlog

Status: **Drafted 2026-12-19; updated 2026-12-23.** No item here is active for implementation; implemented entries are kept as a record, items marked *Decision* need a human decision, and items marked *Gated* need their trigger or an approved spec delta first (see [`AGENTS.md`](../AGENTS.md)). When an item becomes active, write its plan under `tasks/` and archive it when done.

Sources: open questions and deferred lists in [`specs/CAPABILITY-MAP.md`](../specs/CAPABILITY-MAP.md), [`specs/SPEC-data-pipeline.md`](../specs/SPEC-data-pipeline.md), [`specs/SPEC-enrichment.md`](../specs/SPEC-enrichment.md), [`specs/SPEC-web-app.md`](../specs/SPEC-web-app.md), and [`specs/SPEC-pnpm-workspace.md`](../specs/SPEC-pnpm-workspace.md); status read 2026-12-23 (`pytest tests -q` → 441 passed, 20 skipped).

## Decisions

### T1: Decide ontology alignment links
- **Status:** Implemented 2026-12-19 on `feat/ontology-alignment`. The team approved the alignment; recorded as Decision 7 in `specs/SPEC-ontology.md` and as resolved open question 3 in the capability map.
- **Question:** whether the ontology adds alignment links to public vocabularies, for example `rdfs:subClassOf foaf:Person` or W3C ORG.
- **If yes:** amend `specs/SPEC-ontology.md`, edit `ontology/hr.ttl`, add parse tests for the triples, update the coverage table in `docs/ontology.md`. No reasoner.
- **If no:** record the resolved question and date in `specs/CAPABILITY-MAP.md`.
- **Done when:** a written decision exists and any affected spec, ontology, tests, and docs match it.

### T2: Close the frozen-snapshot open question
- **Status:** Implemented 2026-12-19 on `docs/snapshot-fingerprint`. The team decided not to commit the snapshot; reproducibility comes from a recorded snapshot fingerprint (CSV SHA-256 plus graph counts) in `docs/data-pipeline.md`, and the spec's open question is closed.
- **Question:** whether the course submission commits a small frozen Wikidata snapshot for reproducibility. Current stance: no, because the snapshot describes real people.
- **If no:** replace the bullet with a dated resolution and the privacy reason.
- **If yes:** amend the spec with the privacy trade-off and keep tests/CI on fictional fixtures only.
- **Done when:** the spec's open-question section states "None" and a resolution date.

## Build tasks (spec-first, test-first, offline tests)

### T3: Skill Wikidata badge in the web app
- **Status:** Implemented 2026-12-19 and merged in PR #16; the spec deltas (web-app, pnpm-workspace) are still marked as drafts pending team review.
- **Spec:** web-app delta to read `owl:sameAs` on `hr:Skill` in `webapp/entity.py`; pnpm-workspace delta so `pnpm store:load` and `pnpm dev` load `hr-enriched.ttl` when it is current (without it the links never reach the store).
- **Tests:** `/api/entity/...` returns the Wikidata ID for an enriched skill and none for an unmatched skill; `pnpm typecheck` and `pnpm build` clean.
- **Docs:** update `docs/web-app.md` and remove the deferral notes once implemented.
- **Done when:** the skill view shows the Wikidata badge only when `owl:sameAs` exists.

### T4: `pnpm preview` production preview
- **Status:** Gated (deferred in `specs/SPEC-pnpm-workspace.md`).
- **Spec:** pnpm-workspace delta for one command that builds the frontend and serves the built app on `127.0.0.1:8000`.
- **Verify:** build, start, page loads; README and `docs/web-app.md` updated.
- **Done when:** one documented command serves the built app.

### T5: GraphRAG, natural language to SPARQL
- **Status:** Gated (capability map deferred item; optional extra credit).
- **Spec first:** endpoint contract, model provider and key handling, reuse of the read-only SPARQL guard, failure/fallback path, and mocked-model tests.
- **Evaluation:** fixed question set mapped to the saved CQ queries; record result match.
- **Done when:** offline tests pass with a mocked model and a live call is demonstrated and documented as optional.

### T6: Enrichment refresh automation
- **Status:** Gated (trigger: data staleness matters; refresh is manual today).
- **Spec:** scheduled refresh (for example CI schedule) reusing the refresh command, cache diff policy, failure notification.
- **Tests:** mocked network; cache unchanged on failure.
- **Done when:** a scheduled run produces a reviewable cache update or fails loudly.

### T7: ESCO linking
- **Status:** Gated (trigger: team approves scope and license review).
- **Spec:** license, format, ID scheme, cache columns, output predicate; no new `hr:` term without ontology review.
- **Tests/docs:** offline tests and provenance docs, following the Wikidata enrichment pattern.
- **Done when:** ESCO links build offline from a committed cache and pass pySHACL.

### T8: Larger graph and console features
- **Status:** Gated (separate spec delta per item; do not batch).
- **Items and triggers:** neighbourhood depth > 1 when users need paths or neighbourhoods exceed ~50 nodes; Cytoscape.js layout when the same scale breaks deterministic SVG; YASGUI when syntax highlighting is needed and a CDN is allowed.
- **Done when:** each triggered item has its own approved spec delta, tests, and docs.

### T9: Saved-query editing/bookmarks
- **Status:** Gated (trigger: users need to keep their own queries). The separate CQ dashboard considered on 2026-12-22 was scrapped the same day and is not pursued; see [`docs/intent/cq-to-hris-feature-map.md`](intent/cq-to-hris-feature-map.md).
- **Spec:** storage/design decision first, then the delta.
- **Done when:** the triggered feature has an approved spec and implementation/tests.

### T10: Production hardening and deployment
- **Status:** Gated (trigger: the app must be reachable by the team or real HR data arrives).
- **Spec:** reverse proxy/TLS/container, auth, CORS/security headers, sensitive-field masking.
- **Verify:** the local demo and its test suite remain unchanged.
- **Done when:** the triggered deployment path is documented and tested offline.

## Housekeeping

### T11: Prune stale branches
- **Status:** Ready.
- **Steps:** for each branch in `git branch -vv`, confirm it is merged into `main` (`git branch --merged main`); delete only fully merged branches; leave active worktree branches untouched.
- **Done when:** only active or unverified branches remain; `main` is untouched.

## AI Usage

Generative AI (DeepSeek V4.1 Flash via OpenCode) drafted this backlog from the existing specs and status read on 2026-12-19. Status counts and T9 were refreshed on 2026-12-23 with Command Code. No item is approved until the project team decides or approves its spec delta.
