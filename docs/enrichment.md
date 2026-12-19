# Skill enrichment

`enrichment/` links each synthetic `hr:Skill` in the generated graph to its Wikidata item and adds a short English description. It writes a second Turtle file so `data/generated/hr.ttl` and the pipeline's byte-identical output stay untouched.

## Provenance

- **Source:** Wikidata, CC0 1.0 (`https://creativecommons.org/publicdomain/zero/1.0/`).
- **Endpoint:** `https://www.wikidata.org/w/api.php`
- **Query parameters:** `action=wbgetentities`, `ids=<qid>`, `props=labels|descriptions|info`, `languages=en`, `format=json`
- **Last refresh:** 2026-12-15 (also recorded per row in the `retrieved` column)
- **Tracked cache:** [`enrichment/cache/wikidata_skills.csv`](../enrichment/cache/wikidata_skills.csv)
- **Confirmed skill items (2026-12-15):** `Data Analysis` → Q1988917, `Project Management` → Q179012, `Python` → Q28865.

The cache contains only CC0 Wikidata data and no personal data. The fictional test cache at `tests/enrichment/fixtures/skills.csv` is separate from the tracked cache.

## Cache columns

| Column | Meaning | Required |
|---|---|---|
| `skill_label` | Exact, case-sensitive `rdfs:label` of an `hr:Skill` | Yes |
| `qid` | Wikidata item identifier, `Q[1-9][0-9]*` | Yes |
| `wikidata_label` | English label from the last refresh | No |
| `description` | English description from the last refresh | No |
| `revision` | Wikidata `lastrevid` used for the refresh | No |
| `retrieved` | ISO 8601 date of the last refresh | No |

One row per skill label. Duplicate labels and empty or malformed `qid` values are rejected with the row number and column name. The refresh command never chooses a Q-ID; the mapping is a human decision.

## Commands

Offline enrichment (no network, Docker, or Oxigraph):

```sh
python -m enrichment.enrich \
    --input data/generated/hr.ttl \
    --cache enrichment/cache/wikidata_skills.csv \
    --output data/generated/hr-enriched.ttl
```

Defaults are `--input data/generated/hr.ttl`, `--cache enrichment/cache/wikidata_skills.csv`, and `--output data/generated/hr-enriched.ttl`.

Optional network refresh of labels, descriptions, revisions, and retrieval dates:

```sh
python -m enrichment.refresh --cache enrichment/cache/wikidata_skills.csv
```

## Loading into the store

The store does not read `hr-enriched.ttl` on its own. `pnpm store:load` and the `pnpm dev` auto-load (both `python -m webapp.dev_store`) choose the file to load:

| Files in `data/generated/` | Loaded |
|---|---|
| `hr-enriched.ttl` at least as new as `hr.ttl`, or only `hr-enriched.ttl` | `hr-enriched.ttl` |
| `hr-enriched.ttl` older than `hr.ttl` | `hr.ttl`, with a warning to re-run `python -m enrichment.enrich` |
| Only `hr.ttl` | `hr.ttl` |

So after rebuilding the graph, re-run the enrich step before `pnpm store:load`, or the skills lose their links. With the enriched graph loaded, a skill's entity page shows its Wikidata badge (for example `Python` → `Q28865`); the web app reads `owl:sameAs` and never imports this module. `--input <file>` overrides the choice.

## Tests

Tests run offline with `urllib.request.urlopen` patched; refresh never runs in `pytest` or CI:

```sh
python -m pytest tests/enrichment -v
```

## Match and output rules

- A skill matches when its `rdfs:label` equals a cache `skill_label` exactly.
- A matched skill gets one `owl:sameAs` to `http://www.wikidata.org/entity/<qid>` and one `rdfs:comment` when the cached description is non-empty.
- Unmatched skills are printed in the report and gain no triple; the command still exits 0.
- Other triples and the input graph are unchanged. The command refuses to write over its input path.
- Output is sorted and deterministic, with LF line endings on every operating system: identical input and cache produce byte-identical Turtle on Windows, macOS, and Linux.
- The enriched graph is checked by the same offline pySHACL gate as the pipeline output.

Generative AI (Command Code) drafted this guide from the approved enrichment spec and the implementation.
