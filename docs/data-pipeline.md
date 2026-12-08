# Data Pipeline Guide

Two-step, local pipeline that freezes a small Wikidata employment snapshot and turns it into an ontology-conformant RDF graph loaded into local Oxigraph.

Spec: [`specs/SPEC-data-pipeline.md`](../specs/SPEC-data-pipeline.md) · Plan: [`tasks/plan.md`](../tasks/plan.md) · Ontology: [`ontology/hr.ttl`](../ontology/hr.ttl)

## Source and licence

- **Source:** Wikidata, licensed **CC0 1.0** (public-domain dedication).
- **Endpoint:** `https://query.wikidata.org/sparql` (Wikidata Query Service, WDQS).
- CC0 imposes no attribution requirement; the pipeline still records the source, endpoint, and query here for provenance. No share-alike obligation applies.
- The snapshot is public data about real people and real organisations. It stays local and git-ignored: the repository never stores the snapshot or the generated graph.

### Core properties

| Property | Meaning |
|---|---|
| `wdt:P6634` | LinkedIn personal profile ID — selects `hr:Employee` |
| `wdt:P4264` | LinkedIn company ID — selects `hr:Company` |
| `p:P108` / `ps:P108` | Employer statement / employer value |
| `pq:P580` | Start-time qualifier (required) |
| `pq:P582` | End-time qualifier (optional; absent means ongoing) |
| `pq:P39` | Position-held qualifier (optional; English label becomes `hr:jobTitle`) |

### Scoped query

```sparql
SELECT ?person ?personLabel ?personLinkedIn ?company ?companyLabel ?companyLinkedIn
       ?startDate ?endDate ?roleLabel WHERE {
  ?person wdt:P6634 ?personLinkedIn ;
          p:P108 ?statement .
  ?statement ps:P108 ?company ;
             pq:P580 ?startDate .
  ?company wdt:P4264 ?companyLinkedIn .
  OPTIONAL { ?statement pq:P582 ?endDate }
  OPTIONAL {
    ?statement pq:P39 ?position .
    ?position rdfs:label ?roleLabel .
    FILTER(LANG(?roleLabel) = "en")
  }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}
LIMIT 2000
```

The query is deliberately unordered: WDQS sorts the whole employer join for an `ORDER BY`, exceeds its query timeout, and returns HTTP 504. The fetcher sorts the downloaded rows by `person`, `company`, `startDate`, `endDate` before writing, so snapshots stay deterministic without putting the sort on the endpoint.

The fetcher must send `Accept: text/csv` and must **not** add a `format` parameter — with `format=csv` WDQS returns SPARQL XML instead, which the reader rejects.

### Known limitation: `P39` coverage

`pq:P39` on employer statements is sparse. A live snapshot at `--limit 2000` returned 2000 sorted rows with **zero** non-empty `roleLabel` (checked 2026-12-08). Because Positions are derived from `roleLabel`, the builder then fails its precondition: *"the snapshot yields no Position … increase --limit."*

This is a data-coverage problem in the approved contract, not a bug in the fetcher. Resolving it needs a spec decision — for example, relaxing the no-Position precondition, or deriving Positions from another source. Until then, the end-to-end verification below runs against the fictional fixture snapshot.

## Snapshot contract

One row per employer statement, exactly these nine columns:

```
person,personLabel,personLinkedIn,company,companyLabel,companyLinkedIn,startDate,endDate,roleLabel
```

- `person` and `company` are Wikidata entity URIs ending in a Q-ID (`Q[1-9][0-9]*`).
- `endDate` is empty for ongoing employment; the pipeline never invents one.
- LinkedIn IDs are validated but **never emitted** (the ontology declares no external-ID property).

## Fixture preparation

`tests/pipeline/fixtures/wikidata_employment.csv` is hand-authored and fictional. Its Q-IDs (`Q1001`–`Q1004`, `Q2001`–`Q2002`) are not dereferenced. It contains three Employees at one Company, an ongoing row, a closed row, and duplicate-role rows. Tests never copy real Wikidata rows and never touch the network.

## Run commands

```sh
# Setup
python -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt

# Step 1 — fetch the snapshot on demand (network; never in tests or CI)
python -m pipeline.fetch_wikidata --limit 2000 --output data/raw/wikidata_linkedin.csv

# Step 2 — build deterministic Turtle from the local snapshot (offline)
python -m pipeline.build_graph --input data/raw/wikidata_linkedin.csv \
    --output data/generated/hr.ttl --seed 42

# Unit tests (offline; no Docker, Oxigraph, Wikidata, or network)
pytest tests/pipeline -v

# Local Oxigraph
docker compose up -d
docker compose down

# Replace the default graph (HTTP PUT, idempotent)
python -m pipeline.load_graph --input data/generated/hr.ttl \
    --endpoint 'http://localhost:7878/store?default'
```

## What the builder does

1. **Validate** the header and every row (required fields, Q-IDs, ISO dates, `startDate <= endDate`), failing with `row N, field 'x': ...`.
2. **Normalize**: reduce date-times to `xsd:date`, derive Q-ID fields, deduplicate on `(person, company, startDate, endDate)`, and elect at most one ongoing `hr:hasPosition` per Employee.
3. **Build**: source-backed Employee/Company/Employment triples, then a deterministic synthetic layer — reporting forest with a three-level chain, Projects (lead also collaborates), Skills, `isManagerial`, `isKeyPosition`, and OrgUnits.
4. **Serialize** sorted Turtle so identical input and seed are byte-identical; output is only written after the build succeeds.
5. **Conform**: `tests/pipeline/test_shacl_conformance.py` validates the graph against `shapes/hr-shapes.ttl` with zero violations and zero warnings.

### Structural preconditions

The build fails with an actionable error, rather than dropping an invariant, when:

- no Company has at least three Employees (no reporting chain to anchor);
- the snapshot yields no Position (no key position to build);
- no Position has both a required skill and a qualified candidate;
- fewer than two Employees exist (no Project possible).

## Verification record (2026-12-08)

Run against the fictional snapshot in local Oxigraph (`oxigraph:0.5.13`):

| Check | Result |
|---|---|
| Live fetch (`--limit 2000`) | 2000 sorted rows, `text/csv`, ~11s (0 `roleLabel` — see `P39` limitation) |
| `pytest tests/pipeline` | 99 passed, offline |
| pySHACL conformance | 0 violations, 0 warnings |
| Byte stability | identical Turtle across `PYTHONHASHSEED=1/2/3` |
| Load twice | 92 triples after each load — replaced, not appended |
| CQ1 (manager Alice) | Bob Example, Carol Example |
| CQ2 (Acme Analytics) | Alice 104, Bob 94, Carol 27 months |
| CQ3 (Alice + Bob) | Cobalt Migration |
| CQ4 (Alice vs Bob) | Acme Analytics overlaps 17 and 77 months |
| CQ5 (Designer) | Alice Example, 1 matched skill, 77 managerial months |

`data/raw/` and `data/generated/` are inside the git-ignored `data/` tree; neither the snapshot nor the graph enters version control.
