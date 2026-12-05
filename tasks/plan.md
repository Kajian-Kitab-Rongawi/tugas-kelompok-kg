# Data-Pipeline Implementation Plan

> **For agentic workers:** implement this plan task by task with `incremental-implementation` and `test-driven-development`, as required by [`AGENTS.md`](../AGENTS.md).

**Goal:** Build a repeatable local pipeline that converts the selected Employees CSV plus deterministic synthetic enrichment into ontology-conformant RDF and loads it into local Oxigraph.

**Architecture:** Manually supplied Employees CSV is validated, mapped to source-backed organization/current-role triples, enriched with deterministic synthetic work history, projects, and skills, then serialized to Turtle. A separate loader replaces the local Oxigraph default graph through the Graph Store Protocol.

**Tech Stack:** Python 3.11+, standard library, `rdflib==7.6.0`, `pytest==9.2.0`, Docker Compose, `ghcr.io/oxigraph/oxigraph:0.5.13`.

**Spec:** [`SPEC-data-pipeline.md`](../specs/SPEC-data-pipeline.md), approved by the human reviewer. This plan decomposes the approved requirements.

**Navigation:** [README](../README.md) · [Capability map](../specs/CAPABILITY-MAP.md) · [Agent instructions](../AGENTS.md)

## Global Constraints

- Begin implementation only after human approval and resolution of implementation-blocking questions in Task 0.
- Do not add dependencies without approval; use the current `rdflib` and `pytest` dependencies.
- Use only the Employees table and the fields allowlisted in the spec. Never commit the Kaggle dataset, real HR data, or PII.
- Tests must run offline without Oxigraph, Docker, Kaggle, a reasoner, or SHACL.
- Use the approved schema in `ontology/hr.ttl`; generated RDF must satisfy the ontology's CQ patterns.
- Keep the full dataset under ignored `Egypt/` and generated files under ignored `data/`; load into an Oxigraph service persisted at `/data` and published only on `127.0.0.1:7878`.

## Review Focus

- The local CSV uses the literal status header `is_acActiveive`, while the Kaggle description says `is_active`; the draft records the local header and values. Update the source contract if the file changes.
- Duplicate IDs, unresolved managers, or cycles could corrupt the reporting graph; validate them before creating RDF.
- Inactive employees have no source termination date; never invent one.
- Generated IRIs or random data may be unstable across runs; assert deterministic output and collision safety.
- Oxigraph loading must replace the default graph rather than append triples; test HTTP `PUT` request semantics for `/store?default` and manually smoke-test the service.

---

## Task List

### Phase 0: Spec and source gate

### Task 0: Resolve spec approval and source contract

**Description:** Record approval of the updated data-pipeline spec. The local contract for `Egypt/Employees.csv` and the pinned Oxigraph tag are confirmed.

**Acceptance criteria:**
- [x] The human approves `SPEC-data-pipeline.md`.
- [x] The local file name, ASCII encoding, semicolon delimiter, exact headers, date format, status values, and blank `manager_id` representation are recorded in the draft; `Egypt/` is ignored by Git.
- [x] The exact Oxigraph release tag `ghcr.io/oxigraph/oxigraph:0.5.13` is confirmed in GHCR and recorded in the draft spec; do not use `latest`.
- [x] The local status-header difference from Kaggle's description is recorded in the draft before implementation.

**Verification:** Review the draft against `Egypt/Employees.csv`; verify `git check-ignore Egypt/Employees.csv` reports the ignored source and the dataset is not staged.

**Dependencies:** None.

**Files likely touched:** `.gitignore`, `specs/SPEC-data-pipeline.md`.

**Estimated scope:** Small.

### Phase 1: Offline CSV and RDF builder

### Task 1: Add CSV validation and a safe fictional test fixture

**Description:** Create the Python package entrypoint, local-data ignore rule, and hand-authored CSV fixture. Implement CSV reading and validation before any RDF is built.

**Files:**
- Create: `pipeline/__init__.py`
- Create: `pipeline/build_graph.py`
- Modify: `.gitignore`
- Create: `tests/pipeline/fixtures/employees.csv`
- Create: `tests/pipeline/test_build_graph.py`

**Interfaces:**
- Produces `read_employee_csv(path: Path) -> list[dict[str, str]]`; it returns validated rows and raises an actionable error identifying the row and field on invalid input.

**Acceptance criteria:**
- [x] Required headers, unique/non-empty IDs, names, departments, valid dates/status values, manager references, and acyclic reporting links are validated.
- [x] Empty `manager_id` is accepted; non-empty unresolved manager IDs and cycles fail clearly.
- [x] The fixture is fictional and contains a three-level reporting chain; no Kaggle rows are copied.
- [x] `data/` is ignored by Git.

**Verification:** Write the failing tests first, then run `pytest tests/pipeline/test_build_graph.py -v`; verify `git check-ignore data/source/employees.csv data/generated/hr.ttl` reports both paths ignored.

**Dependencies:** Task 0.

**Estimated scope:** Medium.

### Task 2: Map source organization and current employment to the ontology

**Description:** Build the base RDF graph from validated employee rows, using only the source fields approved in the spec.

**Files:**
- Modify: `pipeline/build_graph.py`
- Modify: `tests/pipeline/test_build_graph.py`

**Interfaces:**
- Produces `build_graph(rows: list[dict[str, str]], seed: int = 42) -> rdflib.Graph`.
- Consumes the validated rows returned by Task 1.

**Acceptance criteria:**
- [ ] Each employee has a stable IRI and `rdfs:label`; departments become shared `hr:OrgUnit` resources linked with `hr:belongsTo`.
- [ ] `manager_id` creates only direct `hr:reportsTo` links.
- [ ] Active employees receive source-backed current Employment and Position data; inactive employees remain in the graph without a fabricated end date.
- [ ] Only allowlisted fields contribute to RDF; city and salary do not appear.
- [ ] RDF types and predicates use only terms declared in `ontology/hr.ttl`.

**Verification:** Add mapping assertions before implementation; run the focused test file and parse the resulting graph with `rdflib`.

**Dependencies:** Task 1.

**Estimated scope:** Small.

### Checkpoint: Validated source graph
- [ ] CSV validation and source mapping tests pass.
- [ ] No new dependency was added.
- [ ] The test fixture contains only fictional data and the source-derived graph uses only approved fields.

### Task 3: Generate deterministic employment, project, and skill data

**Description:** Extend graph construction with synthetic prior Employment records, Projects, Skills, and required relations. Use the fixed seed and preserve the distinction between source-backed and generated values.

**Files:**
- Modify: `pipeline/build_graph.py`
- Modify: `tests/pipeline/test_build_graph.py`

**Acceptance criteria:**
- [ ] Identical input and seed produce an identical graph.
- [ ] The generated graph has the CQ2-CQ5 patterns: external and overlapping Employment, shared Project participation, key Position with required Skill, qualified candidate with managerial Employment and Skill, and a Project lead who also collaborates.
- [ ] Ongoing Employment omits `hr:endDate`; no duration, indirect manager edge, or other shortcut is stored.

**Verification:** Write deterministic-output and CQ-pattern tests first; run `pytest tests/pipeline/test_build_graph.py -v` and compare graphs for identical inputs.

**Dependencies:** Task 2.

**Estimated scope:** Medium.

### Task 4: Add the graph-build CLI and Turtle output

**Description:** Implement the documented `pipeline.build_graph` command to validate input, construct the complete graph, and serialize it to the requested output path only after successful validation.

**Files:**
- Modify: `pipeline/build_graph.py`
- Modify: `tests/pipeline/test_build_graph.py`

**Acceptance criteria:**
- [ ] `python -m pipeline.build_graph --employees ... --output ...` builds the graph using the approved input contract.
- [ ] Invalid input fails before writing a partial graph.
- [ ] Output is parseable Turtle and repeated runs with the same input produce equivalent RDF.

**Verification:** Run the CLI against the fictional fixture into a temporary path; parse the output with `rdflib` and run `pytest tests/pipeline/test_build_graph.py -v`.

**Dependencies:** Task 3.

**Estimated scope:** Small.

### Phase 2: Oxigraph loading

### Task 5: Configure local Oxigraph and idempotent graph loading

**Description:** Add the pinned `ghcr.io/oxigraph/oxigraph` Compose service with persistent storage and localhost-only port publication, plus a separate loader that replaces the Oxigraph default graph from the generated Turtle file.

**Files:**
- Create: `docker-compose.yml`
- Create: `pipeline/load_graph.py`
- Create: `tests/pipeline/test_load_graph.py`

**Interfaces:**
- Produces `replace_graph(turtle_path: Path, endpoint: str) -> None`; the loader sends Turtle using HTTP `PUT` with `Content-Type: text/turtle` to Oxigraph's Graph Store endpoint, `http://localhost:7878/store?default`.

**Acceptance criteria:**
- [ ] Oxigraph uses the pinned Task 0 release tag, persists its store in a local Docker volume mounted at `/data`, and is published only on host loopback as `127.0.0.1:7878` (`127.0.0.1:7878:7878` in Compose).
- [ ] The loader replaces the default graph with HTTP `PUT` to `/store?default` rather than appending triples.
- [ ] Loader tests verify request method, endpoint, content type, and payload without a live service.

**Verification:** Run `docker compose config`, `pytest tests/pipeline/test_load_graph.py -v`, then manually start Oxigraph, load the generated graph twice with HTTP `PUT` to `/store?default`, and confirm the graph is replaced without stale or duplicate triples.

**Dependencies:** Task 0 and Task 4.

**Estimated scope:** Medium.

### Checkpoint: Local end-to-end graph
- [ ] Offline pipeline tests pass.
- [ ] Local Oxigraph starts on host loopback `127.0.0.1:7878`, persists its store, and accepts a default-graph replacement.
- [ ] No automated test contacted Oxigraph or the network.

### Phase 3: Docs and acceptance gate

### Task 6: Document source handling and verify the module gate

**Description:** Add run and attribution instructions, connect the new documentation to the project entrypoints, and verify every pipeline success criterion before the next module begins.

**Files:**
- Create: `docs/data-pipeline.md`
- Modify: `README.md`
- Modify: `AGENTS.md`
- Modify: `specs/CAPABILITY-MAP.md`
- Modify: `specs/SPEC-data-pipeline.md` to record final status after approval and implementation

**Acceptance criteria:**
- [ ] Documentation gives manual input preparation, source attribution/licence, build/load commands, and local-only data boundaries.
- [ ] New docs are linked from the README and relevant source docs; all local Markdown links resolve.
- [ ] Raw Kaggle data and generated graph are absent from version control.
- [ ] All success criteria in the approved data-pipeline spec are proven.

**Verification:** Run `pytest tests/pipeline -v` and `pytest tests/ontology -v`; perform the local Oxigraph smoke check; run the repository's Markdown link check and `git diff --check`.

**Dependencies:** Tasks 1-5.

**Estimated scope:** Medium.

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Actual CSV headers or value formats differ from the listing | Wrong parser contract or RDF mapping | Resolve in Task 0; revise and reapprove the spec before coding. |
| CC BY-SA obligations are missed for redistributed output | Licence non-compliance | Keep source attribution in docs and obtain approval before committing or redistributing adapted output. |
| Generator does not create all required CQ patterns | Queries module cannot verify the ontology contract | Assert each pattern in offline tests before enabling Oxigraph loading. |
| Loader appends rather than replaces | Duplicate or stale triples | Require HTTP PUT semantics and verify by loading twice in Task 5. |

## Open Questions

- No unresolved questions remain; human approval was received before Task 1 implementation.

## AI Usage

Generative AI assisted with decomposing the current project direction into this task plan. The project team is responsible for reviewing and approving the plan.
