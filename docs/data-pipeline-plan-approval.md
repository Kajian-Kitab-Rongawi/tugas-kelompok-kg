# Data-pipeline plan and governance update

> **Historical record (2026-12-07):** Record of the plan and governance update for the Wikidata revision. The pipeline work listed below is complete; see the [data-pipeline guide](data-pipeline.md) and [SPEC-data-pipeline](../specs/SPEC-data-pipeline.md) for the current state.

Date: 2026-12-07. Scope: planning and governance docs only. No Python code or tests were modified; the new fixture named in the plan does not exist yet.

## What changed

| File | Change |
|---|---|
| `specs/SPEC-data-pipeline.md` | Status marked **Approved** (revised Wikidata contract, 2026-12-07). Otherwise unchanged except the pySHACL reconciliation below. |
| `tasks/plan.md` | Fully rewritten around four incremental slices; Kaggle tasks, flags, fixture names, and risks removed. |
| `tasks/todo.md` | Reset to the four new slices, all unchecked. |
| `specs/CAPABILITY-MAP.md` | Data-pipeline description, hybrid-data decision, enrichment rationale, and licence decision moved to Wikidata/CC0/local snapshot. |
| `AGENTS.md` | "Never commit" rule now covers the Wikidata snapshot and generated graph; SHACL rule now allows the pipeline's offline conformance gate. |

## New plan slices

1. **Slice 1 — fetcher:** `pipeline/fetch_wikidata.py`, stdlib WDQS request, `--limit`/`--output`, offline tests that patch `urllib.request.urlopen`.
2. **Slice 2 — parser:** nine-column reader, validation, date normalization, dedupe, ongoing-Position election, `tests/pipeline/fixtures/wikidata_employment.csv`, unit tests.
3. **Slice 3 — RDF and enrichment:** real Employee/Company/Employment triples, deterministic seeded reporting/projects/skills/flags/OrgUnits, byte-stable Turtle, CQ patterns, and an offline pySHACL conformance test.
4. **Slice 4 — loader and finish:** Oxigraph Compose + `PUT /store?default` loader, end-to-end CQ1-CQ5 run, `docs/data-pipeline.md`, `docs/architecture.dsl`, `README.md`.

## Spec reconciliation (flag for review)

The approved spec previously said the pipeline tests assert SHACL-equivalent invariants *without importing pySHACL*, which contradicted the requested Slice 3 conformance test. Three lines were aligned to the plan, still fully offline:

- Testing Strategy: pySHACL runs offline as the pipeline conformance gate.
- Boundaries: no reasoner/network; SHACL only against local shapes.
- Success criterion 7: zero violations/warnings in the pipeline's offline pySHACL test.

If the team prefers the literal earlier wording, revert those three lines and move the conformance assertion out of `tests/pipeline/`.

## Still to do outside this step

- `pipeline/fetch_wikidata.py`, `pipeline/build_graph.py`, `pipeline/load_graph.py`, `tests/pipeline/*`, `docker-compose.yml` (Slices 1-4).
- `docs/data-pipeline.md`, `docs/architecture.dsl`, `README.md` (Slice 4).
- Optional cleanup: stale Kaggle references in `docs/queries.md`, `docs/wikidata-mapping-input-summary.md`, `SPEC-queries.md`, `SPEC-shacl-validation.md`, `SPEC-ontology.md`; retire `/Egypt/` entries in `.gitignore`.
