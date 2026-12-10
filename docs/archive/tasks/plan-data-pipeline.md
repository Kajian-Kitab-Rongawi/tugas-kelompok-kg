# Data-Pipeline Implementation Plan

> **For agentic workers:** implement this plan slice by slice with `incremental-implementation` and `test-driven-development`, as required by [`AGENTS.md`](../../../AGENTS.md).

**Goal:** Build a repeatable two-step pipeline that fetches a small Wikidata employment snapshot on demand, then offline converts it into ontology-conformant RDF with deterministic synthetic reporting, project, and skill data, and loads it into local Oxigraph.

**Architecture:** Step 1 is a standalone, manually invoked WDQS fetcher that freezes results to `data/raw/wikidata_linkedin.csv`. Step 2 is an offline builder that validates and normalizes the snapshot, emits source-backed Employee/Company/Employment triples, adds seeded synthetic enrichment, writes deterministic Turtle, and passes the SHACL shapes. A separate loader replaces the local Oxigraph default graph through the Graph Store Protocol.

**Tech Stack:** Python 3.11+, standard library, `rdflib==7.6.0`, `pytest==9.2.0`, `pyshacl==0.40.2`, Docker Compose, `ghcr.io/oxigraph/oxigraph:0.5.13`.

**Spec:** [`SPEC-data-pipeline.md`](../../../specs/SPEC-data-pipeline.md), approved 2026-12-07.

**Navigation:** [README](../../../README.md) · [Capability map](../../../specs/CAPABILITY-MAP.md) · [Agent instructions](../../../AGENTS.md) · [Revision summary](../../../docs/data-pipeline-wikidata-revision.md)

## Global Constraints

- Work only against the approved nine-column snapshot contract; never emit LinkedIn IDs or undeclared terms.
- Fetch Wikidata only through the explicit `pipeline.fetch_wikidata` command. It never runs during `pytest`, CI, or `pipeline.build_graph`.
- Create the acceptance fixture in the test suite first, then build the source pieces needed to pass it.
- Do not add dependencies without approval; use the current `rdflib`, `pytest`, and `pyshacl` pins.
- Use only declared terms in `ontology/hr.ttl`; generated RDF must satisfy the ontology's CQ patterns.
- Tests run offline: no Docker, Oxigraph, WDQS, or network. Fetcher tests patch `urllib.request.urlopen`.
- Keep `data/raw/` and `data/generated/` under the ignored `data/` tree. Never commit the snapshot or generated graph: both describe real people.
- Identical snapshot bytes and seed must produce byte-identical Turtle.
- Load into an Oxigraph service persisted at `/data` and published only on `127.0.0.1:7878`.

## Review Focus

- Snapshot rows are about real people; treat the snapshot and built graph as local-only artifacts.
- Q-IDs are the identity key. Reject malformed entity URIs and never derive IRIs from labels.
- `P580` is required, `P582` is optional. Absence of `P582` means ongoing; never invent an `endDate`.
- A statement with several `P39` qualifiers produces duplicate rows; deduplicate on `(person, company, startDate, endDate)` and keep the first non-empty `roleLabel` in input order.
- At most one ongoing Employment per Employee may carry `hr:hasPosition`; elect the latest `startDate` to keep `SingleCurrentPositionShape` at `sh:Warning`.
- `P4264` is a company LinkedIn ID, not a manager relation. `hr:reportsTo` comes only from the synthetic layer.
- Turtle byte stability depends on sorted serialization, not set iteration order.
- Oxigraph loading must replace the default graph rather than append; verify HTTP `PUT` semantics and smoke-test the service manually.

---

## Slice List

### Slice 1: On-demand WDQS fetcher

**Description:** Add the standalone fetcher that runs the scoped SPARQL query and freezes the CSV snapshot. No RDF and no builder work.

**Files:**
- Create: `pipeline/fetch_wikidata.py`
- Create: `tests/pipeline/test_fetch_wikidata.py`
- Modify: `pipeline/__init__.py` only if package exports are needed

**Interfaces:**
- Produces `build_query(limit: int) -> str`, returning the WDQS query with the validated integer limit.
- Produces `fetch_wikidata(limit: int, output: Path) -> None`, sending one request and writing the UTF-8 CSV snapshot.
- CLI: `python -m pipeline.fetch_wikidata --limit 2000 --output data/raw/wikidata_linkedin.csv`.

**Acceptance criteria:**
- [x] Uses only `urllib.request` and `urllib.parse`; the query is URL-encoded and sent to `https://query.wikidata.org/sparql`.
- [x] Sends a descriptive `User-Agent` and `Accept: text/csv`.
- [x] Rejects a non-positive or non-integer `--limit`; defaults are 2000 and `data/raw/wikidata_linkedin.csv`.
- [x] Writes UTF-8 CSV and creates the output directory; writes nothing on a non-2xx response or transport error.
- [x] Unit tests patch `urllib.request.urlopen` and assert method, URL/query, headers, limit, output bytes, and failure behavior. No test contacts WDQS.

**Verification:** `pytest tests/pipeline/test_fetch_wikidata.py -v`; confirm `git check-ignore data/raw/wikidata_linkedin.csv` reports the path ignored.

**Dependencies:** None.

**Estimated scope:** Small.

---

### Slice 2: Snapshot parser, validator, and normalizer

**Description:** Replace the old Kaggle reader with the nine-column Wikidata parser, validation, date normalization, deduplication, and the fictional test fixture.

**Files:**
- Modify: `pipeline/build_graph.py`
- Create: `tests/pipeline/fixtures/wikidata_employment.csv`
- Modify: `tests/pipeline/test_build_graph.py`
- Delete: `tests/pipeline/fixtures/employees.csv` once the new fixture and tests pass

**Interfaces:**
- Produces `read_wikidata_csv(path: Path) -> list[dict[str, str]]`, returning validated rows with the original column names.
- Produces `normalize_rows(rows) -> list[dict[str, str]]`, adding Q-ID-derived fields and normalized dates, deduplicating, and applying the ongoing-position election.
- Errors are `ValueError` with `row N, field 'x': message`, where the header is row 1.

**Acceptance criteria:**
- [x] Required headers are present with no duplicate names; surplus columns are ignored.
- [x] `person`, `personLabel`, `personLinkedIn`, `company`, `companyLabel`, `companyLinkedIn`, and `startDate` are non-empty.
- [x] `person` and `company` are Wikidata entity URIs ending in a valid Q-ID.
- [x] `startDate` and `endDate` accept ISO dates and date-times; date-times reduce to `xsd:date`; `startDate <= endDate` when `endDate` is present.
- [x] Duplicate `(person, company, startDate, endDate)` rows collapse to one record using the first non-empty `roleLabel` in input order.
- [x] At most one ongoing Employment per Employee is marked for `hr:hasPosition`, choosing the latest `startDate` and breaking ties by IRI.
- [x] The fixture is fictional, uses the nine-column header and non-dereferenced Q-IDs, and contains at least three Employees at one Company, an ongoing row, a closed row, and a duplicate-role case.
- [x] Invalid input fails with the row and field and never drops a relation silently.

**Verification:** Write the fixture and failing tests first; run `pytest tests/pipeline/test_build_graph.py -v`; confirm `git check-ignore data/raw data/generated` covers both output trees.

**Dependencies:** Slice 1 defines the fetched column contract; the parser itself can be built in parallel.

**Estimated scope:** Medium.

#### Checkpoint: Validated snapshot

- [x] Fetcher and parser tests pass offline.
- [x] The fixture is fictional and the old Kaggle fixture is removed.
- [x] No new dependency was added.

---

### Slice 3: RDF construction, synthetic enrichment, and SHACL conformance

**Description:** Turn normalized records into ontology-conformant RDF, add the deterministic seeded synthetic layer, expose the builder CLI, and add the offline pySHACL gate.

**Files:**
- Modify: `pipeline/build_graph.py`
- Modify: `tests/pipeline/test_build_graph.py`
- Create: `tests/pipeline/test_shacl_conformance.py`

**Interfaces:**
- Produces `build_graph(records, seed: int = 42) -> rdflib.Graph`.
- CLI: `python -m pipeline.build_graph --input data/raw/wikidata_linkedin.csv --output data/generated/hr.ttl --seed 42`.
- Produces sorted Turtle output that is byte-identical for identical input and seed.

**Acceptance criteria:**
- [x] Real layer: stable Q-ID IRIs, `rdfs:label`, multiple Companies, reified Employments, optional `jobTitle`/`endDate`, and no LinkedIn literals.
- [x] `hr:hasPosition` respects the Slice 2 election.
- [x] Synthetic layer: acyclic `reportsTo` with a three-level chain, projects whose leads also `collaboratedOn`, skills, `isManagerial`, `isKeyPosition`, and seeded `OrgUnit`/`belongsTo`.
- [x] Every synthetic triple is deterministic under the fixed seed and never contradicts a source-backed value.
- [x] No stored duration, transitive `reportsTo`, or invented termination date.
- [x] The graph uses only terms declared in `ontology/hr.ttl` and reproduces the CQ1-CQ5 structural patterns.
- [x] `build_graph` writes no output when validation or a structural invariant fails.
- [x] The pySHACL test validates the built graph against `shapes/hr-shapes.ttl` with zero violations and zero warnings, offline.

**Verification:** Write determinism and CQ-pattern assertions first; run `pytest tests/pipeline -v`; parse the output with `rdflib`; run the pySHACL conformance test.

**Dependencies:** Slice 2.

**Estimated scope:** Large.

#### Checkpoint: Complete graph

- [x] Identical input and seed produce byte-identical Turtle.
- [x] pySHACL reports zero violations and zero warnings.
- [x] No automated test contacted Oxigraph or the network.

---

### Slice 4: Oxigraph loader, end-to-end verification, and documentation

**Description:** Add the loader and complete the module with local end-to-end verification and the tracked documentation.

**Files:**
- Create: `pipeline/load_graph.py`
- Create: `tests/pipeline/test_load_graph.py`
- Create: `docker-compose.yml`
- Create: `docs/data-pipeline.md`
- Modify: `docs/architecture.dsl`
- Modify: `README.md`
- Modify: `tasks/plan.md` to record completion

**Interfaces:**
- Produces `replace_graph(turtle_path: Path, endpoint: str) -> None`, sending Turtle with HTTP `PUT`, `Content-Type: text/turtle`, to `http://localhost:7878/store?default`.
- Tests assert the request method, endpoint, content type, and payload without a live service.

**Acceptance criteria:**
- [x] Oxigraph uses the pinned `ghcr.io/oxigraph/oxigraph:0.5.13` tag, persists at `/data`, and publishes only `127.0.0.1:7878`.
- [x] The loader replaces the default graph instead of appending and is idempotent on rerun.
- [x] `docker compose config` and `pytest tests/pipeline -v` pass.
- [x] Manual end-to-end run: fetch → build → start Oxigraph → load twice → run CQ1-CQ5 against the loaded graph and record the results.
- [x] `docs/data-pipeline.md` records the WDQS endpoint, query, retrieval date, CC0 1.0 provenance, fixture preparation, and both run commands.
- [x] `docs/architecture.dsl` models Wikidata/WDQS and the fetch → build split instead of the Kaggle dataset.
- [x] `README.md` handoff and documentation table reflect the approved Wikidata pipeline.
- [x] All spec success criteria are proven; raw snapshot and generated graph remain untracked.

**Verification:** Run `docker compose config`, `pytest tests/pipeline -v`, then manually execute the fetch/build/load sequence and the CQ queries; run `git status` and `git check-ignore data/raw data/generated` to confirm nothing is staged.

**Dependencies:** Slice 3.

**Estimated scope:** Medium.

---

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| The snapshot contains real-person data | Privacy exposure | Keep `data/raw/` and `data/generated/` ignored; commit only fictional Q-IDs in fixtures. |
| WDQS is unavailable or rate-limits during a demo | No fresh snapshot | The fetch is manual; keep a local snapshot and rerun later. Build and tests never depend on the endpoint. |
| Real data lacks a company with three Employees or any `P39` position | Required CQ patterns missing | Fail with an actionable "increase `--limit`" error; verify the chosen snapshot before building. |
| Multiple `P39` qualifiers duplicate rows | Duplicate Employments or unstable roles | Deduplicate on the normalized key and pick the first non-empty role in input order. |
| Duplicate ongoing Employments carry Positions | `SingleCurrentPositionShape` warning | Elect the latest ongoing Employment per Employee before emitting `hr:hasPosition`. |
| Unsorted Turtle output drifts between runs | Determinism criterion fails | Sort triples before serialization and test byte equality. |
| Loader appends rather than replaces | Duplicate or stale triples | Require HTTP `PUT` semantics and load twice during verification. |

## Open Questions

- Whether the course submission should commit a small frozen snapshot for reproducibility. Currently no: the snapshot describes real people and stays local.

## AI Usage

Generative AI assisted with rewriting this plan for the approved Wikidata source contract. The project team reviews and approves the plan before implementation.
