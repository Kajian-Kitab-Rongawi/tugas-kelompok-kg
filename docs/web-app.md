# Web application

Project navigation: [README](../README.md) · [Agent instructions](../AGENTS.md) · [Capability map](../specs/CAPABILITY-MAP.md) · [Web-app spec](../specs/SPEC-web-app.md) · [Query guide](queries.md) · [Validation guide](validation.md)

The web application makes the HR graph usable in a browser. A thin FastAPI backend owns every SPARQL and SHACL call; a React single-page application renders the four pages. The [web-app spec](../specs/SPEC-web-app.md) is authoritative for the API contract; this page explains how to run it.

## Prerequisites

- Python 3.11+ and the project virtual environment (`pip install -r requirements.txt`).
- Node 24 (Vite 8 requires Node 20.19+ or 22.12+), for the frontend only.
- A local Oxigraph store with the built graph loaded (`docker compose up -d`, then `python -m pipeline.load_graph`). The backend reads the store; it never writes to it.
- The store location comes from `HR_OXIGRAPH_ENDPOINT`, default `http://127.0.0.1:7878/query`.

## Pages

| Route | Page | Shows |
|---|---|---|
| `#/` | Search | Labelled entities whose name contains the query, grouped by type with counts |
| `#/entity?iri=…` | Entity | Attributes, career timeline, skills, reporting, projects, Wikidata badge, neighbourhood graph |
| `#/console` | Console | A saved-query picker with typed inputs, and a free-form read-only SPARQL textarea |
| `#/quality` | Quality | The SHACL report, with a toggle that adds the demo violations |

Routing is `window.location.hash`, so one origin serves every page with no server-side fallback.

## Development

Two processes; Vite proxies `/api` to the backend, so no CORS setup is needed.

```sh
# Terminal 1: backend on 127.0.0.1:8000
uvicorn webapp.app:app --reload --port 8000

# Terminal 2: frontend on 127.0.0.1:5173, proxying /api to :8000
cd frontend && npm install && npm run dev
```

Open `http://127.0.0.1:5173/`.

## Build and serve on one origin

Vite writes the build into `webapp/static/`, which is git-ignored. The backend mounts it at `/` **after** every `/api` route, so the UI can never shadow an API path.

```sh
cd frontend && npm run build
cd .. && python -m webapp        # serves API and UI on 127.0.0.1:8000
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

The console is read-only: `/api/query` forwards only to Oxigraph's `/query` endpoint, and `/update` is never called. An update keyword in a free-form query is rejected with `400` before it reaches the store.

`/api/quality` re-fetches the default graph and reruns pySHACL on every request, which takes roughly 12 s for the 19k-triple graph. Caching is a known improvement (see the spec's Out of Scope table), not a V1 defect.

## When the store is down

Every route that needs the store returns a documented status instead of a stack trace:

| Status | When | Body |
|---|---|---|
| `503` | Oxigraph refuses the connection | `{"detail": "Oxigraph is not reachable at <url>: … Start it with 'docker compose up -d'."}` |
| `504` | Oxigraph does not answer within 30 s | `{"detail": "Oxigraph at <url> timed out after 30.0s"}` |
| `502` | Oxigraph answers non-2xx, or with a body we cannot use | the store's status and message, verbatim |

The pages show what the API returns: the message, with its HTTP status, in place of the result.

## Tests and checks

```sh
# Offline: no Docker, Oxigraph, or network
python -m pytest tests/webapp -v

# Frontend type-check and build
cd frontend && npm run typecheck && npm run build
```

The suite runs real SPARQL through rdflib against `tests/webapp/fixtures/graph.ttl`, so queries are exercised, not stubbed. The frontend has no test runner in V1; `tsc --noEmit`, the build, and the manual checklist in the plan are the guard.

Generative AI assisted in drafting this document.
