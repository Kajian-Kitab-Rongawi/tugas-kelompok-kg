# Spec: shacl-validation — V1

Status: **Approved — reviewed 2026-12-15.**

Module id: `shacl-validation` (see the [capability map](CAPABILITY-MAP.md)). It is the project's advanced feature. Depends on the [ontology module](SPEC-ontology.md) for the schema and on the [data-pipeline module](SPEC-data-pipeline.md) for the graph it validates.

Related: [project guide](../README.md) · [ontology schema](../ontology/hr.ttl) · [ontology reference](../docs/ontology.md) · [queries spec](SPEC-queries.md).

## Objective

Check the HR graph for data-quality problems with SHACL shapes, and produce a validation report that the `web-app` module can show on its data-quality page.

The queries depend on invariants that RDFS/OWL declarations alone do not enforce. For example, `hr:reportsTo` is declared `owl:FunctionalProperty`, but without a reasoner nothing stops a second manager link. The shapes make these invariants explicit and checkable without a reasoner.

**Direct users:** developers of the `web-app` module (who call the validation function and render its report) and the data-pipeline developer (who checks generated output). **Indirect users:** HR data stewards reading the data-quality page.

**Success:** the shapes detect each listed problem on a minimal bad graph, accept the valid fixtures, and produce a stable JSON report; a separate demo graph shows one violation per shape without changing source data.

## Shape catalogue

All shapes use the namespace `https://example.org/hr/shapes#` (prefix `hrsh:`). They use only `sh:` terms, `rdfs:label`, and terms declared in `ontology/hr.ttl`, and add no ontology terms. Every shape has an English `sh:name` and `sh:message`.

| Shape | Target | Constraint | Severity | Protects |
|---|---|---|---|---|
| `hrsh:EmploymentDatesShape` | `hr:Employment` | Exactly one `hr:startDate` and at most one `hr:endDate`, both `xsd:date`; `hr:startDate` `sh:lessThanOrEquals` `hr:endDate` (an absent end date passes) | Violation | CQ2, CQ4, CQ5 month arithmetic |
| `hrsh:EmploymentCompanyShape` | `hr:Employment` | Exactly one `hr:atCompany`, whose value has `rdf:type hr:Company` | Violation | CQ2, CQ4 |
| `hrsh:EmploymentOwnerShape` | `hr:Employment` | Exactly one Employee links to it with `hr:hasEmployment` (inverse path) | Violation | CQ2, CQ4, CQ5 |
| `hrsh:EmploymentFlagsShape` | `hr:Employment` | At most one `hr:jobTitle` (`xsd:string`), at most one `hr:isManagerial` (`xsd:boolean`), at most one `hr:hasPosition` (class `hr:Position`) | Violation | CQ2 role filter, CQ5 |
| `hrsh:ReportsToShape` | `hr:Employee` | At most one `hr:reportsTo`, whose value has `rdf:type hr:Employee` | Violation | CQ1, CQ3 (`owl:FunctionalProperty` without a reasoner) |
| `hrsh:NoReportingCycleShape` | `hr:Employee` | SPARQL constraint: the focus node is not reachable from itself through `hr:reportsTo+` | Violation | CQ1, CQ3 termination and correctness |
| `hrsh:ProjectLeadShape` | `hr:Project` | SPARQL constraint: every `hr:hasLead` value also has `hr:collaboratedOn` this Project (ontology convention) | Violation | CQ3 shared projects, CQ5 `?ledProjects` |
| `hrsh:KeyPositionShape` | `hr:Position` | At most one `hr:isKeyPosition` (`xsd:boolean`); SPARQL constraint: a Position with `hr:isKeyPosition true` has at least one `hr:requiresSkill` | Violation | CQ5 (a key position without required skills has no candidates) |
| `hrsh:LabelShape` | `hr:Employee`, `hr:Company`, `hr:Project`, `hr:Position`, `hr:Skill`, `hr:OrgUnit` | Exactly one `rdfs:label` | Violation | Every query returns labels |
| `hrsh:SingleCurrentPositionShape` | `hr:Employee` | SPARQL constraint: at most one ongoing Employment (no `hr:endDate`) carries `hr:hasPosition` | Warning | CQ5 current position and holder ([queries decision 3](SPEC-queries.md#decisions-approved-2026-12-15)) |

Typing: targets use `sh:targetClass` and the data graph must type its instances explicitly (`a hr:Employee`, and so on). This is already true of the ontology example, the query fixture, and the pipeline contract. No `rdfs:subClassOf` reasoning is needed because the ontology has no class hierarchy.

## Validation report

The module exposes one Python function and one command-line entry point.

```python
from validation import validate_graph

report = validate_graph(data_graph, demo=False)   # -> dict, JSON-serialisable
```

`validate_graph` runs pySHACL with `inference="none"`, `allow_warnings=True`, `advanced=False`, and the committed shapes graph. It never sends network requests and never modifies `data_graph`. With `demo=True`, it validates an in-memory union of `data_graph` and the demo graph (see below).

Report format (the contract with the `web-app` module):

```json
{
  "conforms": false,
  "violationCount": 1,
  "warningCount": 0,
  "results": [
    {
      "shape": "https://example.org/hr/shapes#EmploymentDatesShape",
      "severity": "Violation",
      "focusNode": "https://example.org/hr#demoBadDates",
      "focusLabel": null,
      "path": "https://example.org/hr#startDate",
      "value": "2024-05-01",
      "message": "An Employment's start date must not be after its end date."
    }
  ]
}
```

- `conforms` is false only when there is at least one Violation; Warnings alone keep it true (pySHACL `allow_warnings`).
- `shape` is the top-level shape IRI from the catalogue, not a generated blank-node property shape.
- `focusLabel` is the focus node's `rdfs:label` if it has one, else `null`. `path` and `value` are `null` when not applicable. Literal values are given as their lexical form.
- `results` are sorted by severity (Violation first), then `shape`, `focusNode`, `path`, `value`, so the same graph always gives the same report.

Command line:

```sh
python -m validation <data.ttl> [--demo] [--json <report.json>]
```

It prints a summary (counts per shape), optionally writes the JSON report, and exits `0` when the graph conforms, `1` when there are Violations, and `2` on input errors (missing or unparsable file).

## Demo graph

`shapes/demo-violations.ttl` is a committed, fictional graph with `hr:demo…` IRIs. It contains exactly one deliberate problem per shape in the catalogue, plus the minimum supporting triples (types, labels) so that it triggers nothing else. It is merged in memory only when `demo=True` / `--demo`.

It is never written into the source CSV, `data/generated/hr.ttl`, or the Oxigraph default graph. If the `web-app` module later wants the demo data in Oxigraph, it must use a separate named graph, specified in the `web-app` spec.

## Tech Stack

- SHACL Core and SHACL-SPARQL constraints (`sh:sparql` with `sh:select`), SPARQL 1.1 only. No SHACL-AF rules, no JavaScript extensions.
- Python 3.11+, `rdflib==7.6.0`, `pytest==9.2.0`, and the approved new dependency `pyshacl==0.40.2` (Apache-2.0; requires `rdflib>=7.3,<8`). pySHACL installs `owlrl` transitively; this module never enables it (`inference="none"`), so the "no reasoner" decision holds.

## Commands

```sh
# Setup
pip install -r requirements.txt

# Offline validation tests (no Docker, Oxigraph, or network)
pytest tests/validation -v

# Validate the generated pipeline graph, and the same graph with demo violations
python -m validation data/generated/hr.ttl
python -m validation data/generated/hr.ttl --demo --json data/reports/validation.json
```

## Project Structure

```text
specs/
  SPEC-shacl-validation.md        → This specification
shapes/
  hr-shapes.ttl                   → Shapes graph (the catalogue above)
  demo-violations.ttl             → Fictional demo graph, one problem per shape
validation/
  __init__.py                     → validate_graph, report building and sorting
  __main__.py                     → Command-line entry point
tests/
  validation/
    conftest.py                   → Load shapes, ontology, and fixtures
    test_shapes.py                → Shapes parse; names/messages present; only declared hr: terms used
    test_conforming.py            → Valid fixtures produce no results
    test_each_shape.py            → One minimal bad graph per shape triggers exactly that shape
    test_demo.py                  → Demo graph yields exactly one result per shape
    test_report.py                → JSON format, sorting, severity handling, concurrency, CLI exit codes
docs/
  validation.md                   → Shape catalogue, report format, and how to run it
data/reports/                     → Local reports; ignored by git
```

## Testing Strategy

All tests use pytest, rdflib, and pySHACL offline.

- **Conforming graphs:** `ontology/examples/sample.ttl` and `tests/queries/fixtures/people.ttl` give zero results (no Violations and no Warnings). They are read, not modified.
- **One shape at a time:** for each shape, a minimal Turtle snippet in the test triggers that shape and no other. Cases include: end date before start date; end date equal to start date (passes); missing start date; string-typed date; two `hr:atCompany`; an Employment owned by two Employees; two `hr:reportsTo`; a self-loop and a three-step reporting cycle; a lead who does not collaborate; a key position without required skills; a non-key position without required skills (passes); a missing and a duplicate label; two ongoing positioned Employments (Warning, `conforms` stays true).
- **Demo graph:** merged with `people.ttl`, it produces exactly one result per catalogue shape, and `conforms` is false.
- **Report:** field names and types match the contract, sorting is stable across two runs, Warnings do not flip `conforms`, concurrent validations from a cold process keep the parser working, and the CLI returns exit codes 0, 1, and 2 for the three cases.
- **Shapes hygiene:** every `hr:` IRI in the shapes file is declared in `ontology/hr.ttl`, every top-level shape is in the catalogue, and the shapes file has no `owl:imports`.

## Code Style

Follow the project conventions: English identifiers, `hr:` and `hrsh:` prefixes, one node shape per catalogue row, `camelCase` JSON keys, and messages written for HR readers rather than developers ("An employee can have only one direct manager.").

## Boundaries

- **Always:**
  - Run pySHACL with `inference="none"` and no network access.
  - Keep demo violations in `shapes/demo-violations.ttl` and in memory only.
  - Keep the pipeline conformance test (`tests/pipeline/test_shacl_conformance.py`) running the shapes on the fixture-built graph.
  - Update this spec, `docs/validation.md`, and the `web-app` spec together when the report format changes.
- **Ask first:**
  - Adding a shape that would make the current query fixture or pipeline output fail, or changing a shape's severity.
  - Adding an ontology term or another dependency.
- **Never:**
  - Enable OWL/RDFS inference or add a reasoner.
  - Write validation results or demo triples into the source CSV, generated graph, or Oxigraph default graph.
  - Put real HR data or Wikidata snapshot rows in fixtures or the demo graph.

## Success Criteria

1. `shapes/hr-shapes.ttl` contains every shape in the catalogue, parses with rdflib, and uses only declared ontology terms.
2. `pytest tests/validation -v` passes offline and covers every case in the testing strategy.
3. The ontology example and the query fixture conform with zero results.
4. The demo graph produces exactly one result per shape, and the report matches the documented JSON contract.
5. With the data-pipeline graph built, `python -m validation data/generated/hr.ttl` exits 0 (manual check, after pipeline Tasks 2–4).
6. `docs/validation.md` documents each shape, its message, the report format, and the commands.
7. CI runs `pytest tests/validation`.
8. `tests/pipeline/test_shacl_conformance.py` validates the fixture-built graph with zero violations and zero warnings.

## Out of Scope

- The HTTP endpoint and data-quality page (`web-app`).
- Validating data stored in Oxigraph directly; the caller passes an rdflib graph (the `web-app` spec decides how it obtains one).
- Automatic repair of invalid data, SHACL rules, and OWL reasoning.
- A shape flagging an employee's overlapping Employments at the same company (deferred 2026-12-15; CQ4 does not depend on it).

## Decisions (approved 2026-12-15)

1. `hrsh:SingleCurrentPositionShape` stays `sh:Warning`; CQ5 semantics do not require a hard violation.
2. No shape flags an employee's overlapping Employments at the same company in V1; it is recorded under Out of Scope.
3. The pipeline test suite runs the shapes on its fixture output through `tests/pipeline/test_shacl_conformance.py`; the manual CLI check remains.

## AI Usage

Generative AI (Claude) assisted with drafting this specification from the capability map, the approved ontology, and the queries spec; Command Code recorded the 2026-12-15 decision resolutions. The project team approves the shapes and report format.
