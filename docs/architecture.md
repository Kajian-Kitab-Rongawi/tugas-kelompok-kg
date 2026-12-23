# Architecture

Project navigation: [README](../README.md) · [Agent instructions](../AGENTS.md) · [Capability map](../specs/CAPABILITY-MAP.md) · [C4 diagrams](c4/README.md) · [Ontology guide](ontology.md) · [Enrichment guide](enrichment.md) · [Web-app guide](web-app.md)

This page explains how the Enterprise HR Knowledge Graph fits together and why it is built this way. It is for a developer who is new to the repository and wants the whole picture before opening code. The commands live in the [README](../README.md) and in each module guide; the structure lives in the [C4 diagrams](c4/README.md), generated from [`architecture.dsl`](architecture.dsl).

## The system in one paragraph

The project models people, employment history, projects, and skills as RDF and answers five competency questions (CQ1 to CQ5) with SPARQL. Real employee, company, and employment records come from a Wikidata snapshot. Reporting lines, projects, skills, and flags are synthetic and generated from a fixed seed. An Oxigraph triple store holds the graph. A FastAPI backend reads the store and serves a React application with one calm single canvas: a centered Search hero that toggles in place to a SPARQL console, an entity profile, contextual comparison, org-chart, and data-quality destinations, and only a minimal utilities row.

## Data flow

```mermaid
flowchart LR
  WD[(Wikidata)] -->|fetch, on demand| CSV["data/raw/wikidata_linkedin.csv<br/>ignored snapshot"]
  CSV -->|"normalize and build, seed 42<br/>(SHACL checked in tests)"| TTL["data/generated/hr.ttl<br/>sorted Turtle, ignored"]
  WD -->|"refresh, on demand"| CACHE["enrichment/cache/wikidata_skills.csv<br/>tracked"]
  TTL -->|"offline enrich"| ENR["data/generated/hr-enriched.ttl<br/>sorted Turtle, ignored"]
  CACHE --> ENR
  TTL -->|"replace default graph<br/>PUT /store?default"| OX[("Oxigraph<br/>127.0.0.1:7878")]
  ENR -->|"preferred when current<br/>PUT /store?default"| OX
  OX -->|"SPARQL POST /query<br/>GET /store?default"| API["FastAPI<br/>127.0.0.1:8000"]
  API --> UI[React application]
  API --> SH[SHACL validation]
```

Only the fetch and enrichment refresh commands touch the network, and only when someone runs them. Everything else runs offline, which is why the build and enrichment are deterministic and the same input gives byte-identical Turtle. Neither the snapshot nor the generated graphs are committed.

## The modules

| Module | Code | What it does |
|---|---|---|
| ontology | `ontology/hr.ttl` | Seven classes and fourteen properties in the `hr:` namespace; see the [schema diagram](ontology.md#schema). |
| data-pipeline | `pipeline/` | Fetch, normalize, build, and load. |
| queries | `queries/*.rq` | Six saved queries for CQ1 to CQ5, with a binder that fills in typed parameters. |
| shacl-validation | `validation/`, `shapes/` | Ten shapes and a stable JSON report. |
| web-app | `webapp/`, `frontend/` | The API and the browser application. |
| enrichment | `enrichment/` | Links the three synthetic skills to Wikidata items with `owl:sameAs` and `rdfs:comment`, writing a second Turtle file. |

The build order is ontology → data-pipeline → queries, enrichment, and shacl-validation (in parallel) → web-app. The [capability map](../specs/CAPABILITY-MAP.md) records the dependencies, and each module has a spec in [`specs/`](../specs/).

## Design decisions

The decisions below are recorded in the specs and guides linked in the last column. None has a standalone decision record.

| Decision | Reason | Recorded in |
|---|---|---|
| Oxigraph as the only store, no reasoner, no stored inferences | One Docker container is enough, and indirect reporting is a property path (`hr:reportsTo+`), so nothing has to be materialised. | [Capability map](../specs/CAPABILITY-MAP.md#cross-module-decisions) |
| SHACL as the advanced feature instead of OWL reasoning | SHACL runs alongside Oxigraph unchanged. OWL reasoning would need another store and would reverse the decision above. | [Capability map](../specs/CAPABILITY-MAP.md#why-this-amendment) |
| Real Wikidata data plus a synthetic layer | Wikidata has employment history but no reporting lines, projects, or skills. | [Data-pipeline guide](data-pipeline.md) |
| Employment as its own node | Work history carries dates and a title, so an employee links to an Employment, and the Employment links to a Company. | [Ontology guide](ontology.md#modelling-conventions) |
| The backend is the only code that talks to the store | One boundary means one place to enforce read-only access and IRI validation. | [Web-app spec](../specs/SPEC-web-app.md) |
| React with Vite, no router, no graph library | The hash route covers all canvas states, and a deterministic SVG ring covers the neighbourhood graph. Cytoscape.js and YASGUI were declined for the first version. | [Web-app spec](../specs/SPEC-web-app.md) |
| A uv virtual project with the source at the repository root | The `pythonpath` setting fixes the failing `pytest` commands without moving any file. | [Packaging guide](packaging.md) |

## What runs where

The store, the backend, and the Vite dev server each run as a separate process on the developer's machine. By default all three bind loopback, because the store has no authentication. `pnpm dev:network` opts into exposing only the Vite UI on `0.0.0.0`; the API and store stay on loopback and remote browsers reach `/api` through the Vite proxy (see the [web-app guide](web-app.md#development)).

```mermaid
flowchart TD
  A[pnpm dev] --> B["pnpm store:up<br/>docker compose up -d"]
  B --> C["python -m webapp.dev_store<br/>waits up to 15 s for Oxigraph"]
  C -->|no answer| X["exits with an error<br/>nothing else starts"]
  C -->|store already has triples| E
  C -->|"store empty, a graph exists<br/>(hr-enriched.ttl when current, else hr.ttl)"| D["replace_graph<br/>PUT /store?default"] --> E
  C -->|"store empty, no graph file"| M["prints the build commands"] --> E
  E["pnpm dev:services<br/>concurrently --kill-others"] --> F["uvicorn --reload<br/>:8000"]
  E --> G["Vite<br/>:5173, proxies /api to :8000<br/>(pnpm dev:network binds 0.0.0.0)"]
```

The single-origin build drops Vite. `pnpm build` writes the bundle into `webapp/static/`, and `python -m webapp` serves the API and the UI from `127.0.0.1:8000`. The backend mounts the static files after every `/api` route, so the UI cannot shadow an endpoint. The [deployment view](c4/README.md#local-development-deployment) shows the development layout.

## How a request travels

The entity page sends three kinds of request. The page calls `/api/entity` for the profile, the neighbourhood graph component calls `/api/neighbourhood` on its own, and the contextual CQ panel calls `/api/cq/{name}` (CQ4 for an employee, CQ2 for a company, CQ5 for a position). Each route validates the IRI against the HR namespace, binds or builds a query from a template, and sends it through the store client. The entity route runs six SELECT queries (seven for a skill, which also reads its `owl:sameAs` Wikidata link), the neighbourhood route runs two, and the saved CQ route hands parameters to the query binder. The neighbourhood keeps only HR-namespace nodes. The [request-flow diagram](c4/README.md#request-flow-entity-page) shows the steps.

The Org Chart explorer and Compare's position skill-gap lookup send read-only ad-hoc SPARQL through `POST /api/query`. Search calls `/api/search`; Compare also runs CQ3 and CQ4 through `/api/cq/{name}`, and the Console uses `/api/queries` for its template picker and `POST /api/query` for the editor. The entity profile's contextual CQ panels call `/api/cq/{name}` as described above.

The data-quality page is the expensive one. `/api/quality` fetches the whole default graph through the Graph Store Protocol and runs pySHACL over it on a cache miss, which takes about 12 seconds on the current 19,000-triple graph. Successful reports are cached in-process for 60 seconds per `demo` flag; errors are not cached.

## Boundaries that hold the design together

- The store client calls `/query` and the Graph Store GET and never `/update`. The console also rejects update keywords before a query leaves the backend.
- Every IRI that enters a query matches `^https://example\.org/hr#[A-Za-z0-9_.-]+$` and is serialised as a `URIRef`, never spliced in as raw text.
- The demo violations in `shapes/demo-violations.ttl` are added to an in-memory copy of the graph. They never reach a file or the store.
- Tests run without network, Docker, or Oxigraph. The web-app tests answer SPARQL with rdflib over a fictional fixture. The optional live checks need a running store and are skipped otherwise.
- CI runs the ontology, pipeline, enrichment, queries, validation, and web-app suites plus the frontend typecheck/build job on every pull request and every push to `main` and `dev`. It also runs [`scripts/check-docs.sh`](../scripts/check-docs.sh), which rejects tracked local-only files and broken relative Markdown links; the tracked-file guard is available as a pre-commit hook via `git config core.hooksPath .githooks`.

## Where to go next

- To run it, start with the [README get started section](../README.md#get-started).
- To change a module, read its spec first, because the repository changes the spec before the code ([AGENTS.md](../AGENTS.md)).
- To see every diagram, open the [C4 diagrams](c4/README.md). To change one, edit `architecture.dsl` and rerun `docs/c4/export.sh`.

Generative AI assisted in drafting this document from the specs, the guides, and the source, and in refreshing it for the single-canvas web-app UI and network dev server.
