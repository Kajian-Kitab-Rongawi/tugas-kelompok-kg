# Spec: enrichment — V1

Status: **Approved — reviewed 2026-12-15.** Written from the `enrichment` row of the [capability map](CAPABILITY-MAP.md); the 2026-12-15 review resolved the design questions below.

Module id: `enrichment`. Depends on [`data-pipeline`](SPEC-data-pipeline.md).

Related: [project guide](../README.md) · [capability map](CAPABILITY-MAP.md) · [ontology schema](../ontology/hr.ttl) · [SHACL shapes](../shapes/hr-shapes.ttl) · [ontology reference](../docs/ontology.md) · [data-pipeline spec](SPEC-data-pipeline.md).

## Objective

The data pipeline creates `hr:Skill` resources with a label and nothing else. They are synthetic: `hr:skill-data-analysis`, `hr:skill-project-management`, and `hr:skill-python`, from the fixed `SKILL_NAMES` tuple in `pipeline/build_graph.py`. The graph cannot say which real-world skill each one means, so a skill comparison across sources has no common key.

This module links each `hr:Skill` to the equivalent Wikidata item and copies a short description. It adds an external identity that tools outside this repository can join on.

The user is a developer or analyst who queries the graph and needs to compare a skill with an external source. The link also supports [CQ5](SPEC-ontology.md) (succession candidates), because a candidate's skills become comparable outside the graph.

Success looks like: a person asks which Wikidata item `hr:skill-python` means, and the graph answers with one stable IRI.

### Scope boundary with the other modules

- This module **reads** the generated graph and **writes a second graph file**. It does not change `pipeline/build_graph.py`, so that module's byte-identical output guarantee stays intact.
- This module adds **no `hr:` term**. It uses `owl:sameAs` and `rdfs:comment` from standard vocabularies. The coverage table in [`docs/ontology.md`](../docs/ontology.md) therefore needs no change, and [CQ5](SPEC-ontology.md) is the only CQ that gains from the new triples.

## Two-step design

The split copies the approved data-pipeline pattern: the network is used by one explicit command, and everything else runs offline.

### Step 1 — On-demand refresh (`enrichment/refresh.py`)

- Reads the committed cache CSV and, for every row, fetches the current label and description of the given Wikidata item.
- Rewrites the cache with the current values, a `retrieved` date, and the Wikidata revision ID (`lastrevid`) of each item.
- Python standard library only (`urllib.request`); no HTTP client dependency.
- Sends a descriptive `User-Agent`, per the WDQS user-agent policy.
- **Never chooses a Q-ID.** A row with no `qid` is an error, not a search. Choosing the item is a human decision recorded in the cache.
- Never runs during `pytest`, CI, or the offline enrich step.
- Fails with an actionable message on a non-2xx response or a transport error, and writes nothing on failure.

### Step 2 — Offline enrich (`enrichment/enrich.py`)

- Reads the input graph with `rdflib` and the cache CSV.
- For each `hr:Skill` whose `rdfs:label` matches a `skill_label` row exactly, adds:
  - `owl:sameAs` → the Wikidata item IRI;
  - `rdfs:comment` → the cached description, when the description is non-empty.
- Leaves every other triple, and every unmatched `hr:Skill`, unchanged.
- Prints a report of matched and unmatched skills. Unmatched labels are never invented or guessed.
- Sorts the output and writes LF (`\n`) line endings on every operating system, so that the same input and cache produce byte-identical Turtle on Windows, macOS, and Linux (line endings amended 2026-12-19).
- Performs no network access and starts no Docker.

## Data contract: the cache file

`enrichment/cache/wikidata_skills.csv` is **tracked**, small, and reviewed by hand. It is not under `data/`, because that tree is git-ignored and the enrich step must run offline from a committed file.

| Column | Meaning | Required |
|---|---|---|
| `skill_label` | The `rdfs:label` of an `hr:Skill` in the graph; exact and case-sensitive | Yes |
| `qid` | The Wikidata item identifier, `Q[1-9][0-9]*` | Yes |
| `wikidata_label` | The English label of that item, from the last refresh | No |
| `description` | The English description of that item, from the last refresh | No |
| `revision` | The Wikidata revision identifier used to read the attributes | No |
| `retrieved` | ISO 8601 date of the last refresh | No |

Rules:

- One row per skill label. A duplicate `skill_label` is an error.
- An empty `qid` is an error.
- A row whose `qid` has no `wikidata_label` yet is valid: it was added by hand and has not been refreshed.
- The file contains only CC0 Wikidata data. Tracked documentation records the source, endpoint, licence, and retrieval date, matching the provenance rule of the [data-pipeline spec](SPEC-data-pipeline.md).

Initial content (confirmed 2026-12-15):

| skill_label | qid | Note |
|---|---|---|
| `Data Analysis` | `Q1988917` | Wikidata item "data analysis" (activity for gaining insight from data) |
| `Project Management` | `Q179012` | Wikidata item "project management" (practice of initiating, planning, executing, controlling, and closing work) |
| `Python` | `Q28865` | Wikidata item "Python" (general-purpose programming language, not the snake) |

## RDF mapping

| Added triple | Vocabulary | Why |
|---|---|---|
| `hr:skill-… owl:sameAs wd:Q…` | `owl:sameAs` | External identity. Standard vocabulary, so the approved ontology does not change. |
| `hr:skill-… rdfs:comment "…"` | `rdfs:comment` | The short description. Reuses the vocabulary the graph already imports for `rdfs:label`. |

No `hr:` property is needed, so no ontology revision is needed. A declared `hr:wikidataId` datatype property was considered and rejected on 2026-12-15 because it would require an ontology revision and store a literal instead of a link.

## Tech stack

- Python 3.11+, from the existing [`pyproject.toml`](../pyproject.toml).
- Existing dependencies only: `rdflib==7.6.0` for RDF, `pytest==9.2.0` for tests. The standard library covers HTTP, CSV, and dates.
- No reasoner and no network at test time, matching the project rule.

## Commands

```sh
# Offline: link the generated graph and write a second graph file
python -m enrichment.enrich \
    --input data/generated/hr.ttl \
    --cache enrichment/cache/wikidata_skills.csv \
    --output data/generated/hr-enriched.ttl

# Optional, network: refresh labels, descriptions, revisions, and dates in the cache
python -m enrichment.refresh --cache enrichment/cache/wikidata_skills.csv

# Tests (offline; no network, Docker, or Oxigraph)
pytest tests/enrichment -v
```

Defaults: `--cache enrichment/cache/wikidata_skills.csv`, `--output data/generated/hr-enriched.ttl`, `--input data/generated/hr.ttl`.

## Project structure

```text
specs/
  SPEC-enrichment.md            → This specification

enrichment/
  __init__.py                   → Cache reading and the triple-building function
  enrich.py                     → Offline: read graph and cache, add triples, write the output
  refresh.py                    → Network: refresh cached attributes for known Q-IDs
  cache/wikidata_skills.csv     → Tracked, hand-reviewed skill-to-item map

tests/
  enrichment/
    fixtures/skills.csv         → Fictional cache for the unit tests
    test_enrich.py              → Matching, unmatched report, determinism, SHACL conformance
    test_refresh.py             → Request construction and failure handling, no live endpoint
```

## Code style

Keep the enrich step narrow: read, match, add, sort, write. Report what was skipped instead of silently dropping it.

```python
for skill in sorted(graph.subjects(RDF.type, HR.Skill)):
    label = graph.value(skill, RDFS.label)
    row = cache.get(str(label)) if label else None
    if row is None:
        unmatched.append(str(label))
        continue
    graph.add((skill, OWL.sameAs, row.item))
    if row.description:
        graph.add((skill, RDFS.comment, Literal(row.description)))
```

## Testing strategy

Tests use `pytest` and `rdflib` against a hand-authored fictional cache and the existing `ontology/examples/sample.ttl` graph. They run fully offline and never import or invoke `refresh`.

- Assert that a matching label adds exactly one `owl:sameAs` and one `rdfs:comment`.
- Assert that an unmatched skill is reported and gains no triple.
- Assert that a matching skill keeps its original `rdfs:label` and type.
- Assert that a duplicate `skill_label`, an empty `qid`, or a malformed `qid` is rejected with the row number.
- Assert that identical input and cache produce byte-identical Turtle.
- Assert that the enriched graph still conforms to every shape in [`shapes/hr-shapes.ttl`](../shapes/hr-shapes.ttl) with the offline pySHACL gate.
- Test `refresh` request construction and failure handling without a live endpoint.

## Boundaries

- **Always:**
  - Record the source, the endpoint, the retrieval date, and the CC0 licence in tracked documentation.
  - Match on an exact label, and report every unmatched skill.
  - Keep the output deterministic and sorted.
  - Keep the enrich step offline.
  - Re-run the pySHACL gate on the enriched graph.
- **Ask first:**
  - Adding a dependency.
  - Adding an `hr:` term, which needs an ontology spec revision.
  - Changing the cache columns or the match rule.
  - Adding ESCO or another source.
- **Never:**
  - Guess a Q-ID from a label, or resolve an ambiguous name automatically.
  - Run `refresh` in `pytest` or CI.
  - Overwrite the input graph in place.
  - Modify `pipeline/build_graph.py` or the committed `data/` output.

## Success criteria

1. `python -m enrichment.enrich` writes a graph in which every cached skill carries exactly one `owl:sameAs` to the item named in the cache.
2. Unmatched skills are reported on exit and gain no triple; the command does not fail for that reason.
3. A duplicate, empty, or malformed cache row fails with the row number and the column name, and writes no output.
4. Identical input and cache bytes produce byte-identical Turtle, with LF line endings on every operating system.
5. The enriched graph parses with `rdflib`, uses no undeclared `hr:` term, and conforms to every shape in `shapes/hr-shapes.ttl` with zero violations and zero warnings.
6. `pytest tests/enrichment -v` passes without network access, Docker, or Oxigraph.
7. No dependency is added, and `pipeline/build_graph.py` is unchanged.
8. The tracked documentation records the source, endpoint, retrieval date, and CC0 1.0 licence; the tracked cache contains only CC0 Wikidata data and no personal data.

### Implementation evidence (2026-12-15)

- `uv run --frozen pytest tests/enrichment -q` → **28 passed** offline; full suite **410 passed, 20 skipped**.
- Manual CLI on `ontology/examples/sample.ttl` with the fictional fixture matched `Data Engineering`, was byte-identical across runs, and validated with **0 violations, 0 warnings**.
- 2026-12-19 line-ending amendment: `pytest tests/enrichment -q` → **29 passed** on Windows, including the new LF test, which failed before the fix; full suite **438 passed, 20 skipped**.
- `python -m enrichment.refresh` refreshed the three tracked rows from Wikidata on 2026-12-15; [`docs/enrichment.md`](../docs/enrichment.md) records the source, endpoint, retrieval date, and CC0 1.0 licence.
- Success criteria 1–8 are met by `enrichment/` and `tests/enrichment/`.

## Out of scope (deferred)

- **ESCO.** Its licence, its format, and its identifier scheme need a separate review. The capability map calls it optional.
- **Companies and people.** They are already real Wikidata entities from the snapshot; a second lookup adds nothing.
- **The web-app badge for skills.** Not this module: specified by the [web-app delta 2026-12-19](SPEC-web-app.md#delta-2026-12-19-skill-wikidata-badge) (draft), which reads `owl:sameAs` in `webapp/entity.py` and loads `hr-enriched.ttl` into the store. This module's code and output do not change.
- **Automatic disambiguation.** Curated Q-IDs only.
- **Periodic refresh.** The command is manual and explicit.
- **Linking skills to each other across sources**, for example a Wikidata-to-ESCO mapping.

## Decisions (approved 2026-12-15)

1. **Vocabulary:** `owl:sameAs` on each `hr:Skill` pointing at the Wikidata item; no `hr:` term and no ontology revision. A declared `hr:wikidataId` datatype property was rejected.
2. **Q-IDs confirmed:** `Data Analysis` → `Q1988917`, `Project Management` → `Q179012`, `Python` → `Q28865`.
3. **Python meaning:** the general-purpose programming language (`Q28865`), not the snake.
4. **Provenance:** record the endpoint, licence, and retrieval date once in tracked documentation; keep the cache columns as specified and add no per-row endpoint or query columns.
5. **Web-app skill badge:** deferred to a later web-app delta; enrichment V1 makes no web-app changes. That delta was drafted on 2026-12-19 (see above).

## AI usage

Generative AI assisted with this specification; Command Code recorded the 2026-12-15 decision resolutions. The project team approves the source scope, the vocabulary choice, the skill-to-item mapping, and the deferred list before implementation starts.
