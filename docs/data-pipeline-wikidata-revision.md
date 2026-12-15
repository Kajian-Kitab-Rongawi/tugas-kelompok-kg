# Data-pipeline revision: Kaggle → Wikidata

> **Historical record (2026-12-07):** This was the handoff for the Wikidata revision. Every follow-up below is complete and the spec is approved; see the [data-pipeline guide](data-pipeline.md) and [SPEC-data-pipeline](../specs/SPEC-data-pipeline.md) for the current contract.

Revision date: 2026-12-07. Scope of this change: **`specs/SPEC-data-pipeline.md` only**. No code, tests, ontology, SHACL shapes, or queries were modified.

## What changed in the spec

| Area | Before | After |
|---|---|---|
| Source | Kaggle Egypt E-Commerce Simulation Dataset (CC BY-SA 4.0) | Wikidata via WDQS (`https://query.wikidata.org/sparql`), CC0 1.0 |
| Selection | Employees table of one simulated company | `P6634` (LinkedIn person) + `P108`/`P580` for Employees; `P4264` (LinkedIn company) for Companies |
| Pipeline shape | Manual CSV download → single offline build | Two steps: on-demand `pipeline/fetch_wikidata.py` → offline `pipeline/build_graph.py` |
| Input contract | 7 allowlisted Kaggle columns, semicolon/ASCII, `DD/MM/YYYY` | 9 columns (`person`, `personLabel`, `personLinkedIn`, `company`, `companyLabel`, `companyLinkedIn`, `startDate`, `endDate`, `roleLabel`), UTF-8 comma-delimited, ISO dates/date-times |
| Company model | One `Example Organization` | Multiple real `hr:Company` nodes from Q-IDs |
| Reporting | Read `manager_id` from the CSV | Determined entirely by the deterministic synthetic layer; Wikidata has no manager property |
| Role/title | `job_title` from the CSV | `pq:P39` English label → `hr:jobTitle` + `hr:Position` |
| Licence text | CC BY-SA obligations and attribution | CC0: no attribution obligation, provenance recorded anyway |

New spec requirements now encoded:

- On-demand fetcher: stdlib only, descriptive `User-Agent`, `Accept: text/csv`, `--limit` (default 2000), `--output` (default `data/raw/wikidata_linkedin.csv`), UTF-8 CSV, never run in pytest/CI.
- Offline builder: `--input`, `--output` (default `data/generated/hr.ttl`), `--seed` (default 42); no network.
- Validation: required/duplicate headers, non-empty source fields, Wikidata entity URIs with Q-IDs, ISO date or date-time values, `startDate <= endDate`, errors naming row and field.
- Normalization: stable Q-ID IRIs, date-time → `xsd:date`, dedupe on `(person, company, startDate, endDate)` with first non-empty `roleLabel`, and at most one ongoing `hr:hasPosition` per Employee (latest `startDate`) to keep `SingleCurrentPositionShape` clean.
- Real vs synthetic split, including a deterministic acyclic `reportsTo` forest with a 3-level chain, projects/leads, skills, `isManagerial`, `isKeyPosition`, and seeded `OrgUnit`/`belongsTo`.
- Preserved: no stored durations, no materialized transitive `reportsTo`, pySHACL conformance, Oxigraph 0.5.13 on `127.0.0.1:7878` with `PUT /store?default`, offline tests with a hand-authored fixture, no new dependencies.
- Conservative notes: `P4264` is a company LinkedIn ID, not a manager relation; LinkedIn IDs are validated but not emitted because the ontology has no external-ID property.

## Files that now need follow-up

Ordered by urgency.

1. **`pipeline/build_graph.py`** — still parses `Egypt/Employees.csv` (semicolon, ASCII, `DD/MM/YYYY`, `is_acActiveive`, `manager_id`). Must be rewritten to the nine-column Wikidata contract, normalization rules, and the `--input/--output/--seed` CLI. Add RDF construction and deterministic synthetic enrichment (currently only CSV validation exists).
2. **`pipeline/fetch_wikidata.py`** — does not exist; create the on-demand WDQS fetcher described in the spec.
3. **`tests/pipeline/test_build_graph.py`** — tests only `read_employee_csv` against the old schema; rewrite for the new validation, normalization, dedupe, position election, determinism, and CQ-pattern assertions.
4. **`tests/pipeline/fixtures/employees.csv`** — replace with `tests/pipeline/fixtures/wikidata_employment.csv` (nine columns, fictional Q-IDs). Do not copy real Wikidata rows.
5. **`tasks/plan.md`** — entirely Kaggle-shaped (goal, constraints, review focus, Tasks 0-6, success gates). Rewrite: Task 0 becomes source re-approval, add a fetch task before the offline builder, update CLI flags, fixture names, and risks.
6. **`specs/CAPABILITY-MAP.md`** — line 8 still describes a "Kaggle CSV loader"; line 36 names the Egypt dataset and CC BY-SA; line 37 says the organisation and prior employers are fictional (no longer true); line 43 references CC BY-SA obligations.
7. **`AGENTS.md`** — line 30 still forbids committing "the Kaggle dataset"; reword to the Wikidata snapshot / real-person data. The build-order line still calls the data-pipeline spec approved; it is now pending re-approval.
8. **`.gitignore`** — `/data/` already covers `data/raw/` and `data/generated/`, so no new rule is needed. Remove or re-comment `/Egypt/` and `/Egypt.zip` once the old source is no longer used.
9. **`docs/architecture.dsl`** — C4 landscape still models "Kaggle Employees Dataset" (line 14) and says the pipeline reads a semicolon CSV (line 32). Update to Wikidata/WDQS and the fetch → build split.
10. **`docs/data-pipeline.md`** — never created; must be written with CC0 provenance (endpoint, query, retrieval date), input preparation, and both run commands.
11. **`README.md`** — the handoff paragraph says Tasks 0-1 are complete against the Kaggle contract; update the module status and spec link text after re-approval.
12. **`docs/wikidata-mapping-input-summary.md`** — a read-only pre-change inventory that still quotes the Kaggle contract and the old single-company model. Mark it historical/archive it, or refresh its pipeline section after implementation.
13. **`docs/queries.md`** — line 106 uses `Example Organization` in an example result; switch to a real company label or a neutral example.
14. **Low priority wording:** `specs/SPEC-queries.md` line 165, `specs/SPEC-shacl-validation.md` line 160, and `specs/SPEC-ontology.md` line 185 still say "Kaggle rows/dataset" in "never do this" lists. Replace with "real Wikidata snapshot" wording when those specs are next touched.

## Intentionally unchanged

`ontology/hr.ttl`, `shapes/hr-shapes.ttl`, `queries/*.rq`, `validation/`, `tests/ontology/`, `tests/queries/`, `tests/validation/`, and `.github/workflows/ci.yml`. CI already runs only `pytest`, so the fetch step cannot run there; no CI edit is required.

## Risks

- The snapshot is public but describes real people. Keep `data/raw/` and `data/generated/` ignored and use only fictional Q-IDs in fixtures.
- Real Wikidata employment data may not always yield a company with three employees, which the synthetic 3-level chain requires. The spec now says to fail with an actionable "increase `--limit`" error instead of silently dropping the invariant.
- Multiple `P39` qualifiers create duplicate rows by design; deduplication must stay deterministic across Python runs (input order, not set order).
