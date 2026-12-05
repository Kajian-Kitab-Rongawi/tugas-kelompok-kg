# Spec: data-pipeline — V1

Status: **Draft — pending human approval**.

Module id: `data-pipeline` (see the [capability map](CAPABILITY-MAP.md)). Depends on the [ontology module](SPEC-ontology.md).

Related: [project guide](../README.md) · [capability map](CAPABILITY-MAP.md) · [ontology schema](../ontology/hr.ttl) · [ontology reference](../docs/ontology.md) · [provisional task plan](../tasks/plan.md).

## Objective

Build a repeatable local pipeline that reads the employee table from the selected synthetic Kaggle dataset, creates RDF conforming to the [ontology schema](../ontology/hr.ttl), adds deterministic synthetic employment history, project, and skill data, and loads the graph into Apache Jena Fuseki.

The pipeline serves developers of the `queries` module. It must provide the data patterns needed to test CQ1-CQ5, but writing or evaluating the CQ SPARQL queries remains the responsibility of `queries`.

## Selected source and licence

- Dataset: [Egypt E-Commerce Simulation Dataset](https://www.kaggle.com/datasets/osamahegazy/egypt-e-commerce-simulation-dataset), by Osama Hegazy.
- The dataset is described as simulated. The project team confirms its licence is **CC BY-SA 4.0**.
- Use only the dataset's Employees table. The documented fields include `employee_id`, `full_name`, `department`, `job_title`, `hire_date`, `manager_id`, and `is_active`; the table also documents `city` and `salary`, which this pipeline must not ingest.
- The dataset is downloaded manually. No Kaggle API, network download, or dataset file is used at test time. The downloaded dataset and generated graph stay under ignored local `data/` paths by default.
- Record the source URL, creator, licence, and attribution in the pipeline documentation. Before committing or redistributing adapted output, obtain project approval and review the CC BY-SA requirements for that output.

The exact CSV filename, encoding, header spelling, date format, and `is_active` value representation must be checked from a manually downloaded copy before implementation. If they differ from the documented fields above, update this spec before coding rather than guessing.

## Data contract and RDF mapping

The pipeline reads a local CSV containing one row per employee. It uses only these source fields:

| Source field | RDF mapping |
|---|---|
| `employee_id` | Stable IRI for one `hr:Employee`; source ID is not emitted as a separate literal. |
| `full_name` | `rdfs:label` on the Employee. |
| `department` | `hr:OrgUnit` with an `rdfs:label`, linked from the Employee with `hr:belongsTo`. Equivalent department labels after trimming and case normalization map to one OrgUnit. |
| `manager_id` | Direct `hr:reportsTo` link to the referenced Employee. Empty value means no manager. Do not materialize inverse or indirect links. |
| `job_title` | `hr:jobTitle` on the Employee's current Employment; also labels its `hr:Position`, linked with `hr:hasPosition`. |
| `hire_date` | `hr:startDate` on the current Employment. Parse as a valid date. |
| `is_active` | Determines whether the source row receives a current Employment. Active rows have no `hr:endDate`; inactive rows have no source-backed current Employment. Do not invent a termination date. |

All source employees remain in the graph, including inactive employees, so valid manager links are preserved. A single stable `hr:Company` represents the simulated organisation, with the English label `Example Organization`; the dataset description does not document a company name. The IRI scheme for Employees, OrgUnits, Employment, Positions, Projects, Skills, and Companies must be deterministic and collision-safe.

The generator creates synthetic prior Employment records for CQ2-CQ5, including external-company work history and at least one managerial Employment. It also creates the Project and Skill instances and their relations. These generated records are demonstrative, not claims about actual employee histories. It must use a fixed seed so the same input produces the same RDF graph. No generated duration, transitive reporting edge, or other derived shortcut is stored.

The graph must use only classes and properties declared in `ontology/hr.ttl`. In particular, the fixture/output must cover the ontology spec's structural patterns: a reporting chain, dated external Employment, shared Project participation, overlapping Employment, an ongoing Employment without `endDate`, and a key Position with a required Skill and a qualified candidate.

## Tech Stack

- Python 3.11+.
- Existing dependencies only: `rdflib==7.6.0` for RDF and `pytest==9.2.0` for tests. Use Python standard-library CSV, date, random, and HTTP facilities; do not add a dependency without approval.
- Apache Jena Fuseki in Docker Compose, one local dataset named `hr`. Pin a supported Fuseki image tag in `docker-compose.yml`; do not use `latest`.
- RDF output: Turtle, using the namespace and schema in `ontology/hr.ttl`.

## Commands

These commands define the V1 interface to implement:

```sh
# Setup (existing project dependencies)
python -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt

# Unit tests (must not require Docker, Fuseki, Kaggle, or network access)
pytest tests/pipeline -v

# Start / stop local Fuseki
docker compose up -d
docker compose down

# Build a deterministic RDF graph from the manually downloaded Employees CSV
python -m pipeline.build_graph --employees data/source/employees.csv --output data/generated/hr.ttl

# Replace the local Fuseki default graph with the generated Turtle graph
python -m pipeline.load_graph --input data/generated/hr.ttl --endpoint 'http://localhost:3030/hr/data?default'
```

The loader must replace the default graph rather than append triples, so rerunning it does not duplicate data or leave stale triples. The Compose service must bind its port to localhost only. The generated graph and raw source live under ignored `data/` paths.

## Project Structure

```text
specs/
  SPEC-data-pipeline.md       → This specification
pipeline/
  build_graph.py              → CSV validation, RDF graph construction, synthetic enrichment
  load_graph.py               → Replace the local Fuseki default graph from Turtle
  __init__.py

data/                         → Local only; ignored by git
  source/employees.csv         → Manually downloaded Employees table
  generated/hr.ttl             → Built graph

docker-compose.yml             → Local Fuseki service and persistent store

docs/
  data-pipeline.md              → To be created during implementation: source attribution, input preparation, and local run instructions
tests/
  pipeline/
    fixtures/employees.csv      → Small hand-authored fictional CSV, not copied from Kaggle
    test_build_graph.py         → Mapping, validation, deterministic output, and CQ patterns
    test_load_graph.py          → Loader request construction, tested without a live endpoint
```

## Code Style

Keep the loader narrow: validate the input before serialization, use stable resource IRIs, and report the CSV row and field for invalid values. Follow the existing ontology module's English identifiers and pytest conventions.

```python
employee = employee_iri(row["employee_id"].strip())
graph.add((employee, RDF.type, HR.Employee))
graph.add((employee, RDFS.label, Literal(row["full_name"].strip())))
```

## Testing Strategy

Tests use `pytest` and the already-installed `rdflib`. The test CSV is small, fictional, and authored for the test; it must not contain rows copied from Kaggle. Tests run offline and do not start Fuseki.

- Validate required columns, unique non-empty employee IDs, non-empty names and departments, valid dates and status values, manager references, and an acyclic direct-reporting graph. A missing manager is allowed; a non-empty unresolved manager ID is an error.
- Assert the RDF uses only terms declared by `ontology/hr.ttl`, satisfies property domain/range expectations, and maps each allowlisted input field as specified. Assert that excluded fields such as salary and city do not appear in the output.
- Assert identical input produces an identical graph and that invalid input fails with an actionable row/field error rather than silently dropping or changing a relationship.
- Assert the generated graph contains the CQ1-CQ5 structural patterns listed above, including a three-level reporting chain in the test fixture.
- Test loader request construction without a live endpoint. Manually smoke-test the Compose service and graph replacement during module verification; this is not part of the offline pytest run.

No reasoner, SHACL, or network access is used by tests.

## Boundaries

- **Always:**
  - Match the approved ontology; do not add ontology terms in this module.
  - Use only the allowlisted source fields and only the Employees table.
  - Keep Kaggle input and generated graph under `data/`, ignored by git; tests use only hand-authored fictional data.
  - Validate source identifiers, dates, manager references, cycles, and status values before emitting a graph.
  - Keep generation deterministic and include source attribution and licence in tracked documentation.
- **Ask first:**
  - Adding dependencies, changing the selected dataset or its licence, using additional tables/fields, changing ontology terms, or exposing Fuseki beyond localhost.
  - Changing the data split between Kaggle-backed organization structure and synthetic Employment/Project/Skill data.
- **Never:**
  - Commit the Kaggle dataset, real HR data, or PII.
  - Silently discard invalid manager relationships or synthesize a termination date for an inactive source row.
  - Use a reasoner, SHACL, or network access in automated tests.

## Success Criteria

1. A manually downloaded Employees CSV can be processed locally without runtime Kaggle/network access; exact headers and encodings are confirmed before implementation.
2. Employee identity, labels, departments, direct manager links, and current-role fields map to the approved ontology as specified; non-allowlisted fields are not read into the graph.
3. Invalid, duplicate, cyclic, or unresolved hierarchy data fails clearly before a graph is loaded.
4. Synthetic Employment, Project, and Skill data is deterministic and the graph represents the CQ1-CQ5 structural patterns required by the ontology spec.
5. The generated Turtle parses with `rdflib` and uses no undeclared ontology terms.
6. Loading replaces, rather than appends to, the local Fuseki default graph; Compose binds only to localhost and persists its local store.
7. `pytest tests/pipeline -v` passes without Fuseki, Docker, Kaggle, or network access.
8. The tracked documentation records source attribution, CC BY-SA 4.0, manual input preparation, and run instructions. The module adds no raw Kaggle data or generated graph to version control.

## Out of Scope (Deferred)

- Ingesting Customers, Orders, Products, Payments, or Suppliers tables.
- Automatic Kaggle downloads, periodic refresh, or multiple source datasets.
- Real HR data, personal data, production deployment, access control, or a custom UI.
- Implementing the CQ SPARQL queries or changing the ontology.

## Open Questions

1. Before implementation, confirm the actual Employees CSV filename, encoding, exact header names, date format, and `is_active` values from the manually downloaded dataset. If a documented field differs, revise this spec before coding.
2. Confirm the exact supported Fuseki Docker image tag when the implementation plan is prepared; the tag must be pinned and must not be `latest`.

## AI Usage

Generative AI assisted with dataset research and drafting this specification. The project team selected the dataset and is responsible for reviewing and approving the requirements.
