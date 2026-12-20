# Web application

Project navigation: [README](../README.md) · [Agent instructions](../AGENTS.md) · [Capability map](../specs/CAPABILITY-MAP.md) · [Web-app spec](../specs/SPEC-web-app.md) · [Query guide](queries.md) · [Validation guide](validation.md)

The web application makes the HR graph usable in a browser. A thin FastAPI backend owns every SPARQL and SHACL call; a React single-page application renders the six views over a cardless, theme-adaptive (Auto/Light/Dark) editorial layout. The [web-app spec](../specs/SPEC-web-app.md) is authoritative for the API contract; this page explains how to run it.

## Prerequisites

- Python 3.11+ and the project virtual environment (`uv sync`, see [packaging](packaging.md)).
- Node 22.12+ (verified with Node 24) and `pnpm` (10+), for the frontend workspace and dev orchestration. Vite 8 requires Node `^20.19 || >=22.12`, and `concurrently@10.1.0` raises the workspace floor to 22.12.
- A local Oxigraph store with the built graph loaded (`docker compose up -d`, then `pnpm store:load` or `python -m webapp.dev_store --replace`). The load prefers `data/generated/hr-enriched.ttl` when it is at least as new as `hr.ttl`, because only the enriched graph carries the skills' Wikidata links; see [loading the graph](enrichment.md#loading-into-the-store). The backend reads the store; it never writes to it.
- The store location comes from `HR_OXIGRAPH_ENDPOINT`, default `http://127.0.0.1:7878/query`.

## Pages

| Route | Page | Shows |
|---|---|---|
| `#/` | Directory & Search | Live graph statistics strip, interactive HR ontology schema diagram, graph composition bar, Top Skills and Top Employers charts, browsable category directory, pinned/recent entities, and live entity search with type filters and keyboard navigation (`↑`/`↓` + `Enter`) |
| `#/org` | Org Chart | Collapsible reporting hierarchy built from `hr:reportsTo` triples with expand/collapse all and live tree filtering |
| `#/entity?iri=…` | Entity | Profile banner with 6-facet coverage matrix, Career Span Gantt chart and timeline with durations, skills, projects, organisational unit card, visual reporting tree, Wikidata badge (employees/companies from QID; skills from `owl:sameAs`), zoomable/filterable neighbourhood SVG with `.svg` export, pin/compare actions, and contextual CQ2/CQ4/CQ5 panels |
| `#/compare?a=…&b=…` | Compare | Side-by-side comparison of two entities: shared/unique skills, shared projects and employers, Position Skill-Gap analysis (`hr:requiresSkill`), and employee CQ3 reporting path + CQ4 overlapping employment |
| `#/console` | Console | Visual CQ1–CQ5 picker with inline IRI name-lookup autocomplete, and a read-only SPARQL editor with line-number gutter, live query-type badge, prefix chips, snippets, query history, shareable `#/console?q=…` URLs, sortable/filterable results, auto numeric bar preview, and CSV/JSON/TSV/Turtle export |
| `#/quality` | Quality | SHACL validation flow visual, conformance ring gauge, KPI strip, clickable findings-by-shape bar chart, filterable validation table, and a toggle that adds the demo violations |

Routing is `window.location.hash`, so one origin serves every page with no server-side fallback.

### Global workspace controls

- **Quick-Jump (`Ctrl+K`):** Search and jump to any entity (or pinned/recent items) from any page.
- **Keyboard shortcuts (`?`):** `/` focuses search, `g` then `s`/`o`/`c`/`q` switches views, `t` cycles theme (`Auto` / `Light` / `Dark`), and `Ctrl+Enter` runs free-form SPARQL.
- **Demo walkthrough (`Demo guide`):** A 5-step interactive presentation checklist in the workspace context bar.
- **Store status & error handling:** Clicking the Oxigraph status indicator re-checks `/api/health`; HTTP 400/404/502/503/504 errors render structured `ErrorState` panels with verbatim messages and a Retry action.

## Development

Run `pnpm install` once from the repository root. Then start the whole stack in one command (Oxigraph via Docker Compose, auto-loading the graph if the store is empty — `hr-enriched.ttl` when current, else `hr.ttl` — FastAPI on `:8000`, and Vite on `:5173` proxying `/api` to `:8000`):

```sh
pnpm dev
```

Or run the services individually — for example, to spin up **only** the backend:

```sh
# Backend only on 127.0.0.1:8000 (or: uv run uvicorn webapp.app:app --reload --port 8000)
pnpm dev:backend

# Frontend only on localhost:5173, proxying /api to :8000
pnpm dev:frontend
```

Open `http://localhost:5173/` for the Vite dev server (or `http://127.0.0.1:8000/api/docs` when running only the backend).

## Build and serve on one origin

Vite writes the build into `webapp/static/`, which is git-ignored. The backend mounts it at `/` **after** every `/api` route, so the UI can never shadow an API path.

```sh
pnpm build
uv run python -m webapp        # serves API and UI on 127.0.0.1:8000
```

Open `http://127.0.0.1:8000/`. `python -m webapp` binds `127.0.0.1` only; the store has no authentication and must stay local.

## API

All paths are relative to the same origin. The full response shapes are in the [spec](../specs/SPEC-web-app.md#api-contract).

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | `{"status":"ok","store":"ok"\|"unreachable"}` |
| `GET` | `/api/search?q=<text>&limit=20` | Entities whose label contains `q` |
| `GET` | `/api/entity?iri=<iri>` | Everything the entity page shows |
| `GET` | `/api/neighbourhood?iri=<iri>` | Depth-1 nodes and edges |
| `GET` | `/api/queries` | The six saved queries with parameter metadata |
| `GET` | `/api/cq/{name}?<params>` | A saved query, bound and executed |
| `POST` | `/api/query` | Free-form SPARQL, read-only (`{"query": "…"}`) |
| `GET` | `/api/quality?demo=false` | The SHACL report for the store's default graph |

The console is read-only: `/api/query` forwards only to Oxigraph's `/query` endpoint, and `/update` is never called. An update keyword outside strings, comments, and IRIs in a free-form query is rejected with `400` before it reaches the store.

`/api/quality` validates the default graph on a cache miss, which takes roughly 12 s for the 19k-triple graph. Successful reports are held for 60 s in a process-local cache keyed by `demo`; errors are not cached.

## When the store is down

Every route that needs the store returns a documented status instead of a stack trace:

| Status | When | Body |
|---|---|---|
| `503` | Oxigraph refuses the connection | `{"detail": "Oxigraph is not reachable at <url>: … Start it with 'docker compose up -d'."}` |
| `504` | Oxigraph does not answer within 30 s | `{"detail": "Oxigraph at <url> timed out after 30.0s"}` |
| `502` | Oxigraph answers non-2xx, or with a malformed/unusable body (invalid SPARQL JSON or non-Turtle) | For a non-2xx answer, `{"detail": "<store body>", "storeStatus": <status>}`; for an unusable body, `{"detail": "<reason>"}` |

The pages show what the API returns: the message, with its HTTP status, in place of the result.

## Tests and checks

```sh
# Offline: no Docker, Oxigraph, or network
python -m pytest tests/webapp -v

# Frontend type-check and build
pnpm typecheck && pnpm build
```

The suite runs real SPARQL through rdflib against `tests/webapp/fixtures/graph.ttl`, so queries are exercised, not stubbed. The frontend has no test runner in V1; `tsc --noEmit`, the build, and the manual checklist in the plan are the guard.

Generative AI assisted in drafting this document.
