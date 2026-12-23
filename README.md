# Enterprise HR Knowledge Graph

A Knowledge Graph course project that models organizational structure, employment history, projects, and skills as RDF, then supports competency-question queries with SPARQL.

## Start here

- **Coding agents:** read [AGENTS.md](AGENTS.md) for project rules and the current work gate.
- **How it fits together:** read the [architecture](docs/architecture.md) and browse the [C4 diagrams](docs/c4/README.md).
- **Project structure and build order:** see the [capability map](specs/CAPABILITY-MAP.md).

## Status

All six modules are implemented and all six module specs are approved. The capability map's Stream 1 amendment is approved.

| Module | Spec | Code | Guide |
|---|---|---|---|
| `ontology` | [Approved](specs/SPEC-ontology.md) | Implemented | [Ontology](docs/ontology.md) |
| `data-pipeline` | [Approved](specs/SPEC-data-pipeline.md) | Implemented | [Data pipeline](docs/data-pipeline.md) |
| `queries` | [Approved](specs/SPEC-queries.md) | Implemented | [Queries](docs/queries.md) |
| `shacl-validation` | [Approved](specs/SPEC-shacl-validation.md) | Implemented | [Validation](docs/validation.md) |
| `web-app` | [Approved](specs/SPEC-web-app.md) | Implemented | [Web app](docs/web-app.md) |
| `enrichment` | [Approved](specs/SPEC-enrichment.md) | Implemented | [Enrichment](docs/enrichment.md) |

The pipeline fetches a Wikidata snapshot on demand, builds a deterministic RDF graph (its SHACL conformance is verified by the test suite), and loads it into a local Oxigraph store. The web app is a FastAPI backend and a single-canvas React application: a centered Search hero with an in-place Search ↔ SPARQL toggle, an interactive org-chart explorer, entity profiles, side-by-side comparisons, a read-only SPARQL console with the six saved CQ templates, and a data-quality page, with only a minimal utilities row (wordmark, theme, store status, Data quality) around the canvas.

## Get started

Everything below runs offline against the committed fixtures. Environment setup (`uv sync`, `pnpm install`), the fetch step, and the Oxigraph smoke tests are the only steps that can need network or Docker. Python 3.11+ is required; the web app also needs Node 22.12+ and `pnpm` (10+). The environment is managed with [uv](docs/packaging.md); without it, `pip install -r requirements.txt` still works.

```sh
# 1. Environment (uv; see docs/packaging.md)
uv sync && source .venv/bin/activate

# 2. Offline test suite (no Docker, Oxigraph, or network)
python -m pytest tests -q

# 3. Build the RDF graph from the committed fictional fixture (deterministic)
python -m pipeline.build_graph \
    --input tests/pipeline/fixtures/wikidata_employment.csv \
    --output data/generated/hr.ttl --seed 42

# 4. Validate the graph against the SHACL shapes
python -m validation data/generated/hr.ttl

# 5. Link skills to Wikidata from the tracked cache (offline, deterministic);
#    the store loads this file instead of hr.ttl while it is current
python -m enrichment.enrich --input data/generated/hr.ttl \
    --output data/generated/hr-enriched.ttl
```

To build from real Wikidata data instead, fetch a snapshot first (network; never in tests or CI), then pass `data/raw/wikidata_linkedin.csv` as `--input` to step 3:

```sh
python -m pipeline.fetch_wikidata --limit 2000 --output data/raw/wikidata_linkedin.csv
```

Run the triple store and the Oxigraph query smoke tests:

```sh
docker compose up -d
python -m webapp.dev_store --replace    # same as pnpm store:load; see below
HR_OXIGRAPH_ENDPOINT=http://localhost:7878/query python -m pytest tests/queries -v
```

`pnpm store:load` (or `python -m webapp.dev_store --replace`) loads `data/generated/hr-enriched.ttl` when it is at least as new as `hr.ttl`, so enriched skills show their Wikidata badge; otherwise it loads `hr.ttl` and warns if the enriched file is stale. To load one specific file, use `python -m pipeline.load_graph --input <file>`.

Run the full dev stack (Oxigraph, auto-loading the same graph if the store is empty, FastAPI backend, and Vite dev server) with [pnpm](docs/packaging.md#frontend-workspace), with the virtual environment from step 1 active:

```sh
pnpm install
pnpm dev              # UI on http://localhost:5173, API on :8000, Oxigraph on :7878
pnpm dev:network      # same stack; Vite UI also reachable from other devices (--host 0.0.0.0)
pnpm dev:backend      # backend only on http://127.0.0.1:8000 (without Vite)
```

Or build and serve the web application on one origin (`127.0.0.1:8000`):

```sh
pnpm build
python -m webapp      # http://127.0.0.1:8000
pnpm store:down
```

Each module's guide has the full detail: [data pipeline](docs/data-pipeline.md), [enrichment](docs/enrichment.md), [queries](docs/queries.md), [validation](docs/validation.md), [web-app](docs/web-app.md), and the [ontology spec](specs/SPEC-ontology.md).

## Documentation

| Document | Purpose |
|---|---|
| [Agent instructions](AGENTS.md) | Workflow, constraints, and sources of truth |
| [Capability map](specs/CAPABILITY-MAP.md) | Modules, dependencies, and cross-module decisions |
| [Architecture](docs/architecture.md) | How the modules fit together, the data flow, and the design decisions |
| [C4 diagrams](docs/c4/README.md) | Nine Mermaid views generated from [`docs/architecture.dsl`](docs/architecture.dsl): context, containers, components, request flows, and local deployment |
| [Ontology spec](specs/SPEC-ontology.md) | Approved RDF schema and ontology acceptance criteria |
| [Data-pipeline spec](specs/SPEC-data-pipeline.md) | Approved source mapping and pipeline contract |
| [Queries spec](specs/SPEC-queries.md) | Approved query definitions for CQ1-CQ5 |
| [SHACL validation spec](specs/SPEC-shacl-validation.md) | Approved data-quality shapes and validation report |
| [Web-app spec](specs/SPEC-web-app.md) | Approved browser UI and FastAPI backend specification |
| [Single-canvas frontend spec](specs/SPEC-single-canvas-frontend.md) | Approved and implemented single-canvas frontend delta (supersedes focused search home and non-landing hierarchy) |
| [Focused search home spec](specs/SPEC-search-home-focus.md) | Historical delta, superseded by the single-canvas frontend spec |
| [Non-landing UI hierarchy spec](specs/SPEC-non-landing-ui-hierarchy.md) | Historical delta, superseded by the single-canvas frontend spec |
| [Enrichment spec](specs/SPEC-enrichment.md) | Approved Skill-to-Wikidata linking |
| [pnpm workspace spec](specs/SPEC-pnpm-workspace.md) | Implemented pnpm workspace and dev-stack orchestration |
| [Data-pipeline guide](docs/data-pipeline.md) | Wikidata source, snapshot contract, run commands, and verification record |
| [Ontology guide](docs/ontology.md) | CQ-to-term coverage, FOAF/ORG alignment, and modeling conventions |
| [Query guide](docs/queries.md) | Query catalogue, parameters, and example results |
| [Validation guide](docs/validation.md) | SHACL shapes, validation command, and report format |
| [Enrichment guide](docs/enrichment.md) | Skill-to-Wikidata provenance, cache contract, and run commands |
| [Web-app guide](docs/web-app.md) | Prerequisites, dev and build commands, endpoint table, and the 503/504 behaviour |
| [Packaging guide](docs/packaging.md) | uv environment, why the source stays at the root, and the cost of a future `src/` move |
| [AI usage policy](docs/ai-usage-policy.md) | Attribution and use of generative AI |
| [Task backlog](docs/backlog.md) | Open decisions, deferred tasks, and their triggers |
| [Spec decisions intent](docs/intent/spec-decisions.md) | Confirmed 2026-12-15 decisions for specs and deferred improvements |
| [HRIS feature map intent](docs/intent/cq-to-hris-feature-map.md) | Confirmed 2026-12-22 CQ1–CQ5 → HRIS-core concept map (course/research framing; not a spec) |
| [HRIS stakeholder research](docs/research/hris-stakeholder-research.md) | 2026-12-22 research brief behind the HRIS feature map (not a spec) |
| [Wikidata revision handoff](docs/data-pipeline-wikidata-revision.md) | Historical 2026-12-07 record of the Kaggle-to-Wikidata source revision |
| [Data-pipeline plan and governance update](docs/data-pipeline-plan-approval.md) | Historical 2026-12-07 plan and governance record |
| [Wikidata mapping input summary](docs/wikidata-mapping-input-summary.md) | Historical 2026-12-07 pre-revision model inventory |
| [Completed ontology plan](docs/archive/tasks/plan-ontology.md) | Archived ontology implementation notes |
| [Completed data-pipeline plan](docs/archive/tasks/plan-data-pipeline.md) | Archived data-pipeline implementation notes |
| [Completed pnpm workspace plan](docs/archive/tasks/plan-pnpm-workspace.md) | Archived pnpm workspace implementation notes |
| [Completed web-app plan](docs/archive/tasks/plan-web-app.md) | Archived web-app implementation notes |
| [Completed audit-fix plan](docs/archive/tasks/plan-audit-fixes.md) | Archived main-branch audit fix notes |
| [Completed enrichment/CI/cache plan](docs/archive/tasks/plan-enrichment-ci-cache.md) | Archived CI gate, quality cache, and enrichment notes |
| [Completed non-landing UI hierarchy plan](docs/archive/tasks/plan-non-landing-ui-hierarchy.md) | Archived presentation-hierarchy implementation notes |

The schema is [`ontology/hr.ttl`](ontology/hr.ttl); its fictional example fixture is [`ontology/examples/sample.ttl`](ontology/examples/sample.ttl). Ontology tests are in [`tests/ontology/`](tests/ontology/).

Generative AI assisted in drafting the startup commands and refreshing this README.
