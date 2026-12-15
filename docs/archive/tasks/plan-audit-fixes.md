# Implementation Plan: Main-branch Audit Fixes

Status: **Completed — merged in PR #13 (2026-12-15).**

Source: main-branch audit, 2026-12-15 (five-axis review + spec conformance). No new spec is needed; the tasks bring code, tests, and docs back in line with the existing specs. Relevant specs/guides: [`specs/SPEC-web-app.md`](../../../specs/SPEC-web-app.md), [`specs/SPEC-data-pipeline.md`](../../../specs/SPEC-data-pipeline.md), [`docs/web-app.md`](../../../docs/web-app.md), [`README.md`](../../../README.md).

## Overview

Address the five required audit findings and the agreed polish pass: fix Turtle serialization of text containing `^^`, make date-parameter validation canonical so bad input is a 400 rather than a 500, stop the read-only console guard from rejecting valid queries, map malformed store responses to the documented 502/health behaviour, correct the README quick start, then add typed OpenAPI response models, sync spec/doc drift, and fix two frontend label fallbacks.

## Baseline (2026-12-15)

- `uv run --frozen pytest tests -q`: **356 passed, 20 skipped** (optional Oxigraph/live checks)
- `pnpm typecheck` and `pnpm build`: clean
- `pnpm audit` and `pip-audit -r requirements.txt`: no known vulnerabilities
- No tracked changes on `main`; untracked local files are intentional and stay untouched.

## Working Agreements

- **Branch:** create `fix/audit-findings` from `main` before the first code change; do not commit to `main`. Subject-only commit messages, stage explicit paths only (never `git add .` / `-A`), push/PR only when asked.
- **Test-first:** add the failing test for each fix, confirm it fails for the expected reason, then implement; record the suite count after each task.
- **Offline only:** no network, Docker, or Oxigraph in the default test suite.
- **No new dependencies:** `pyproject.toml`, `requirements.txt`, `uv.lock`, `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml` stay unchanged. Response models use stdlib `typing.TypedDict` (verified to generate concrete FastAPI OpenAPI schemas).
- **Leave local noise alone:** `.DS_Store`, `.commandcode/`, session files, patches, handoff notes, and the archived local checklist `docs/archive/tasks/todo-web-app.md` stay untracked/untouched.
- **Spec/docs before contract changes:** no runtime contract changes are planned beyond error handling the specs already promise; sync specs/docs in Task 8.

## Architecture Decisions

- **Literals:** create one `NamespaceManager` bound to the existing `PREFIXES` and serialize via `Literal.n3(namespace_manager)` instead of string-splitting `n3()`. Verified it keeps `"2024-01-01"^^xsd:date`, `"true"^^xsd:boolean`, language tags, and handles `"A^^B"` correctly.
- **Dates:** require canonical `YYYY-MM-DD` (matching `<input type="date">` and the spec's `date` type) and emit `Literal(parsed.isoformat(), datatype=XSD.date)`; invalid forms stay 400.
- **Read-only guard:** strip string literals, then `<...>` IRIs, then `#` comments before matching update keywords. The `/query`-only store client remains the primary write barrier.
- **Store parsing:** one `parse_sparql_json(content_type, body)` in `webapp/graph.py`, shared by `StoreClient.select` and `catalogue.execute`, raising `StoreResponseError` on wrong content type, invalid JSON, or malformed SPARQL JSON shape.
- **OpenAPI models:** stdlib `TypedDict` definitions in a new `webapp/models.py` used as FastAPI response models/annotations; JSON output stays unchanged.

## Task List

### Phase 1: Correctness fixes

- [x] Task 1: Fix literal serialization when text contains `^^`
- [x] Task 2: Reject non-canonical date parameters instead of emitting invalid `xsd:date`
- [x] Task 3: Ignore comments and IRIs in the read-only console guard

### Checkpoint: After Tasks 1-3

- [x] All three reproductions are fixed and covered by failing-first tests
- [x] `uv run --frozen pytest tests -q` green; new count recorded against the 356-passed baseline
- [x] `pnpm typecheck` clean; no generated/data/static files staged

### Phase 2: Store error contract and onboarding

- [x] Task 4: Unify SPARQL-JSON parsing and map bad store bodies to `StoreResponseError`
- [x] Task 5: Keep health and dev-store correct for `StoreResponseError`
- [x] Task 6: Make README quick start runnable offline from a clean clone

### Checkpoint: After Tasks 4-6

- [x] Full suite green; `pnpm typecheck` clean
- [x] README quick-start build + validation succeeds without `data/raw`
- [x] No dependency or lockfile changes

### Phase 3: Polish and documentation

- [x] Task 7: Add typed API response models for the OpenAPI contract
- [x] Task 8: Sync spec and guide drift from the audit
- [x] Task 9: Use local-name fallback for unlabelled frontend references

### Checkpoint: Complete

- [x] All nine tasks checked; final validation recorded
- [x] `uv run --frozen pytest tests -q` green; `pnpm typecheck && pnpm build` clean
- [x] `git status` shows only intended changes plus pre-existing untracked files; explicit staging only
- [x] Human review before merge/PR (approved; merged in PR #13)

---

## Task 1: Fix literal serialization when text contains `^^`

**Description:** `pipeline/build_graph.py::_literal` detects a datatype by checking `"^^" in term.n3()`, so a label or job title containing `^^` (for example `A^^B`) serializes to broken Turtle (`"A^^<B">`) and the build exits 0 with an unreadable output file. Replace the string split with a shared `NamespaceManager` bound to `PREFIXES` and `term.n3(namespace_manager)` so rdflib handles escaping and datatype prefixes.

**Acceptance criteria:**
- [x] Test-first: a graph containing `rdfs:label "A^^B"` and `hr:jobTitle "C^^O"` serializes through `serialize_graph`, reparses with rdflib, and round-trips the exact lexical values.
- [x] Typed literals still serialize with prefixes (`"..."^^xsd:date`, `"..."^^xsd:boolean`); plain and language-tagged literals are unchanged.
- [x] Determinism/byte-stability tests and the SHACL conformance tests still pass.

**Verification:**
- [x] Focused: `uv run --frozen pytest tests/pipeline -q`
- [x] Full: `uv run --frozen pytest tests -q`

**Dependencies:** None

**Files likely touched:**
- `pipeline/build_graph.py`
- `tests/pipeline/test_build_graph.py`

**Estimated scope:** S (2 files)

---

## Task 2: Reject non-canonical date parameters instead of emitting invalid `xsd:date`

**Description:** `webapp/catalogue.py::_coerce` validates dates with `date.fromisoformat`, which accepts `20240101` and week dates, then emits the raw string as an `xsd:date`. `GET /api/cq/cq2_company_experience?...&asOf=20240101` currently returns HTTP 500 (rdflib `AttributeError`). Require exactly `YYYY-MM-DD`, parse it, and emit `Literal(parsed.isoformat(), datatype=XSD.date)`.

**Acceptance criteria:**
- [x] Test-first: `catalogue.bind` rejects `asOf=20240101` and `asOf=2024-W01-1` with `ValueError` mentioning ISO date; `GET /api/cq/cq2_company_experience` returns 400 for `20240101` (currently 500).
- [x] Valid `YYYY-MM-DD` still binds `Literal("2024-01-01", datatype=XSD.date)`; impossible dates like `2024-02-30` remain 400; optional empty stays omitted.

**Verification:**
- [x] Focused: `uv run --frozen pytest tests/webapp/test_catalogue.py tests/webapp/test_console.py -q`
- [x] Full: `uv run --frozen pytest tests -q`

**Dependencies:** None

**Files likely touched:**
- `webapp/catalogue.py`
- `tests/webapp/test_catalogue.py`
- `tests/webapp/test_console.py`

**Estimated scope:** S (3 files)

---

## Task 3: Ignore comments and IRIs in the read-only console guard

**Description:** `webapp/catalogue.py::looks_like_update` strips only string literals, so a read-only query with `# ... with ...` in a comment or an IRI containing `with`/`create`/`add` is rejected with HTTP 400. Strip string literals, then `<...>` IRIs, then `#` comments (in that order) before matching the existing update keyword set.

**Acceptance criteria:**
- [x] Test-first: read-only queries containing a comment (`# list employees with skills`) and an IRI (`<https://example.org/hr#with>`) return `False` from `looks_like_update` and are accepted by `/api/query` (fake store returns 200).
- [x] Existing update forms (INSERT/DELETE/CLEAR/... WITH ... DELETE) are still rejected with 400; keywords inside string literals stay ignored.
- [x] The code comment documents the stripping order and remaining false-positive limits.

**Verification:**
- [x] Focused: `uv run --frozen pytest tests/webapp/test_catalogue.py tests/webapp/test_console.py -q`

**Dependencies:** Task 2 (same file; sequence to avoid overlap)

**Files likely touched:**
- `webapp/catalogue.py`
- `tests/webapp/test_catalogue.py`
- `tests/webapp/test_console.py`

**Estimated scope:** S (3 files)

---

## Task 4: Unify SPARQL-JSON parsing and map bad store bodies to `StoreResponseError`

**Description:** `StoreClient.select` and `catalogue.execute` both walk SPARQL JSON payloads and call `json.loads` without validating content type or shape, so malformed 200 responses escape as 500s. Add one `parse_sparql_json(content_type, body)` in `webapp/graph.py` returning either a boolean or bindings result, raising `StoreResponseError` on wrong content type, invalid JSON, or malformed payload. Use it in both callers so the parsing logic exists once.

**Acceptance criteria:**
- [x] Test-first: `StoreClient.select` raises `StoreResponseError` for a 200 `text/html` body, invalid JSON with the JSON content type, and malformed SPARQL JSON (`{}`, missing `vars`, non-object bindings).
- [x] `/api/query` returns 502 (not 500) when the store returns a JSON content type with an invalid body; `/api/query` and `/api/cq/{name}` still classify valid results by Content-Type.
- [x] Valid bindings and ASK results return the same shapes as before in both `StoreClient.select` and `catalogue.execute`; `catalogue.execute` no longer duplicates head/results extraction.

**Verification:**
- [x] Focused: `uv run --frozen pytest tests/webapp/test_graph.py tests/webapp/test_console.py -q`
- [x] Full: `uv run --frozen pytest tests -q`

**Dependencies:** Task 3 (same file)

**Files likely touched:**
- `webapp/graph.py`
- `webapp/catalogue.py`
- `tests/webapp/test_graph.py`
- `tests/webapp/test_console.py`

**Estimated scope:** M (4 files)

---

## Task 5: Keep health and dev-store correct for `StoreResponseError`

**Description:** After Task 4, `select` raises `StoreResponseError` where it previously raised `JSONDecodeError`. Add it to `STORE_ERRORS` in `webapp/app.py` so `/api/health` remains 200 with `store: "unreachable"`, and add it to `STORE_RETRY_ERRORS` in `webapp/dev_store.py` so startup retries non-JSON 200 responses until timeout and still fails fast on 4xx. Other routes keep using the existing 502 handler.

**Acceptance criteria:**
- [x] Test-first: `/api/health` with a store raising `StoreResponseError` returns HTTP 200 with `{"status": "ok", "store": "unreachable"}`.
- [x] `dev_store` retries `StoreResponseError` during readiness polling and still raises immediately on a 4xx `StoreHTTPError`.
- [x] A representative read route (`/api/search`) maps `StoreResponseError` to 502 with the detail message.

**Verification:**
- [x] Focused: `uv run --frozen pytest tests/webapp/test_health.py tests/webapp/test_dev_store.py tests/webapp/test_search.py -q`
- [x] Full: `uv run --frozen pytest tests -q`

**Dependencies:** Task 4

**Files likely touched:**
- `webapp/app.py`
- `webapp/dev_store.py`
- `tests/webapp/test_health.py`
- `tests/webapp/test_dev_store.py`
- `tests/webapp/test_search.py`

**Estimated scope:** S (5 files)

---

## Task 6: Make README quick start runnable offline from a clean clone

**Description:** `README.md` claims everything runs offline against the "committed fixture and snapshot", but the snapshot is git-ignored and step 3 reads `data/raw/wikidata_linkedin.csv` with no fetch step before it. Point the offline quick-start build at the committed fictional fixture `tests/pipeline/fixtures/wikidata_employment.csv` and clarify that fetching is only needed for a fresh real snapshot.

**Acceptance criteria:**
- [x] The README no longer claims a committed snapshot; step 3 uses the committed fixture path and builds `data/generated/hr.ttl` offline.
- [x] The fetch step is clearly positioned as the prerequisite for real Wikidata data (network; never tests/CI).
- [x] Following the quick-start build and validation commands from a checkout without `data/raw` succeeds and validation exits 0.

**Verification:**
- [x] Manual: run the quick-start build + `python -m validation` commands from the repo root without using `data/raw`
- [x] `git ls-files data` is empty

**Dependencies:** None

**Files likely touched:**
- `README.md`

**Estimated scope:** XS (1 file)

---

## Task 7: Add typed API response models for the OpenAPI contract

**Description:** Route handlers return `dict`, so `/api/openapi.json` exposes only `additionalProperties: true`. Add `webapp/models.py` with stdlib `TypedDict` models mirroring the response shapes in `SPEC-web-app.md` (health, search, entity, neighbourhood, catalogue, query-result union, quality report) and use them as FastAPI response models/return annotations. Response JSON must not change.

**Acceptance criteria:**
- [x] `webapp/models.py` covers every documented response shape, including the nested entity/employment/position/project/reference models and the three query-result variants.
- [x] `tests/webapp/test_openapi.py` asserts concrete properties for `/api/health`, `/api/search`, `/api/entity`, `/api/neighbourhood`, `/api/queries`, `/api/cq/{name}`, `/api/query`, and `/api/quality`.
- [x] All existing webapp tests pass unchanged; `SPEC-web-app.md` project structure lists `webapp/models.py`.

**Verification:**
- [x] Focused: `uv run --frozen pytest tests/webapp -q`
- [x] Inspect `/api/openapi.json` via the new schema test

**Dependencies:** Task 4 (query-result shapes)

**Files likely touched:**
- `webapp/models.py` (new)
- `webapp/app.py`
- `tests/webapp/test_openapi.py` (new)
- `specs/SPEC-web-app.md`

**Estimated scope:** M (4 files)

---

## Task 8: Sync spec and guide drift from the audit

**Description:** Update stale names and claims so the docs match the implementation and measured facts: `StoreClient` (not `OxigraphClient`), a synchronous `entity_detail` example (not async `entity`/`GraphClient`), `httpx2` (not `httpx`), the measured ~19,167-triple quality timing instead of "about 10k triples", the accurate 502/malformed-body behaviour after Task 4, and the README's "behind a pySHACL gate" wording (SHACL conformance is in the test suite, not the build CLI).

**Acceptance criteria:**
- [x] `SPEC-web-app.md` identifiers, snippet, package name, graph-size figure, and model structure match the code.
- [x] `docs/web-app.md` error-handling and read-only guard descriptions match behaviour after Tasks 3-5.
- [x] `README.md` no longer overclaims the build's SHACL gate and stays consistent with Task 6.

**Verification:**
- [x] Grep for `OxigraphClient`, `GraphClient`, `httpx` (not `httpx2`), `10k triples`, `pySHACL gate`
- [x] Relative markdown-link check passes for tracked docs

**Dependencies:** Tasks 3, 4, 5, 6, 7 (final sync; same README file as Task 6)

**Files likely touched:**
- `specs/SPEC-web-app.md`
- `docs/web-app.md`
- `README.md`

**Estimated scope:** S (3 files)

---

## Task 9: Use local-name fallback for unlabelled frontend references

**Description:** `Search.tsx` and `Timeline.tsx` fall back to the full IRI when a label is missing, contradicting the local-name convention in `api.ts::displayName`. Use `displayName` for search result links and position labels; output is unchanged when a label exists.

**Acceptance criteria:**
- [x] Search result links and Timeline position labels use `displayName`; no user-visible raw-IRI fallback remains in those two components.
- [x] `pnpm typecheck` and `pnpm build` pass; no dependency or API-contract changes.

**Verification:**
- [x] `pnpm typecheck && pnpm build`

**Dependencies:** None (sequence after Task 8 to keep the branch linear)

**Files likely touched:**
- `frontend/src/pages/Search.tsx`
- `frontend/src/components/Timeline.tsx`

**Estimated scope:** XS (2 files)

---

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Literal serializer change alters Turtle bytes | Med | Use a `NamespaceManager` bound to the same `PREFIXES`; keep determinism/byte-identity tests green and compare typed-literal output |
| Strict `YYYY-MM-DD` rejection breaks a caller | Low | Browser date input always sends this form; search callers/tests; keep error message clear |
| Read-only guard change lets an update through | High | Test every update form; `/query`-only store client remains the real barrier; no `/update` path exists |
| `StoreResponseError` breaks health or dev-store boot | Med | Task 5 updates health catches and the dev-store retry set; tests cover non-JSON startup |
| TypedDict response models reject/reshape an existing response | Med | Models mirror current dicts; run the full webapp suite and schema tests; verify JSON unchanged |
| Frontend has no test runner | Low | Keep the change tiny; `pnpm typecheck` + `pnpm build` + diff review |
| Scope creep into deferred/approval-required items | Med | Out-of-scope list below; raise open questions instead of implementing |

## Out of Scope

- **Spec approvals:** the team must review/approve the draft `queries`, `shacl-validation`, and `web-app` specs and resolve their open questions (governance finding; human action).
- **CI frontend step:** adding Node/pnpm steps to `.github/workflows/ci.yml` requires team approval per `SPEC-pnpm-workspace.md` ("Ask first").
- **Quality-report caching:** deferred in `SPEC-web-app.md`; revisit with the team given ~12 s on the 19k-triple graph.
- **Auth/CORS/security headers:** intentionally out of scope while localhost-only.
- **Untracked local files:** leave untouched.

## Open Questions

- **Date policy:** the plan rejects non-`YYYY-MM-DD` forms. If the team would rather normalize accepted Python ISO forms (e.g. `20240101` → `2024-01-01`), adjust Task 2 before implementation.
- **Branch name:** assume `fix/audit-findings`; confirm before committing.
- **Deferred items above:** confirm whether any should become follow-up tasks after the team/spec sign-off.
