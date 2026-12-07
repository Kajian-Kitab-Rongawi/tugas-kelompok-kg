# Spec: queries — V1

Status: **Draft — pending team review**.

Module id: `queries` (see the [capability map](CAPABILITY-MAP.md)). Depends on the [data-pipeline module](SPEC-data-pipeline.md) for the full graph and on the [ontology module](SPEC-ontology.md) for the schema.

Related: [project guide](../README.md) · [ontology schema](../ontology/hr.ttl) · [ontology reference](../docs/ontology.md).

## Objective

Answer competency questions CQ1-CQ5 with SPARQL 1.1 queries stored as named `.rq` files, and prove that each query returns the correct answer on a hand-authored fixture.

**Direct users:** developers of the `web-app` module, which runs these queries through its backend and offers them as saved queries in the SPARQL console. **Indirect users:** HR staff and managers who ask CQ1-CQ5.

**Success:** every CQ has a query with documented parameters and stable result columns, and offline tests prove the expected rows on a fixture that includes both matching and non-matching cases.

## Query catalogue

Every query uses only terms declared in `ontology/hr.ttl` and follows the ontology's modelling conventions: work history goes through `hr:hasEmployment/hr:atCompany`, a missing `hr:endDate` means ongoing, durations are computed in the query, and indirect reporting uses `hr:reportsTo+`.

| File | CQ | Parameters | Result columns |
|---|---|---|---|
| `cq1_reports_to.rq` | CQ1 | `?manager` (IRI) | `?employee ?employeeLabel ?directManager ?isDirect` |
| `cq2_company_experience.rq` | CQ2 | `?company` (IRI), `?minYears` (integer, optional), `?role` (string, optional), `?asOf` (date, optional) | `?employee ?employeeLabel ?company ?companyLabel ?totalMonths ?jobTitles` |
| `cq3_reporting_path.rq` | CQ3 | `?employeeX`, `?employeeY` (IRIs) | `?commonManager ?commonManagerLabel ?member ?memberLabel ?side ?distance` |
| `cq3_shared_projects.rq` | CQ3 | `?employeeX`, `?employeeY` (IRIs) | `?project ?projectLabel ?leadLabel` |
| `cq4_overlapping_employment.rq` | CQ4, CQ3 | `?employee` (IRI), `?other` (IRI, optional), `?asOf` (date, optional) | `?employment ?otherEmployment ?other ?otherLabel ?company ?companyLabel ?overlapStart ?overlapEnd ?overlapMonths` |
| `cq5_succession_candidates.rq` | CQ5 | `?position` (IRI), `?asOf` (date, optional) | `?candidate ?candidateLabel ?matchedSkills ?requiredSkills ?managerialMonths ?ledProjects ?projects ?inHolderChain` |

### Query semantics

- **CQ1:** every Employee `?e` with `?e hr:reportsTo+ ?manager`. `?isDirect` is true when `?e hr:reportsTo ?manager`.
- **CQ2:** Employees with at least one Employment at `?company`. `?totalMonths` sums whole completed months across those Employments, with an ongoing Employment measured up to `?asOf`. When `?minYears` is bound, keep rows where `?totalMonths >= ?minYears * 12`. When `?role` is bound, keep Employees with at least one Employment at `?company` whose `hr:jobTitle` contains `?role` case-insensitively. `?jobTitles` lists the distinct titles held there. If both filters are bound, both must hold. The role filter selects Employees, not periods, so `?totalMonths` still covers all their Employments at `?company`. Rows are ordered by `?totalMonths` desc, then `?employeeLabel`.
- **CQ3** has three parts, because SPARQL property paths cannot return the path itself:
  - `cq3_reporting_path.rq` finds the lowest common manager of X and Y (an Employee reachable from both through `hr:reportsTo*`, with no lower common manager). It lists every chain member from X and from Y up to that manager, with `?side` (`"X"` or `"Y"`) and `?distance` (number of `reportsTo` steps from that side's employee). If one employee is in the other's chain, the common manager is the one in the chain: Y when Y is in X's chain, X when X is in Y's chain. If X and Y are the same employee, the common manager is that employee at distance 0. If there is no common manager, no rows are returned. Rows are ordered by `?side`, then `?distance`; the common manager appears once on each side.
  - `cq3_shared_projects.rq` lists Projects both X and Y collaborated on, ordered by `?projectLabel`; `?leadLabel` is unbound for a project without a lead.
  - Overlapping work history reuses `cq4_overlapping_employment.rq` with `?employee` = X and `?other` = Y.
  - A multi-hop path across several relation types (for example X → shared project → Z → reports to → Y) is a graph search and is deferred to the `relationship-discovery` module, not part of this module.
- **CQ4:** pairs of Employments at the same Company held by `?employee` and another Employee whose periods overlap. `?employee` and `?other` are always distinct. Periods are inclusive and an ongoing period ends at `?asOf`. Two periods overlap when `startA <= endB && startB <= endA`. `?overlapStart` is the later start, `?overlapEnd` is the earlier end, and `?overlapMonths` is whole months between them. Each row is one Employment pair, and `?employment` / `?otherEmployment` identify it when two pairs show the same dates. Rows are ordered by `?companyLabel`, `?overlapStart`, then `?otherLabel`.
- **CQ5:** the candidates for a key position `?position` (`hr:isKeyPosition true`). This proposes a resolution to the [capability map's open question 1](CAPABILITY-MAP.md#cross-module-open-questions):
  - A **key position** is a Position with `hr:isKeyPosition true`. This is data-defined, so the pipeline decides which positions are key.
  - **Managerial experience** is the total whole months across Employments with `hr:isManagerial true`, at any company, with an ongoing Employment measured up to `?asOf`.
  - An **internal candidate** is an Employee with a current position (an Employment at the organisation's own Company with no `hr:endDate` that carries `hr:hasPosition`, per ontology convention 5), who has at least one Skill required by `?position`, and who does not currently hold `?position`.
  - A **current holder** is an Employee with an Employment at the organisation's own Company that has no `hr:endDate` and carries `?position`.
  - `?matchedSkills` counts the Skills the candidate has that `?position` requires; `?requiredSkills` counts the Skills `?position` requires.
  - `?ledProjects` counts the Projects the candidate leads (`hr:hasLead`); `?projects` counts the Projects the candidate collaborates on (`hr:collaboratedOn`).
  - `?inHolderChain` is true when the candidate reports, directly or indirectly, to a current holder of `?position`.
  - Rows are ordered by `?matchedSkills` desc, `?managerialMonths` desc, `?ledProjects` desc, `?inHolderChain` desc, then `?candidateLabel`. A position without `hr:isKeyPosition true` has no candidates. No weighted score is computed; weights are deferred until a user needs to tune them (see the capability map's `succession-planning` trigger).

### Months and dates

SPARQL 1.1 has no portable date-difference function. Whole completed months between dates `s` and `e` are computed as `(YEAR(e) - YEAR(s)) * 12 + MONTH(e) - MONTH(s)`, minus 1 when `DAY(e) < DAY(s)`. This works in both rdflib and Oxigraph.

`?asOf` defaults to today when unbound. Each query that needs a date binds the effective value once, directly after its `# @params` block, and uses `?asOfDate` in date arithmetic:

```sparql
BIND(COALESCE(?asOf, STRDT(SUBSTR(STR(NOW()),1,10), xsd:date)) AS ?asOfDate)
```

The `xsd:date(...)` cast constructor is not used, because rdflib 7.6.0 does not implement it; the failed cast leaves the value unbound, and rdflib then silently reports 0 months for ongoing Employment instead of raising an error. Rebinding `?asOf` itself is also not used, because it is already in scope from `VALUES` and is illegal in SPARQL 1.1. Every query that uses dates declares `PREFIX xsd: <http://www.w3.org/2001/XMLSchema#>`.

Automated tests bind `?asOf` to a fixed date, so results do not depend on the day the tests run. Each query that uses `?asOfDate` also has one test that leaves `?asOf` unbound and compares against today's date, to catch a silently dropped default; the optional Oxigraph check exercises the same default in Oxigraph.

## Parameter binding

Each `.rq` file runs as-is in a SPARQL console. Its parameters are declared in exactly one `VALUES` block placed first inside the outer `WHERE`, preceded by the comment line `# @params`. The block carries example values that match the fixture; optional parameters default to `UNDEF`.

```sparql
PREFIX hr:   <https://example.org/hr#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>

SELECT ?employee ?employeeLabel ?directManager ?isDirect
WHERE {
  # @params
  VALUES ?manager { hr:dana }
  ?employee hr:reportsTo+ ?manager ;
            rdfs:label ?employeeLabel ;
            hr:reportsTo ?directManager .
  BIND (?directManager = ?manager AS ?isDirect)
}
ORDER BY ?employeeLabel
```

`queries/__init__.py` provides:

- `load_query(name: str) -> str`: read `queries/<name>.rq`.
- `bind_query(name: str, **params: rdflib.term.Node | str | int) -> str`: return the named query bound by `bind_text`.
- `bind_text(text: str, **params: rdflib.term.Node | str | int) -> str`: return the query text with its `# @params` block replaced by the given values (serialised with `.n3()`), keeping `UNDEF` for omitted optional parameters. A `str` or `int` is wrapped in a `Literal`; an IRI is passed as a `URIRef`, and a typed literal such as a date as a `Literal`. Unknown or missing required parameter names raise `ValueError`.

Binding is placed inside `WHERE` rather than appended by rdflib's `initBindings`, because an appended `VALUES` would apply after `GROUP BY` in the aggregate queries (CQ2, CQ5). The `web-app` backend uses `bind_query` for its CQ endpoints.

## Tech Stack

- SPARQL 1.1 Query only, with no engine-specific extensions, so the same file runs in rdflib (tests) and Oxigraph 0.5.13 (application).
- Python 3.11+, existing dependencies only: `rdflib==7.6.0`, `pytest==9.2.0`. No new dependency.

## Commands

```sh
# Offline query tests (no Docker, Oxigraph, or network)
pytest tests/queries -v

# Optional: run the same queries against a local Oxigraph loaded by the data pipeline
HR_OXIGRAPH_ENDPOINT=http://localhost:7878/query pytest tests/queries -v
```

The Oxigraph check uses Python's standard-library HTTP client and is skipped when `HR_OXIGRAPH_ENDPOINT` is unset. It is a manual verification step, not part of CI.

## Project Structure

```text
specs/
  SPEC-queries.md                    → This specification
queries/
  __init__.py                        → load_query, bind_query
  cq1_reports_to.rq
  cq2_company_experience.rq
  cq3_reporting_path.rq
  cq3_shared_projects.rq
  cq4_overlapping_employment.rq
  cq5_succession_candidates.rq
tests/
  queries/
    conftest.py                      → Fixture graph loading
    fixtures/people.ttl              → Hand-authored fictional graph for query tests
    test_fixture.py                  → Fixture obeys ontology terms, domains/ranges, and invariants
    test_binding.py                  → Parameter block parsing and binding
    test_cq1.py ... test_cq5.py      → Expected rows per CQ
    test_oxigraph_smoke.py           → Optional check, skipped without HR_OXIGRAPH_ENDPOINT
docs/
  queries.md                         → Query catalogue, parameters, and example results
```

`ontology/examples/sample.ttl` belongs to the ontology module and is not modified. The query fixture is a separate, larger file.

## Testing Strategy

Tests use `pytest` and rdflib against `tests/queries/fixtures/people.ttl`, a fictional graph that uses only declared ontology terms. The fixture must include the negative and edge cases each query must reject:

- **CQ1:** a reporting chain of at least four levels, plus an employee in a separate branch who must not appear.
- **CQ2:** one employee just above and one just below the `?minYears` threshold; an employee with two separate Employments at the same company (months summed); an ongoing Employment; and a job title matched case-insensitively by `?role`.
- **CQ3:** two employees in different branches with a common manager; a pair where one is in the other's chain, tested in both directions; a pair with no common manager; a shared and an unshared project.
- **CQ4:** overlapping periods; periods that touch on the same day (overlap of one day); non-overlapping periods at the same company; overlapping periods at different companies (excluded); an ongoing period.
- **CQ5:** a key position with two required skills and a current holder; candidates who differ in matched skills, managerial months, and led projects; an employee with no required skill (excluded); a former employee with no current position (excluded); the holder (excluded).

Each test asserts the exact set (or, for CQ5, the exact order) of result rows for a bound parameter set and a fixed `?asOf`. `test_binding.py` asserts that every `.rq` file has exactly one `# @params` block, that each file parses with rdflib, and that unknown parameters raise.

No reasoner, SHACL, or network is used by the default test run.

## Code Style

Follow the ontology module's conventions: English identifiers, `hr:` prefix, one query per file, result variables in `camelCase`, a header comment stating the CQ and parameters. Every human-readable output is an `rdfs:label`.

## Boundaries

- **Always:**
  - Use only ontology terms and SPARQL 1.1 features supported by both rdflib and Oxigraph.
  - Keep durations computed in the query; never ask the pipeline to store them.
  - Bind `?asOf` in tests.
  - Keep result column names stable; changing them requires updating this spec and the `web-app` module.
- **Ask first:**
  - Adding a dependency, changing the CQ5 definitions above, or adding an ontology term.
  - Making the Oxigraph check part of CI.
- **Never:**
  - Modify `ontology/examples/sample.ttl` or put real HR data or Kaggle rows in fixtures.
  - Use a reasoner or network access in the default test run.

## Success Criteria

1. Each of the six `.rq` files parses with rdflib and runs unmodified in a SPARQL console with the query fixture loaded and its example parameters.
2. `pytest tests/queries -v` passes offline and covers every positive, negative, and edge case listed in the testing strategy.
3. `bind_query` replaces parameter values correctly and rejects unknown or missing required parameters.
4. CQ5's definitions of key position, managerial experience, internal candidate, and ranking are recorded here and in `docs/queries.md`, proposing a resolution to the capability map's open question 1.
5. With the data-pipeline graph loaded into local Oxigraph, every query runs without error and returns at least one row for parameters chosen from the generated data (manual check).
6. `docs/queries.md` documents each query's parameters, result columns, and an example result.

## Out of Scope

- Multi-hop relationship paths across several relation types (deferred `relationship-discovery` module).
- SHACL validation (`shacl-validation`) and Wikidata lookups (`enrichment`).
- Weighted succession scoring.
- SPARQL Update, the backend API, and UI integration of saved queries (`web-app`).

## Open Questions

1. Is the proposed CQ5 definition (lexicographic ranking, at least one matched skill, "in holder chain" as a factor) acceptable to the team?
2. CQ2 is read as "worked at company Y" including current employment, not only past employment. Should a past-only variant be added?
3. CQ5 requires candidates' and holders' current Employment to be "at the organisation's own Company", but the ontology has no term marking which Company is the organisation's own. The query currently relies on ontology convention 5: only own-company Employments carry `hr:hasPosition`, so an ongoing Employment with `hr:hasPosition` is treated as own-company. Should the pipeline guarantee this as an invariant (tested in its CQ5 pattern check), or should the query take the own Company as a parameter?

## AI Usage

Generative AI (Claude) assisted with drafting this specification from the course brief, the competency questions, and the approved ontology. The project team reviews and approves the query definitions.
