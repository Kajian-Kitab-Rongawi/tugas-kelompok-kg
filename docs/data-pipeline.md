# Data Pipeline Guide

Two-step, local pipeline that freezes a small Wikidata employment snapshot and turns it into an ontology-conformant RDF graph loaded into local Oxigraph.

Spec: [`specs/SPEC-data-pipeline.md`](../specs/SPEC-data-pipeline.md) · Plan: [`docs/archive/tasks/plan-data-pipeline.md`](archive/tasks/plan-data-pipeline.md) · Ontology: [`ontology/hr.ttl`](../ontology/hr.ttl)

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

The query is deliberately unordered: WDQS sorts the whole employer join for an `ORDER BY`, exceeds its query timeout, and returns HTTP 504. The fetcher sorts the downloaded rows by `person`, `company`, `startDate`, `endDate` before writing, so snapshots stay deterministic without putting the sort on the endpoint.

The fetcher must send `Accept: text/csv` and must **not** add a `format` parameter — with `format=csv` WDQS returns SPARQL XML instead, which the reader rejects.

### Positions when `P39` is sparse

`pq:P39` on employer statements is rare. A live snapshot at `--limit 2000` returned 2000 rows with **zero** non-empty `roleLabel` (checked 2026-12-08). If Positions came only from `roleLabel`, such a snapshot would produce no `hr:Position`, no `hr:requiresSkill`, and no CQ5 data.

The builder therefore labels the elected ongoing Employment's Position with a deterministic synthetic role from a fixed pool when `roleLabel` is empty. A real `roleLabel` always wins and is never overwritten. The build now fails only when the snapshot has **no ongoing Employment at all**, which is a genuine "increase `--limit`" case.

The query also drops employer statements whose `P580`/`P582` is an unknown-value node (a `…/.well-known/genid/…` URI) rather than a date literal, because those rows cannot satisfy the ISO date contract.

`hr:jobTitle` remains real-only: it is emitted only when `roleLabel` is non-empty.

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
uv sync && source .venv/bin/activate   # or: python -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt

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
# --endpoint wins; otherwise HR_OXIGRAPH_ENDPOINT is converted to /store?default
python -m pipeline.load_graph --input data/generated/hr.ttl \
    --endpoint 'http://localhost:7878/store?default'
```

When `--endpoint` is omitted, the loader reads `HR_OXIGRAPH_ENDPOINT`, the same variable the web app uses. It keeps the variable's scheme and host and targets `/store?default`, so `http://127.0.0.1:7878/query` becomes `http://127.0.0.1:7878/store?default`. An unset or empty variable falls back to `http://localhost:7878/store?default`.

## What the builder does

1. **Validate** the header and every row (required fields, Q-IDs, ISO dates, `startDate <= endDate`), failing with `row N, field 'x': ...`.
2. **Normalize**: reduce date-times to `xsd:date`, derive Q-ID fields, deduplicate on `(person, company, startDate, endDate)`, and elect at most one ongoing `hr:hasPosition` per Employee.
3. **Build**: source-backed Employee/Company/Employment triples, then a deterministic synthetic layer — reporting forest with a three-level chain, Projects (lead also collaborates), Skills, `isManagerial`, `isKeyPosition`, and OrgUnits.
4. **Serialize** sorted Turtle so identical input and seed are byte-identical; output is only written after the build succeeds.
5. **Conform**: `tests/pipeline/test_shacl_conformance.py` validates the graph against `shapes/hr-shapes.ttl` with zero violations and zero warnings.

### Structural preconditions

The build fails with an actionable error, rather than dropping an invariant, when:

- no Company has at least three Employees (no reporting chain to anchor);
- the snapshot yields no ongoing Employment (no Position to build);
- no Position has both a required skill and a qualified candidate;
- fewer than two Employees exist (no Project possible).

## Verification record (2026-12-08)

Fixture snapshot, local Oxigraph (`oxigraph:0.5.13`):

| Check | Result |
|---|---|
| `pytest tests/pipeline` | 100 passed on 2026-12-08; 107 passed on 2026-12-19 (after the LF line-ending fix), offline |
| pySHACL conformance | 0 violations, 0 warnings |
| Byte stability | identical Turtle across `PYTHONHASHSEED=1/2/3` |
| Load twice | 92 triples after each load — replaced, not appended |
| CQ1 (manager Alice) | Bob Example, Carol Example |
| CQ2 (Acme Analytics) | Alice 104, Bob 94, Carol 27 months |
| CQ3 (Alice + Bob) | Cobalt Migration |
| CQ4 (Alice vs Bob) | Acme Analytics overlaps 17 and 77 months |
| CQ5 (Designer) | Alice Example, 1 matched skill, 77 managerial months |

Live snapshot, built and validated in memory:

| Check | Result |
|---|---|
| Build from `--limit 2000` fetch | 19,167 triples: 1,761 Employees, 188 Companies, 1,990 Employments, 4 Positions |
| pySHACL conformance | 0 violations, 0 warnings |
| CQ1 / CQ2 / CQ3 / CQ4 / CQ5 | all return rows (CQ5: 383 candidates for the key Position) |

The live-snapshot row above predates fingerprints, so its snapshot cannot be identified; see the next section.

## Snapshot fingerprints

The snapshot is never committed: it describes real people. Because the fetch query has a `LIMIT` and no `ORDER BY`, and Wikidata keeps changing, two fetches can return different rows, so each reference snapshot is identified here instead ([spec](../specs/SPEC-data-pipeline.md#selected-source-and-licence)). The fingerprint holds no personal data.

| Retrieved (UTC) | `--limit` | Data rows | People / companies | CSV SHA-256 | Graph SHA-256 (`--seed 42`) | Graph built with `--seed 42` | SHACL | CQ5 candidates (key Position, `asOf` 2026-12-19) |
|---|---|---|---|---|---|---|---|---|
| 2026-12-19 07:18 | 2000 | 2,000 | 1,766 / 184 | `4c34b36736befb4c4aee0f97cd19f1227ebbdb7c59c31975b26c908d644caa6b` | `2e088c04ec7cadf41c49e5883aeac07aa5e25a11c81dd9d1e9174213bc022977` | 19,183 triples: 1,766 Employees, 184 Companies, 1,989 Employments, 4 Positions, 2 Projects, 3 Skills, 3 OrgUnits; byte-identical on rebuild | 0 violations, 0 warnings | 368 (`Analyst`) |

To check your snapshot, hash it and compare with the table:

```sh
sha256sum data/raw/wikidata_linkedin.csv data/generated/hr.ttl                    # Linux, macOS, Git Bash
Get-FileHash data/raw/wikidata_linkedin.csv, data/generated/hr.ttl -Algorithm SHA256   # PowerShell (prints upper case)
```

The same hash means the same snapshot, so the same build must give the same counts. A different hash explains different numbers. Both hashes are the same on every operating system: the fetcher writes `\r\n` line endings itself, and `build_graph` writes LF everywhere. (Before 2026-12-19, `build_graph` wrote platform line endings, so a graph built on Windows had different bytes; rebuild before comparing an older file.)

When you cite numbers from a new fetch, add a row here first.

`data/raw/` and `data/generated/` are inside the git-ignored `data/` tree; neither the snapshot nor the graph enters version control.
