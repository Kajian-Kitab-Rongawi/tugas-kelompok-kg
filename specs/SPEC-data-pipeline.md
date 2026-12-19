# Spec: data-pipeline — V2

Status: **Approved — revised Wikidata source contract approved by the team on 2026-12-07.** Revision 2026-12-07 replaces the Kaggle Egypt E-Commerce source with Wikidata. Code, tests, ontology, SHACL shapes, and queries are unchanged in this revision.

Module id: `data-pipeline` (see the [capability map](CAPABILITY-MAP.md)). Depends on the [ontology module](SPEC-ontology.md).

Related: [project guide](../README.md) · [capability map](CAPABILITY-MAP.md) · [ontology schema](../ontology/hr.ttl) · [SHACL shapes](../shapes/hr-shapes.ttl) · [ontology reference](../docs/ontology.md) · [archived implementation plan](../docs/archive/tasks/plan-data-pipeline.md).

## Objective

Build a repeatable local pipeline that reads a local snapshot of Wikidata employment statements, creates RDF conforming to the [ontology schema](../ontology/hr.ttl), adds deterministic synthetic reporting, project, skill, and flag data, and loads the graph into a local Oxigraph store.

The pipeline serves developers of the `queries` module. It must provide the data patterns needed to test CQ1-CQ5, but writing or evaluating the CQ SPARQL queries remains the responsibility of `queries`.

## Selected source and licence

- Source: **Wikidata**, licensed **CC0 1.0** (public-domain dedication), queried through the Wikidata Query Service (WDQS) SPARQL endpoint `https://query.wikidata.org/sparql`.
- CC0 imposes no attribution requirement, but the pipeline still records the source, retrieval date, query, and endpoint in tracked documentation for provenance. No share-alike obligation applies to adapted output.
- The source data is public and about real people and real organisations. The fetched snapshot and the generated graph stay local and git-ignored; the repository never stores them.
- **Snapshot fingerprint (resolved 2026-12-19).** Because the fetch query has a `LIMIT` and no `ORDER BY`, and Wikidata changes over time, a later fetch can return different rows. Instead of committing the snapshot, each reference snapshot is identified in [`docs/data-pipeline.md`](../docs/data-pipeline.md) by its retrieval date, `--limit`, data-row count, the SHA-256 of the CSV file, and the SHA-256, triple count, and entity counts of the graph built from it with `--seed 42`. Both files have the same bytes on every operating system: the fetcher writes `\r\n` itself, and `build_graph` writes LF (amended 2026-12-19; before that it wrote platform line endings, so graph hashes taken on Windows and Linux differed). The fingerprint holds no personal data. A teammate who computes the same CSV hash has the same snapshot and must get the same graph; a different hash explains different numbers. The fetcher writes `\r\n` line endings with `newline=""`, so the hash does not depend on the operating system.
- Core Wikidata properties:

| Property | Meaning | Role in this pipeline |
|---|---|---|
| `wdt:P6634` | LinkedIn personal profile ID | Selects `hr:Employee` entities. |
| `wdt:P4264` | LinkedIn company or organization ID | Selects `hr:Company` entities. **This is a company LinkedIn ID, not a manager relationship.** |
| `p:P108` / `ps:P108` | Employer statement / employer value | Produces one `hr:Employment` per statement and its `hr:atCompany` link. |
| `pq:P580` | Start time qualifier | Required. Statements without `P580` are filtered out in the SPARQL query. |
| `pq:P582` | End time qualifier | Optional. Absent means ongoing employment; never invent an `endDate`. |
| `pq:P39` | Position held qualifier on the `P108` statement | Optional. Its English label maps to `hr:jobTitle` and the `hr:Position` label. |

- Selection rule: an **Employee** is a person with `P6634` who has at least one `P108` statement with `P580`; a **Company** is an employer value of such a statement that itself has `P4264`. Rows whose employer has no `P4264` are excluded by the query.
- One CSV row represents one `P108` statement (with one optional `P39` label). A statement with several `P39` qualifiers yields duplicate rows; the builder deduplicates them (see Normalization).
- The scoped query, written against the WDQS endpoint, has this shape:

```sparql
SELECT ?person ?personLabel ?personLinkedIn ?company ?companyLabel ?companyLinkedIn
       ?startDate ?endDate ?roleLabel WHERE {
  ?person wdt:P6634 ?personLinkedIn ;
          p:P108 ?statement .
  ?statement ps:P108 ?company ;
             pq:P580 ?startDate .
  FILTER(isLiteral(?startDate))
  ?company wdt:P4264 ?companyLinkedIn .
  OPTIONAL { ?statement pq:P582 ?endDate }
  FILTER(!BOUND(?endDate) || isLiteral(?endDate))
  OPTIONAL {
    ?statement pq:P39 ?position .
    ?position rdfs:label ?roleLabel .
    FILTER(LANG(?roleLabel) = "en")
  }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}
LIMIT 2000
```

- The query is deliberately unordered. WDQS sorts the whole employer join for an `ORDER BY`, which exceeds its query timeout and returns HTTP 504. The fetcher instead sorts the downloaded rows by `person`, `company`, `startDate`, `endDate` before writing, so the snapshot order stays deterministic without putting the sort on the endpoint.

- The endpoint is queried on demand only. The result is frozen to a local UTF-8 CSV snapshot before any build; the builder never contacts the network.

## Two-step pipeline

### Step 1 — On-demand fetcher (`pipeline/fetch_wikidata.py`)

- Python standard library only (`urllib.request`, `urllib.parse`); no HTTP client dependency.
- Sends a descriptive `User-Agent` header identifying the project, per the WDQS user-agent policy, and requests `Accept: text/csv`.
- Runs the scoped SPARQL query above with:
  - `--limit` (default `2000`) — row cap passed to the query;
  - `--output` (default `data/raw/wikidata_linkedin.csv`) — snapshot path.
- Writes a UTF-8, comma-delimited CSV with a header row, sorted by `person`, `company`, `startDate`, `endDate`, and creates the output directory when missing. A non-2xx response or a transport error fails with an actionable message; nothing is written on failure.
- Never runs during `pytest`, CI, or the offline build. It is a manual, explicit command.
- The snapshot directory `data/raw/` is inside the git-ignored `data/` tree.

### Step 2 — Offline builder (`pipeline/build_graph.py`)

- Reads the local UTF-8 CSV snapshot with `csv.DictReader`, validates and normalizes it, then emits Turtle.
- Flags: `--input` (required), `--output` (default `data/generated/hr.ttl`), `--seed` (default `42`).
- Performs no network access, starts no Docker, and imports no HTTP library.
- Fails before writing any output when validation or a structural invariant fails, so a partial or empty graph is never left behind.

## Data contract and RDF mapping

The builder reads exactly these nine columns. Extra columns are tolerated and ignored; no other column contributes triples.

| CSV column | Source meaning | RDF mapping |
|---|---|---|
| `person` | Person entity URI (contains a Q-ID) | Stable `hr:Employee` IRI derived from the Q-ID; `rdf:type hr:Employee`. No literal identifier is emitted. |
| `personLabel` | English person label | `rdfs:label` on the Employee. |
| `personLinkedIn` | LinkedIn profile ID | Validated as part of the source contract; **not emitted**, because the ontology declares no external-ID property. |
| `company` | Employer entity URI (contains a Q-ID) | Stable `hr:Company` IRI derived from the Q-ID; `rdf:type hr:Company`. |
| `companyLabel` | English company label | `rdfs:label` on the Company. |
| `companyLinkedIn` | Company LinkedIn ID | Validated and retained only as provenance; **not emitted**, for the same reason. |
| `startDate` | `P580` value | `hr:startDate` on the Employment, an `xsd:date`. Required. |
| `endDate` | `P582` value, or empty | `hr:endDate` on the Employment, an `xsd:date`. Empty means ongoing and emits no `endDate`. |
| `roleLabel` | English `P39` label, or empty | `hr:jobTitle` on the Employment when non-empty; also the `rdfs:label` of the `hr:Position` linked with `hr:hasPosition`. Empty means no `jobTitle`, and the Position label falls back to the synthetic role pool. |

The position link is constrained: **at most one ongoing (no `endDate`) Employment per Employee** may carry `hr:hasPosition`. The elected Employment is the ongoing one with the latest `startDate`; equal start dates break the tie by ascending Employment IRI. The Position label is the real `roleLabel` when present, otherwise a deterministic synthetic role label, so Positions exist even though `P39` is sparse in Wikidata. This keeps `SingleCurrentPositionShape` (`sh:Warning`) satisfied without contradicting source data.

The graph uses only classes and properties declared in `ontology/hr.ttl`. It must cover the ontology spec's structural patterns: a reporting chain, dated external Employment, shared Project participation, overlapping Employment, an ongoing Employment without `endDate`, a Project with an `hr:hasLead` Employee who also collaborates on it, and a key Position with a required Skill and a qualified candidate. It never stores a derived duration, a materialized transitive `reportsTo` edge, or another shortcut.

## Validation and normalization

Before any triple is emitted:

- The header row exists, contains no duplicate column names, and contains all nine required columns.
- Every row has exactly the header's field count (no surplus values).
- `person`, `personLabel`, `personLinkedIn`, `company`, `companyLabel`, `companyLinkedIn`, and `startDate` are non-empty after trimming.
- `person` and `company` are Wikidata entity URIs whose last path segment matches `Q[1-9][0-9]*`.
- `startDate` and `endDate` are ISO 8601 dates (`YYYY-MM-DD`) or date-times (for example `YYYY-MM-DDTHH:MM:SSZ`). Anything else is invalid.
- `startDate <= endDate` when `endDate` is present.
- Errors raise a single `ValueError` naming the CSV row number (header is row 1) and the field, for example `row 4, field 'startDate': ...`. Invalid input is never silently dropped or repaired.

Normalization, in order:

1. **Stable IRIs.** Employee `hr:employee-<QID>`, Company `hr:company-<QID>`, Employment `hr:employment-<personQID>-<companyQID>-<startYYYYMMDD>-<endYYYYMMDD|ongoing>`, Position `hr:position-<slug of roleLabel>`; a stable hash suffix resolves slug collisions. Synthetic resources use the same deterministic scheme.
2. **Dates.** Reduce every date-time to its date component and emit `xsd:date` (`YYYY-MM-DD`); a missing `endDate` stays absent.
3. **Deduplication.** After normalization, rows with the same `(person, company, startDate, endDate)` produce one Employment. The `roleLabel` is the first non-empty value in input row order; if all are empty, the Employment has no `jobTitle`.
4. **Position election.** Apply the at-most-one-ongoing rule described above before emitting `hr:hasPosition`. When the elected Employment has no `roleLabel`, label its Position from the synthetic role pool.
5. **Deterministic enrichment.** Apply the fixed seed to the synthetic layer only.

## Real vs. seeded synthetic layer

**Real, from the Wikidata snapshot:**

- `hr:Employee` and `hr:Company` for every accepted row, labelled from `personLabel` and `companyLabel`. Multiple real companies replace the former single `Example Organization`.
- `hr:Employment` per deduplicated row, with `hr:atCompany`, `hr:startDate`, optional `hr:endDate`, optional `hr:jobTitle`, and the elected `hr:Position` (its label is the real `roleLabel` when present).

**Synthetic, deterministic with the fixed seed, byte-identical for identical input:**

- `hr:reportsTo` — a deterministic, acyclic reporting forest among Employees who share a Company. Each Employee has at most one manager. The lexicographically smallest Company with at least three Employees anchors one three-level chain; the remaining Employees join the smallest Company IRI they share, ordered by Employee IRI. If no Company has at least three Employees, the build fails with an actionable error (increase `--limit`) rather than dropping the invariant.
- `hr:Project`, `hr:collaboratedOn`, `hr:hasLead` — each Project has at least two collaborators, and every lead is also a collaborator on that Project.
- `hr:Skill`, `hr:hasSkill`, `hr:requiresSkill` — a small deterministic skill set attached to Employees and required by Positions.
- `hr:Position` fallback — when an Employee's elected ongoing Employment has no `roleLabel`, the builder assigns a deterministic synthetic role label from a fixed pool, so Positions exist even though `P39` is sparse. A real `roleLabel` always wins and is never overwritten.
- `hr:isManagerial` — true on at least one Employment.
- `hr:isKeyPosition` — true on at least one Position that has at least one `hr:requiresSkill` and at least one qualified candidate. If the snapshot yields no ongoing Employment at all, the build fails with an actionable error (increase `--limit`) rather than dropping the invariant.
- `hr:OrgUnit` / `hr:belongsTo` — a small seeded set of shared organisational units, with each Employee linked to exactly one, emitted only to keep the declared ontology terms exercised. They are not derived from Wikidata and are not queried by CQ1-CQ5.

The generated records are demonstrative, not claims about the real people in the snapshot. Synthetic triples must never overwrite or contradict a source-backed value.

## Tech Stack

- Python 3.11+.
- Existing dependencies only: `rdflib==7.6.0` for RDF and `pytest==9.2.0` for tests. Use the Python standard library for CSV, dates, hashing, random, and HTTP; do not add a dependency without approval.
- Oxigraph 0.5.13 in Docker Compose using `ghcr.io/oxigraph/oxigraph:0.5.13` ([upstream release](https://github.com/oxigraph/oxigraph/releases/tag/v0.5.13)); do not use `latest`. Persist its store in a local Docker volume mounted at `/data`. The server listens on `0.0.0.0:7878` inside the container, while Compose publishes it only on the host at `127.0.0.1:7878` (`127.0.0.1:7878:7878`).
- RDF output: Turtle, using the namespace and schema in `ontology/hr.ttl`. The writer must sort triples (or otherwise guarantee stable order) and write LF (`\n`) line endings on every operating system, so the same input and seed yield byte-identical files on Windows, macOS, and Linux.

## Commands

These commands define the V2 interface to implement:

```sh
# Setup (existing project dependencies)
python -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt

# Step 1 — fetch the Wikidata snapshot on demand (network; never in tests or CI)
python -m pipeline.fetch_wikidata --limit 2000 --output data/raw/wikidata_linkedin.csv

# Step 2 — build a deterministic RDF graph from the local snapshot (offline)
python -m pipeline.build_graph --input data/raw/wikidata_linkedin.csv --output data/generated/hr.ttl --seed 42

# Unit tests (offline; no Docker, Oxigraph, Wikidata, or network access)
pytest tests/pipeline -v

# Start / stop local Oxigraph
docker compose up -d
docker compose down

# Replace the local Oxigraph default graph with the generated Turtle graph
python -m pipeline.load_graph --input data/generated/hr.ttl --endpoint 'http://localhost:7878/store?default'
```

The loader must replace the default graph rather than append triples by sending HTTP `PUT` with `Content-Type: text/turtle` to the Oxigraph Graph Store Protocol endpoint. Rerunning it must not duplicate data or leave stale triples. The Compose port must be published only on host loopback. The raw snapshot (`data/raw/`) and generated graph (`data/generated/`) are local and ignored.

The loader's endpoint precedence is: an explicit `--endpoint` wins; otherwise `HR_OXIGRAPH_ENDPOINT` (the store's `/query` URL, the same variable `webapp.graph.StoreClient` uses) is converted by keeping its scheme and host and setting the path to `/store` and the query to `default`; otherwise `DEFAULT_ENDPOINT`. An unset or empty variable means the default. `main()` reads the variable at call time and `--endpoint` defaults to `None`, so importing the module never depends on the environment. This amendment was approved by the repo owner on 2026-12-15.

## Project Structure

```text
specs/
  SPEC-data-pipeline.md       → This specification
pipeline/
  fetch_wikidata.py           → On-demand WDQS fetch into data/raw/; never used by tests
  build_graph.py              → CSV validation, normalization, RDF construction, synthetic enrichment
  load_graph.py               → Replace the local Oxigraph default graph from Turtle
  __init__.py

data/                          → Local generated output; ignored by git
  raw/wikidata_linkedin.csv    → Fetched Wikidata snapshot
  generated/hr.ttl             → Built graph

docker-compose.yml             → Local Oxigraph service and persistent store

docs/
  data-pipeline.md             → Provenance, input preparation, local run instructions, and verification record

tests/
  pipeline/
    fixtures/wikidata_employment.csv → Small hand-authored fictional snapshot, never fetched from Wikidata
    test_fetch_wikidata.py           → Fetcher request construction and response handling, offline
    test_build_graph.py              → Validation, normalization, mapping, determinism, and CQ patterns
    test_load_graph.py               → Loader request construction, tested without a live endpoint
    test_shacl_conformance.py        → Offline pySHACL gate on the fixture-built graph
```

## Code Style

Keep the builder narrow: validate and normalize the input before serialization, use stable resource IRIs, and report the CSV row and field for invalid values. Follow the existing ontology module's English identifiers and pytest conventions.

```python
employee = employee_iri(qid(row["person"]))
graph.add((employee, RDF.type, HR.Employee))
graph.add((employee, RDFS.label, Literal(row["personLabel"].strip())))
graph.add((employee, HR.hasEmployment, employment))
```

## Testing Strategy

Tests use `pytest` and the already-installed `rdflib`. The fixture is a small, hand-authored, fictional CSV with the nine-column contract; it must not be copied from Wikidata and its Q-IDs are never dereferenced. Tests run fully offline and do not import or invoke `fetch_wikidata`, start Oxigraph, or use Docker.

- Validate missing/duplicate headers, empty required fields, malformed entity URIs, invalid date and date-time strings, and `startDate > endDate`, each failing with the row number and field.
- Assert both ISO date and ISO date-time inputs normalize to the same `xsd:date`, and that an empty `endDate` emits no `hr:endDate`.
- Assert duplicate `(person, company, startDate, endDate)` rows collapse to one Employment and pick the first non-empty `roleLabel`; assert the at-most-one-ongoing `hr:hasPosition` election.
- Assert the RDF uses only terms declared by `ontology/hr.ttl`, matches property domain/range expectations, and does not emit LinkedIn IDs or any undeclared literal.
- Assert the real layer keeps multiple companies, and the synthetic layer produces an acyclic reporting forest with a three-level chain, projects whose leads also collaborate, skills, and the required flags.
- Assert identical input and seed produce byte-identical Turtle, and that invalid input fails before any output file is written.
- Assert the generated graph contains the CQ1-CQ5 structural patterns listed above, including a three-level reporting chain.
- Test loader request construction without a live endpoint. Manually smoke-test the Compose service and Graph Store Protocol replacement during module verification; this is not part of the offline pytest run.

No reasoner or network access is used by the automated tests; pySHACL runs offline against the local shapes as the pipeline's conformance gate.

## Boundaries

- **Always:**
  - Match the approved ontology; do not add ontology terms in this module.
  - Use only the nine allowlisted snapshot columns and only those Wikidata properties.
  - Keep the snapshot in ignored `data/raw/` and the generated graph under ignored `data/generated/`; tests use only hand-authored fictional data.
  - Validate and normalize identifiers, dates, and ranges before emitting a graph.
  - Keep generation deterministic, sort serialized triples, and include source provenance and the CC0 licence in tracked documentation.
  - Send the descriptive `User-Agent` and respect WDQS rate limits on the on-demand fetch.
  - Record the fingerprint of every snapshot whose numbers are cited in the docs, as described under [Selected source and licence](#selected-source-and-licence).
- **Ask first:**
  - Adding dependencies, changing the Wikidata properties, query scope, or licence, or adding another source.
  - Changing the synthetic split between source-backed employment and generated reporting/project/skill data.
  - Exposing Oxigraph beyond host loopback.
- **Never:**
  - Run `fetch_wikidata` in `pytest`, CI, or the offline build.
  - Commit the Wikidata snapshot or generated graph; both describe real people.
  - Infer `hr:reportsTo` from `P4264`; that property is a company LinkedIn ID.
  - Synthesize an `endDate` when `P582` is absent, or silently discard invalid rows.
  - Use a reasoner or network access in automated tests; SHACL runs offline against local shapes only.

## Success Criteria

1. The on-demand fetcher writes a UTF-8 CSV with exactly the nine contract columns to `data/raw/`, and no fetch runs during `pytest` or CI.
2. The builder reads only the snapshot columns, rejects invalid headers, values, dates, and date ranges with a row and field, and writes no partial output on failure.
3. Q-ID IRIs are stable and collision-safe; ISO date-times normalize to `xsd:date`; duplicate `P108`/`P39` rows collapse deterministically; at most one ongoing Employment per Employee carries `hr:hasPosition`.
4. The real layer maps Employees, multiple Companies, and Employments as specified, emits no undeclared LinkedIn literals, and never invents an `endDate`.
5. The synthetic layer is deterministic, acyclic, contains a three-level reporting chain and the required project, skill, and flag patterns, and stores no duration or transitive reporting edge.
6. Identical snapshot bytes and seed produce byte-identical Turtle, with LF line endings on every operating system.
7. The generated Turtle parses with `rdflib`, uses no undeclared ontology terms, and conforms to every shape in `shapes/hr-shapes.ttl` with zero violations and zero warnings in the pipeline's offline pySHACL conformance test.
8. Loading replaces, rather than appends to, the local Oxigraph default graph using HTTP `PUT` to `/store?default`; Compose publishes only `127.0.0.1:7878` and persists the store in a local volume.
9. `pytest tests/pipeline -v` passes without Oxigraph, Docker, Wikidata, or network access.
10. The tracked documentation records the WDQS endpoint, query, retrieval date, and CC0 1.0 licence; no snapshot or generated graph enters version control.

## Out of Scope (Deferred)

- Kaggle, the Egypt E-Commerce dataset, and any other source dataset.
- Periodic refresh, scheduled fetches, incremental updates, or committing a frozen snapshot.
- Live WDQS queries at build or test time.
- Linking Skills to Wikidata (`enrichment` module) or any other external enrichment.
- Deriving manager relationships from Wikidata; no such relation exists in the selected properties.
- Real HR data, production deployment, access control, or a custom UI.
- Implementing the CQ SPARQL queries or changing the ontology or SHACL shapes.

## Open Questions

None. ~~Whether the course submission should commit a small frozen snapshot for reproducibility.~~ **Resolved 2026-12-19 (backlog T2):** no. The snapshot describes real people, and committing it would break the boundary above. Reproducibility comes from the recorded snapshot fingerprint instead, plus the deterministic build and the fictional fixtures that tests and CI use.

## AI Usage

Generative AI assisted with the Wikidata source research, property mapping, this revision of the specification, the 2026-12-15 loader endpoint amendment, and the 2026-12-19 snapshot-fingerprint resolution. The project team approves the source contract and the synthetic/real data split before implementation.
