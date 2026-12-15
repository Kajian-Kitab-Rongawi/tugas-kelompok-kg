# Implementation Plan: CI Gate, Quality Cache, and Enrichment

Status: **Completed — merged in PR #14 (2026-12-15).**

Source specs:
- [`SPEC-pnpm-workspace.md`](../../../specs/SPEC-pnpm-workspace.md) — CI frontend gate (approved 2026-12-15)
- [`SPEC-web-app.md`](../../../specs/SPEC-web-app.md) — 60 s demo-keyed quality-report cache (approved 2026-12-15)
- [`SPEC-enrichment.md`](../../../specs/SPEC-enrichment.md) — Skill-to-Wikidata enrichment (approved 2026-12-15)
- Confirmed decisions: [`docs/intent/spec-decisions.md`](../../../docs/intent/spec-decisions.md)

## Overview

Implement the three follow-up items approved on 2026-12-15: add the frontend typecheck/build job to CI, add a process-local 60 s TTL cache keyed by `demo` to `/api/quality`, and implement the `enrichment` module (`owl:sameAs` + `rdfs:comment`, offline enrich CLI, on-demand refresh CLI, tracked cache, provenance docs).

## Baseline (2026-12-15)

- `uv run --frozen pytest tests -q`: **378 passed, 20 skipped**
- `pnpm typecheck && pnpm build`: clean
- `pnpm audit` and `pip-audit -r requirements.txt`: no known vulnerabilities
- Local `main` is clean but **4 commits ahead of `origin/main`** (housekeeping + approved specs); push `main` before opening a PR for this branch so the PR diff contains only these follow-ups.

## Working Agreements

- **Branch:** create `feat/enrichment-ci-cache` from `main` before the first code change; do not commit to `main`.
- **Test-first:** add the failing test for each change, confirm it fails for the right reason, then implement; record suite counts.
- **Offline tests:** no network, Docker, or Oxigraph in the default test suite. `refresh` is tested with patched `urllib.request.urlopen`.
- **No new dependencies:** reuse `rdflib`, `pytest`, and the standard library; `pyproject.toml`/lockfiles stay unchanged.
- **Specs are authoritative:** update spec evidence/status only after the implementation matches; keep docs in sync.
- **Git:** subject-only commit messages, explicit file paths only (never `git add .`/`-A`), push/PR only when asked.

## Architecture Decisions

- **CI frontend job:** add a separate `frontend` job on `ubuntu-latest` to `.github/workflows/ci.yml`, leaving the Python steps unchanged. Use `actions/checkout@v6`, `pnpm/action-setup@v6.1.1` (reads `packageManager` = pnpm 10.32.1), `actions/setup-node@v7.2.0` with Node 24 and pnpm cache, then `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm build`. Verify locally with `actionlint`; final green check happens when a PR is pushed.
- **Quality cache:** keep the cache inside `create_app` as a process-local `dict[bool, tuple[float, dict]]` keyed by `demo`, with `QUALITY_CACHE_TTL_SECONDS = 60.0`. Add optional `quality_ttl` and `clock` parameters to `create_app` (defaults 60.0 and `time.monotonic`) for deterministic tests. Cache only successful reports; store the timestamp when validation completes; never cache exceptions.
- **Enrichment core:** `enrichment/__init__.py` owns cache parsing/validation (`load_cache`) and `enrich_graph(graph, cache)` returning a new graph plus matched/unmatched skill reports. Cache validation mirrors the pipeline's row/column error style (`row N, column 'x': ...`). Matched skills get one `owl:sameAs` to `http://www.wikidata.org/entity/<qid>` and, when non-empty, one `rdfs:comment`; the input graph is never mutated.
- **Enrichment serialization:** reuse `pipeline.build_graph.serialize_graph` for stable, sorted Turtle output; `owl:sameAs` renders as a full IRI and output stays deterministic. The offline CLI refuses to write over its input and writes only after a successful build.
- **Refresh:** `enrichment/refresh.py` uses the Wikidata Action API (`https://www.wikidata.org/w/api.php`, `action=wbgetentities`, `props=labels|descriptions|info`, `languages=en`, `format=json`) with a descriptive `User-Agent`, updates `wikidata_label`, `description`, `revision` (`lastrevid`), and `retrieved` (injectable date), and writes only after every row succeeds.

## Task List

### Phase 1: CI frontend gate and quality cache

- [x] Task 1: Add the CI frontend typecheck/build job
- [x] Task 2: Add the 60 s demo-keyed TTL cache to `/api/quality`

### Checkpoint: After Tasks 1-2

- [x] `actionlint .github/workflows/ci.yml` passes; existing Python CI steps unchanged
- [x] `uv run --frozen pytest tests -q` green; cache tests use a fake clock, no sleeps
- [x] `pnpm typecheck && pnpm build` clean; no tracked build output

### Phase 2: Enrichment core, offline CLI, and refresh

- [x] Task 3: Implement cache loading/validation and graph enrichment core
- [x] Task 4: Add the offline enrich CLI and tracked skill cache
- [x] Task 5: Add the on-demand refresh command

### Checkpoint: After Tasks 3-5

- [x] `uv run --frozen pytest tests/enrichment -q` green offline
- [x] Manual CLI on `ontology/examples/sample.ttl` produces deterministic output that passes pySHACL
- [x] Refresh tests patch `urlopen`; no live network in pytest

### Phase 3: Documentation, status, and architecture sync

- [x] Task 6: Document enrichment, populate the tracked cache, and record provenance
- [x] Task 7: Sync CI and quality-cache docs/spec evidence
- [x] Task 8: Update architecture, C4 diagrams, and AGENTS status

### Checkpoint: Complete

- [x] All tasks green: full pytest suite, `pnpm typecheck && pnpm build`, `actionlint`, link check
- [x] Manual enrichment commands work; enriched sample conforms with zero violations/warnings
- [x] Simulated cache-refresh and CI checks documented; `git status` clean except known local untracked noise
- [x] Human review before commit/PR; push `main` first if a PR is requested (approved and merged in PR #14)

---

## Task 1: Add the CI frontend typecheck/build job

**Description:** Add a `frontend` job to `.github/workflows/ci.yml` per the approved pnpm workspace spec: Node 24, pnpm from the workspace `packageManager`, frozen install, typecheck, and build. Keep the existing Python test job unchanged.

**Acceptance criteria:**
- [x] `.github/workflows/ci.yml` has a `frontend` job on `ubuntu-latest` with `actions/checkout@v6`, `pnpm/action-setup@v6.1.1`, `actions/setup-node@v7.2.0` (Node 24, pnpm cache), `pnpm install --frozen-lockfile`, `pnpm typecheck`, and `pnpm build`.
- [x] Existing Python job and triggers (`pull_request` and `push` to `main`) are unchanged.
- [x] `actionlint .github/workflows/ci.yml` passes and `pnpm typecheck && pnpm build` still succeeds locally.

**Verification:** `actionlint .github/workflows/ci.yml`; `pnpm typecheck && pnpm build`; no tracked build output in `git status`.

**Dependencies:** None

**Files likely touched:**
- `.github/workflows/ci.yml`

**Estimated scope:** XS (1 file)

---

## Task 2: Add the 60 s demo-keyed TTL cache to `/api/quality`

**Description:** Implement the approved cache requirement in `webapp/app.py`: 60 s TTL, keyed by `demo`, process-local, successful reports only. Inject `quality_ttl` and `clock` through `create_app` for deterministic tests.

**Acceptance criteria:**
- [x] Test-first: a second request within the TTL returns the cached report without another `fetch_graph`/validation; `demo=false` and `demo=true` have independent cache entries; a request at/after TTL expiry re-fetches; a store or validation error is not cached and the next request retries.
- [x] Response JSON and the `QualityReport` OpenAPI model are unchanged.
- [x] Existing `test_the_graph_is_refetched_every_request` is replaced/updated to assert the new spec behavior (cache hit within TTL, refetch after expiry).

**Verification:** `uv run --frozen pytest tests/webapp/test_quality.py -q`; full `tests/webapp` suite.

**Dependencies:** None

**Files likely touched:**
- `webapp/app.py`
- `tests/webapp/test_quality.py`

**Estimated scope:** S (2 files)

---

## Task 3: Implement cache loading/validation and graph enrichment core

**Description:** Create `enrichment/__init__.py` with `load_cache` and `enrich_graph` per SPEC-enrichment: exact header/column validation, duplicate/empty/malformed `qid` errors with row and column, matched skills get `owl:sameAs` + optional `rdfs:comment`, unmatched skills are reported and untouched.

**Acceptance criteria:**
- [x] Test-first: duplicate `skill_label`, empty `skill_label`/`qid`, malformed `qid`, and missing required columns fail with row and column; empty optional metadata is accepted.
- [x] Matching labels add exactly one `owl:sameAs` to `http://www.wikidata.org/entity/<qid>` and one `rdfs:comment` only when description is non-empty; existing label/type/other triples stay intact; unmatched skills gain no triple and are reported; the input graph is not mutated.
- [x] Tests use the fictional `tests/enrichment/fixtures/skills.csv` and never touch the network.

**Verification:** `uv run --frozen pytest tests/enrichment/test_enrich.py -q`

**Dependencies:** None

**Files likely touched:**
- `enrichment/__init__.py`
- `tests/enrichment/fixtures/skills.csv`
- `tests/enrichment/test_enrich.py`

**Estimated scope:** S (3 files)

---

## Task 4: Add the offline enrich CLI and tracked skill cache

**Description:** Create `enrichment/enrich.py` (`python -m enrichment.enrich`) with the spec flags/defaults, using the core functions and `pipeline.build_graph.serialize_graph` for deterministic sorted Turtle. Seed `enrichment/cache/wikidata_skills.csv` with the three confirmed Q-IDs.

**Acceptance criteria:**
- [x] CLI accepts `--input`, `--cache`, `--output` with spec defaults; writes matched triples, prints matched and unmatched skills, exits 0 for unmatched skills, and fails without writing output on invalid input/cache.
- [x] Refuses to overwrite the input path (`--output` equal to `--input`) with a non-zero exit and no output.
- [x] Identical input and cache produce byte-identical Turtle; the enriched `ontology/examples/sample.ttl` conforms to all SHACL shapes with zero violations and warnings.
- [x] `enrichment/cache/wikidata_skills.csv` contains the header plus the three confirmed rows (Data Analysis/Q1988917, Project Management/Q179012, Python/Q28865) and parses with `load_cache`.

**Verification:** `uv run --frozen pytest tests/enrichment -q`; manual CLI on `ontology/examples/sample.ttl` to a scratch path followed by `python -m validation`.

**Dependencies:** Task 3

**Files likely touched:**
- `enrichment/enrich.py`
- `enrichment/cache/wikidata_skills.csv`
- `tests/enrichment/test_enrich.py`

**Estimated scope:** M (3 files)

---

## Task 5: Add the on-demand refresh command

**Description:** Create `enrichment/refresh.py` (`python -m enrichment.refresh`) that reads and validates the cache, fetches each Q-ID's English label, description, and revision from the Wikidata Action API, and rewrites the cache only after every row succeeds.

**Acceptance criteria:**
- [x] Test-first: requests use `https://www.wikidata.org/w/api.php` with `action=wbgetentities`, `ids=<qid>`, `props=labels|descriptions|info`, `languages=en`, `format=json`, and a descriptive `User-Agent`; response values populate `wikidata_label`, `description`, `revision`, and an injected `retrieved` ISO date.
- [x] Non-2xx, transport, malformed/error responses, and invalid cache rows raise actionable errors and leave the cache bytes unchanged.
- [x] Tests patch `urllib.request.urlopen`; no live network in pytest/CI.

**Verification:** `uv run --frozen pytest tests/enrichment -q`; full suite.

**Dependencies:** Task 3

**Files likely touched:**
- `enrichment/refresh.py`
- `tests/enrichment/test_refresh.py`

**Estimated scope:** S (2 files)

---

## Task 6: Document enrichment, populate the tracked cache, and record provenance

**Description:** Add the enrichment guide with source, endpoint, CC0 1.0 licence, retrieval date, query, cache contract, and commands; run the manual refresh once against live Wikidata to populate the tracked cache metadata; mark enrichment implemented in README, capability map, and spec evidence.

**Acceptance criteria:**
- [x] `docs/enrichment.md` records Wikidata as source, CC0 1.0, endpoint `https://www.wikidata.org/w/api.php`, query parameters, retrieval date 2026-12-15, cache columns, run commands, and match/unmatched behavior.
- [x] `enrichment/cache/wikidata_skills.csv` is populated with refreshed labels, descriptions, revisions, and retrieval date, and parses with `load_cache` (if the live refresh fails, record the confirmed labels/descriptions and note the partial refresh).
- [x] README module table shows enrichment implemented with the guide link; `SPEC-enrichment.md` success criteria carry evidence; `CAPABILITY-MAP.md` marks enrichment implemented.

**Verification:** manual `python -m enrichment.refresh` + `python -m enrichment.enrich` on a scratch output; link check; inspect cache diff.

**Dependencies:** Tasks 4, 5

**Files likely touched:**
- `docs/enrichment.md` (new)
- `enrichment/cache/wikidata_skills.csv`
- `README.md`
- `specs/SPEC-enrichment.md`
- `specs/CAPABILITY-MAP.md`

**Estimated scope:** M (5 files)

---

## Task 7: Sync CI and quality-cache docs/spec evidence

**Description:** Update the web-app guide/spec for the implemented cache and the pnpm workspace spec for the added CI job, replacing "implementation pending" wording with evidence.

**Acceptance criteria:**
- [x] `docs/web-app.md` describes the 60 s demo-keyed cache accurately; no "implementation pending" or "deferred" caching text remains.
- [x] `SPEC-web-app.md` success criterion 9 is marked met with the test evidence.
- [x] `SPEC-pnpm-workspace.md` records the CI frontend job as implemented with the actionlint/local evidence (and CI verification once a PR runs).

**Verification:** grep for stale cache/CI wording; link check; `git diff` review.

**Dependencies:** Tasks 1, 2

**Files likely touched:**
- `docs/web-app.md`
- `specs/SPEC-web-app.md`
- `specs/SPEC-pnpm-workspace.md`

**Estimated scope:** S (3 files)

---

## Task 8: Update architecture, C4 diagrams, and AGENTS status

**Description:** Update the architecture module table and quality-flow description, update `docs/architecture.dsl` for implemented enrichment and the quality cache, regenerate `docs/c4/README.md` with `docs/c4/export.sh`, and update the AGENTS status line.

**Acceptance criteria:**
- [x] `docs/architecture.dsl` marks Skill Enrichment as implemented with `enrichment/` and describes the quality cache; regenerated `docs/c4/README.md` has no "approved, not implemented" or "Draft" enrichment text.
- [x] `docs/architecture.md` lists `enrichment/` as implemented and describes the 60 s quality cache.
- [x] `AGENTS.md` records all six modules implemented; tracked markdown links pass.

**Verification:** `sh docs/c4/export.sh`; markdown link check; grep for stale enrichment/cache wording.

**Dependencies:** Tasks 2, 5, 6

**Files likely touched:**
- `docs/architecture.dsl`
- `docs/c4/README.md` (generated)
- `docs/architecture.md`
- `AGENTS.md`

**Estimated scope:** S (4 files)

---

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| CI action versions drift or workflow YAML stays unverified until push | Med | Pin `pnpm/action-setup@v6.1.1` and `actions/setup-node@v7.2.0` (latest verified tags), run `actionlint`; confirm the job on a PR run if requested |
| TTL tests depend on wall-clock time | Low | Inject `clock` and `quality_ttl` into `create_app`; fake clock only, no sleeps |
| Editable/command output not deterministic or overwrites input | Med | Reuse `serialize_graph`, compare bytes across two runs, reject output==input and write only after success |
| Refresh writes partial data on failure | High | Build all updated rows in memory, raise on any failure, write once at the end; test byte-identical cache on failures |
| Live refresh fails or API shape differs | Med | Test response parsing offline; if live refresh fails, fall back to confirmed labels/descriptions and document it; never run in pytest/CI |
| CI job cannot be observed locally | Med | `actionlint` + local `pnpm typecheck && pnpm build`; final verification on PR if pushed |
| PR diff includes unpushed `main` commits | Low | Push `main` first (with confirmation) before opening the feature PR |

## Open Questions

None blocking. The live cache refresh in Task 6 is an explicit manual network command; if it fails, the fallback keeps the cache valid with the confirmed Q-IDs and documented provenance.

## AI Usage

Generative AI (Command Code) drafted this plan from the approved specs, the confirmed 2026-12-15 decisions, and the repository context; the repo owner reviews and approves it before implementation.
