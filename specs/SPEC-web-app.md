# Spec: web-app — V1

Status: **Approved — reviewed 2026-12-15.** The frontend stack was approved on 2026-12-09 (React + Vite); this closes [open question 2](CAPABILITY-MAP.md#cross-module-open-questions) of the capability map. The 2026-12-15 review added the 60 s demo-keyed quality-report cache requirement. **Delta 2026-12-19 (skill Wikidata badge): draft — pending team review;** see [delta 2026-12-19](#delta-2026-12-19-skill-wikidata-badge). **Delta 2026-12-20 (frontend portal redesign and explorer views): draft — pending team review;** see [delta 2026-12-20](#delta-2026-12-20-frontend-portal-redesign-and-explorer-views). **Delta 2026-12-22 (saved query seeds the free-form SPARQL editor): implemented;** see [delta 2026-12-22](#delta-2026-12-22-saved-query-seeds-the-free-form-sparql-editor). **Delta 2026-12-23 (single-canvas frontend): implemented — see [single-canvas frontend spec](SPEC-single-canvas-frontend.md).**

Module id: `web-app` (see the [capability map](CAPABILITY-MAP.md)). Depends on the [queries module](SPEC-queries.md) for the saved CQ queries, the [SHACL validation module](SPEC-shacl-validation.md) for the data-quality report, and the data-pipeline module for the Oxigraph store.

Related: [project guide](../README.md) · [query guide](../docs/queries.md) · [validation guide](../docs/validation.md) · [pnpm workspace spec](SPEC-pnpm-workspace.md) · [single-canvas frontend spec](SPEC-single-canvas-frontend.md) · [focused search home spec](SPEC-search-home-focus.md) (historical) · [non-landing UI hierarchy spec](SPEC-non-landing-ui-hierarchy.md) (historical).

## Objective

A browser application that makes the HR graph usable by its two audiences: HR staff and managers, who search for people and read an entity page, and developers, who need a free-form SPARQL console and a data-quality page. A thin FastAPI backend owns the SPARQL and SHACL calls; a React single-page application renders them.

It covers the four Stream 1 requirements assigned to this module by the [capability map](CAPABILITY-MAP.md#why-this-amendment): entity search, entity view, a query interface, and the SHACL report (the fourth Stream 1 item, external enrichment, belongs to the `enrichment` module and is not required here — see below).

**Success:** with the pipeline graph loaded into local Oxigraph, an HR reader can go from a name to a filled entity page in two clicks, a developer can run CQ1-CQ5 and any ad-hoc SELECT from the browser, and a data steward can read the current SHACL report — with no dependency on a network service beyond the local store.

## Decisions taken in this version

| Decision | Choice | Why |
|---|---|---|
| Graph source | Live Oxigraph over SPARQL HTTP | Reads the same store the queries module is tested against; no second copy of the graph to keep in sync. |
| Frontend | React 19 + Vite 8 + TypeScript | Approved stack; no server-side rendering, no meta-framework. |
| Routing | `window.location.hash` | Avoids the server-side history fallback a `BrowserRouter` needs from FastAPI. Six routes do not justify a router dependency. |
| SPARQL console | `<textarea>` + results table | YASGUI is loaded from a CDN, which breaks the offline test rule and adds a dependency for a text box. Prefixes are prefilled instead. |
| Neighbourhood graph | Deterministic SVG, one radial ring | Cytoscape.js adds a dependency and a non-deterministic force layout for a graph whose neighbourhoods are small (12 `hr:reportsTo` triples in the 2,000-row snapshot). A radial layout is reviewable and testable. |
| Wikidata badge | Derived from the IRI for Employee and Company; from `owl:sameAs` for Skill ([delta 2026-12-19](#delta-2026-12-19-skill-wikidata-badge)) | Employee and Company local names already end in the Wikidata QID (`hr:employee-Q100395042`). Skill IRIs carry no QID; the `enrichment` module links each matched skill to its Wikidata item with `owl:sameAs`, and the backend reads that triple from the store. No code import from `enrichment`. |
| Console scope | Read-only | The backend forwards only to Oxigraph's `/query` endpoint; `/update` is never called. A console that can wipe the graph is a foot-gun, not a feature. |

## Tech Stack

- Python 3.11+.
- Backend: `fastapi==0.166.0`, `uvicorn==0.56.0`. `fastapi` and the `web-app` backend were approved in the capability map; `uvicorn` is that backend's ASGI server. **These three pins were approved by the team on 2026-12-09.**
- Direct dependency: `typing-extensions==4.16.0`, imported by `webapp/models.py` for `TypedDict` on Python 3.11; declared directly in `pyproject.toml` on 2026-12-15.
- Test-only: `httpx2==2.18.1`, required by `fastapi.testclient`. Starlette 1.10 deprecated the plain `httpx` client, so this is the supported package. No other test dependency.
- Reused as-is: `rdflib==7.6.0`, `pyshacl==0.40.2`, `queries.bind_query`, `validation.validate_graph`. Standard library for HTTP to Oxigraph (`urllib.request`).
- Frontend: `react@19.3.1`, `react-dom@19.3.1`, `vite@8.4.2`, `@vitejs/plugin-react@6.3.1`, `typescript@7.0.2`, `@types/react@19.3.3`, `@types/react-dom@19.3.0`. No runtime dependency beyond React.
- Node 24 (Vite 8 requires Node 20.19+ or 22.12+) and pnpm 10+ for the workspace. The workspace tooling (`pnpm`, `concurrently`) is governed by the [pnpm workspace spec](SPEC-pnpm-workspace.md).

Nothing here changes an existing module. `ontology/examples/sample.ttl`, `tests/queries/`, and `queries/*.rq` are read-only.

## Commands

```sh
# Setup (uv environment; see docs/packaging.md)
uv sync && source .venv/bin/activate
pnpm install

# Prerequisite: a loaded local store (see the data-pipeline guide)
docker compose up -d
python -m pipeline.load_graph --input data/generated/hr.ttl \
    --endpoint 'http://localhost:7878/store?default'

# Development: full stack (Oxigraph, auto-load, API :8000, Vite :5173)
pnpm dev

# Backend only on :8000, without Vite
pnpm dev:backend

# Offline tests (no Docker, Oxigraph, or network)
pytest tests/webapp -v

# Type-check and build the frontend; Vite writes into webapp/static
pnpm typecheck
pnpm build

# Serve the built application (API + UI on one origin)
python -m webapp
```

The store location comes from `HR_OXIGRAPH_ENDPOINT`, the same variable the queries module uses, and defaults to `http://127.0.0.1:7878/query`. The Graph Store Protocol URL is derived from it by replacing the path with `/store?default`.

## Project Structure

```text
specs/
  SPEC-web-app.md                  → This specification
webapp/
  __init__.py
  app.py                           → FastAPI app: routes, static mount, dependency wiring
  models.py                        → TypedDict response models for the OpenAPI contract
  graph.py                         → StoreClient (SPARQL over HTTP, Graph Store fetch)
  entity.py                        → SPARQL for search, entity view, neighbourhood
  catalogue.py                     → Curated metadata for the six saved CQ queries
  dev_store.py                     → Oxigraph readiness and auto-load for pnpm dev
  __main__.py                      → python -m webapp (uvicorn on 127.0.0.1:8000)
  static/                          → Vite build output (git-ignored)
frontend/
  package.json
  vite.config.ts                   → build.outDir = ../webapp/static; dev proxy /api → :8000
  index.html
  src/
    main.tsx
    App.tsx                        → Single-canvas shell: hash routes, minimal utilities row, theme control, store status, one-step back state
    api.ts                         → Typed fetch wrappers for every endpoint
    storage.ts                     → localStorage helpers for theme and Console query history only
    styles.css                     → Cardless editorial design system, Light/Dark tokens, print & motion
    pages/Search.tsx               → Search hero, grouped results, type filters, keyboard navigation
    pages/OrgChart.tsx             → Collapsible hr:reportsTo hierarchy explorer (#/org, optional ?iri= branch focus)
    pages/Entity.tsx               → Entity profile, facet coverage, org tree, contextual CQ2/CQ4/CQ5, Compare and Open org chart actions
    pages/Compare.tsx              → Side-by-side comparison, Position Skill-Gap, CQ3 path, CQ4 overlap
    pages/Console.tsx              → Saved-query picker, SPARQL editor, exports, share URLs, history, results
    pages/Quality.tsx              → SHACL conformance gauge, shape breakdown chart, filterable table
    components/Neighbourhood.tsx   → Deterministic SVG graph with zoom, type filter, and .svg export
    components/Timeline.tsx        → Career Span Gantt chart and employment timeline
    components/ErrorState.tsx      → Structured HTTP 400/404/502/503/504 error cards with retry
    components/ErrorBoundary.tsx   → React runtime error recovery boundary
    components/Toast.tsx           → Event-driven action feedback toasts
    components/Icons.tsx           → Inline SVG icons and entity monogram avatars
    components/useModalFocus.ts    → Focus trap and focus restoration for modals
tests/
  webapp/
    conftest.py                    → FakeStore over an rdflib fixture
    fixtures/graph.ttl             → Hand-authored fictional graph with QID-style IRIs
    test_search.py
    test_entity.py
    test_neighbourhood.py
    test_console.py
    test_quality.py
    test_catalogue.py
    test_graph.py                  → StoreClient response parsing and error mapping
    test_health.py                 → /api/health reports store reachability
    test_dev_store.py              → Offline tests for webapp.dev_store
    test_openapi.py                → Concrete response schemas in /api/openapi.json
    test_live.py                   → Optional, skipped without HR_OXIGRAPH_ENDPOINT
```

## API contract

The backend responses are the frontend contract. The route response shapes are declared as `TypedDict` models in `webapp/models.py` and exposed by `/api/openapi.json`. Paths below are relative to the same origin.

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | `{"status":"ok","store":"ok"\|"unreachable"}` |
| `GET` | `/api/search?q=<text>&limit=20` | Entities whose label contains `q`, case-insensitive |
| `GET` | `/api/entity?iri=<iri>` | Everything the entity page shows, in one response |
| `GET` | `/api/neighbourhood?iri=<iri>` | Depth-1 nodes and edges |
| `GET` | `/api/queries` | The six saved queries with their parameter metadata and raw SPARQL template |
| `GET` | `/api/cq/{name}?<params>` | A saved query, bound and executed |
| `POST` | `/api/query` | Free-form SPARQL, read-only |
| `GET` | `/api/quality?demo=false` | The SHACL report for the store's default graph |

Shared shapes:

```json
// node reference
{"iri": "https://example.org/hr#company-Q10001", "label": "Deventer", "type": "Company"}

// search
{"results": [{"iri": "...", "label": "...", "type": "Employee"}], "truncated": false}

// entity
{
  "iri": "...", "label": "Laimdota Zizmare", "types": ["Employee"],
  "wikidataId": "Q100395042",
  "belongsTo": {"iri": "...", "label": "Engineering"} | null,
  "employments": [{
    "iri": "...", "company": {...}, "jobTitle": null,
    "startDate": "2017-09-26", "endDate": "2019-06-27", "isManagerial": false,
    "position": {"iri": "...", "label": "...", "isKeyPosition": false} | null
  }],
  "skills": [...], "projects": [{"iri": "...", "label": "...", "isLead": false}],
  "manager": {...} | null, "reports": [...], "reportingChain": [...]
}

// neighbourhood
{"nodes": [{"id": "...", "label": "...", "type": "Employee"}],
 "edges": [{"source": "...", "target": "...", "predicate": "https://example.org/hr#reportsTo"}],
 "truncated": false}

// query result, one of
{"kind": "bindings", "columns": ["employee", "employeeLabel"], "rows": [["...", "..."]]}
{"kind": "boolean", "value": true}
{"kind": "graph", "contentType": "text/turtle", "data": "<...>"}
```

Rules that the contract depends on:

- `iri` inputs must match `^https://example\.org/hr#[A-Za-z0-9_.-]+$`. Anything else is `400`. The IRI is serialised with `URIRef(...)` in the query, never interpolated raw, so a crafted value cannot inject SPARQL.
- `/api/search` ranks matches that start with `q` before matches that only contain it, then falls back to alphabetical label and IRI for determinism. It searches only the six labelled node types (`Employee`, `Company`, `Project`, `Skill`, `Position`, `OrgUnit`) and caps the response at `limit` (default 20, maximum 100).
- An unknown but well-formed IRI is `404` for `/api/entity` and `/api/neighbourhood`.
- An unreachable store is `503` with `{"detail": "Oxigraph is not reachable at <url>: <reason>. Start it with 'docker compose up -d'."}`.
- A non-2xx store answer is `502` with `{"detail": "<store body>", "storeStatus": <status>}`; a malformed or unusable store body is `502` with `{"detail": "<reason>"}`.
- `employments` is ordered by `startDate` descending, ongoing first. `reportingChain` is ordered nearest manager first and excludes the employee. Missing relations are `null` or `[]`, never omitted.
- `wikidataId` is, for Employee and Company, the trailing `Q<digits>` of the local name. For Skill, it is the QID of an `owl:sameAs` object matching `^http://www\.wikidata\.org/entity/(Q[1-9][0-9]*)$`; other `owl:sameAs` objects are ignored, and if several match, the lowest QID by number wins so the answer is deterministic. Otherwise `null`.
- `/api/neighbourhood` returns only nodes in the HR namespace. External IRIs, such as a skill's `owl:sameAs` Wikidata item, are omitted with their edges, because the entity page cannot open them; the link is shown as `wikidataId` instead.
- `/api/query` inspects the store's response `Content-Type` rather than sniffing the query text. The frontend displays at most 500 bindings rows and states how many were withheld.
- Every store request uses a 30 s socket timeout and fails as `503` (unreachable) or `504` (timeout). There is no server-side row cap: Oxigraph has already computed and serialised the full result before the backend reads it, so truncating in the backend would pay the cost and then withhold the answer. The timeout is the guard that matters — it stops a query that never finishes from holding the single worker.
- `/api/quality` fetches the default graph via the Graph Store Protocol, parses it with rdflib, and calls `validation.validate_graph` on a cache miss. The app keeps a process-local 60 s TTL cache of successful reports keyed by `demo`; cache hits return the same report without fetching or validating, and errors are never cached. The report format is exactly as documented in [the validation guide](../docs/validation.md#report-format); the web-app never reshapes it.
- `/api/cq/{name}` coerces each parameter by its catalogue type: `iri` → `URIRef`, `int` → `int`, `date`/`string` → `Literal`. An unknown name or parameter is `400`.
- `/api/queries` includes each query's raw `queries/<name>.rq` text as `sparql`. The template is unbound: its example `VALUES` line runs as-is. The Console uses it to initialize the free-form editor when a saved query is chosen.

## Pages

The 2026-12-23 single-canvas delta replaces the earlier eight-destination portal with one canvas. Persistent chrome is limited to a compact utilities row: wordmark → `#/`, theme control (Auto/Light/Dark, `t`), clickable store status, and a plain **Data quality** link with no live badge or preload. There is no persistent destination navigation, breadcrumb/context strip, route/scroll progress, back-to-top control, or multi-tab chrome.

1. **Search hero (`#/`)** — the large centered, labelled entity-search field is the visual focus. Results are grouped by type with counts and type-filter pills; selecting a result opens `#/entity?iri=…`. Loading, empty, truncated, and error/retry states are explicit. `↑`/`↓` select and `Enter` opens; `/` focuses search while it is active. No graph statistics, charts, ontology diagram, directory browser, pinned/recent sections, or CQ template list appear here.
2. **SPARQL hero (`#/console`)** — a single accessible Search ↔ SPARQL toggle swaps the hero in place and mirrors `#/` ↔ `#/console`; neither toggle nor choosing a saved query runs anything. The Console is a prefix-preset `textarea`, a saved-query picker that loads a query's raw `sparql` template into the editor, Run, and a results table or Turtle block with verbatim store errors and HTTP status, history, and shareable `#/console?q=…` / `#/console?cq=<name>` deep links. `Ctrl+Enter` runs. Search text/results and Console text/results persist across toggles and entity visits for the session.
3. **Entity (`#/entity?iri=…`)** — label and type heading, Wikidata link when `wikidataId` is set, attributes (`belongsTo`), career timeline with Career Span Gantt, skill chips, reporting section (direct manager, direct reports, reporting chain), projects with lead marker, neighbourhood graph, facet coverage links, contextual CQ2/CQ4/CQ5 panels, and copy-IRI. Employee reporting exposes **Open org chart** (`#/org?iri=<employee-iri>`); all profiles expose **Compare**. Empty sections state what is missing. Career and Skills start expanded; Projects, Organization, Neighbourhood, and CQ insights start collapsed. Back returns to the previous canvas state (Search restores query/results).
4. **Compare (`#/compare?a=…&b=…`)** — summary metrics and topic-grouped shared/unique skills, projects, and employers, Position Skill-Gap, CQ3 reporting path, and CQ4 employment overlap. Pairs are chosen with search-based pickers and swapped with Swap A/B; saved/recent chips are retired. Returns to the previous canvas state (Entity when opened from Entity).
5. **Org Chart (`#/org?iri=…`)** — collapsible `hr:reportsTo` hierarchy explorer with metric summary, expand/collapse controls, and live filter. When `iri` names an employee, the ancestor path and that employee are expanded, the branch is highlighted, and it is scrolled/focused; direct `#/org` or an unknown/non-employee `iri` shows the full hierarchy without error.
6. **Quality (`#/quality`)** — SHACL conformance summary/gauge, KPI strip, filterable results table, collapsed-by-default shape breakdown chart, and demo-violations toggle. Reached from the plain **Data quality** link or direct hash; it is not fetched or preloaded until opened.

Unknown or legacy hashes, including `#/directory` and `#/overview`, normalize to `#/`. All states render at 320 CSS px and 200% zoom without page-level horizontal scrolling; inputs have labels, focus is visible, and tables use `<th scope="col">` inside overflow-contained wrappers.

## Code Style

English identifiers, type hints on every Python function, no `Any` in the TypeScript API layer. Keep route handlers thin: request parsing and validation in `app.py`, SPARQL in `entity.py`, HTTP in `graph.py`.

```python
# webapp/entity.py
def entity_detail(client, iri: str) -> dict:
    """Return everything the entity page renders for ``iri``."""
    subject = validate_iri(iri).n3()
    node_rows = client.select(_NODE.substitute(iri=subject))["rows"]
    if not node_rows:
        raise EntityNotFound(iri)
    ...
```

```tsx
// frontend/src/components/Timeline.tsx
export function Timeline({ employments }: { employments: Employment[] }) {
  if (employments.length === 0) return <p className="empty">No employment recorded.</p>;
  return <ol className="timeline">{/* one <li> per employment, newest first */}</ol>;
}
```

## Testing Strategy

`pytest` and `httpx2`'s `TestClient`, entirely offline. `tests/webapp/conftest.py` defines a `FakeStore` that answers the backend's SPARQL with rdflib over `tests/webapp/fixtures/graph.ttl`, and the app's client dependency is overridden to return it. No Docker, no Oxigraph, no network.

The fixture is fictional and uses only ontology terms: one employee with two employments at different companies (one ongoing), a skill, a project they lead, a manager two levels up, and a second employee with no manager, skills, or projects. Employee and company IRIs are QID-shaped so the Wikidata badge is exercised; one node without a QID proves the `null` case. One skill carries an `owl:sameAs` to a Wikidata item and another carries none, so the skill badge and its `null` case are exercised.

Coverage required:

- **Search:** substring match anywhere in the label, case-insensitive, grouped by type, `limit` respected, empty `q` returns an empty list, no match returns an empty list. A prefix match ranks above a containing match: for `q=li`, "Liam" precedes "Aaliyah", and equal ranks fall back to alphabetical label.
- **Entity:** the full response shape for the unknown-IRI 404 and the bad-IRI 400; a node with no manager and no skills yields `null` / `[]`; `wikidataId` present for Employee and Company, present for a Skill with a Wikidata `owl:sameAs`, `null` for a Skill without one or with only a non-Wikidata `owl:sameAs`, and the lowest QID when a Skill has two; employments ordered newest first; `isLead` true for the led project.
- **Neighbourhood:** one-hop nodes and edges in both directions (incoming `reportsTo` appears as an edge to the manager), `truncated` flag when the node cap is exceeded; a skill's Wikidata `owl:sameAs` target is not a node and has no edge.
- **Console:** `/api/queries` lists exactly the six `.rq` files and no others; `test_catalogue.py` asserts the catalogue and `queries/*.rq` agree on names and parameter names, so the two cannot drift; a bound CQ with an IRI parameter reaches the client as a `URIRef`; unknown query or parameter is 400; the query proxy returns bindings, boolean, and graph responses; the client's request URL always ends in `/query`, never `/update`.
- **Quality:** the report passes through unchanged; `demo=true` adds the demo results; an unreachable store is 503 with the documented message; a second request within the 60 s TTL is served from cache per `demo` key without another fetch, a request after expiry re-fetches, and errors are not cached.
- **Live (optional):** with `HR_OXIGRAPH_ENDPOINT` set, the same endpoints answer against the real store; skipped otherwise, exactly like `tests/queries/test_oxigraph_smoke.py`.

The frontend has no test runner in V1. Verification is `pnpm typecheck`, `pnpm build`, and the manual checklist in the Success Criteria. Adding Vitest is deferred (see Boundaries).

## Boundaries

- **Always:**
  - Validate every IRI against the namespace pattern before it reaches SPARQL.
  - Bind the server to `127.0.0.1`; never expose it on a LAN interface.
  - Keep `pytest tests/webapp -v` offline and Oxigraph-free.
  - Return `null`/`[]` for missing data and say so in the UI; never render a blank region.
  - Update this spec when an API response shape changes — it is the frontend contract.
- **Ask first:**
  - Any dependency beyond the pinned list (this includes Cytoscape.js, YASGUI, a router, and Vitest).
  - Raising the neighbourhood depth above 1 or the result caps.
  - Adding authentication, or serving real HR data.
- **Never:**
  - Call Oxigraph's `/update` endpoint or expose a write path.
  - Commit `webapp/static/`, `node_modules/`, the generated graph, or real HR data.
  - Put the pipeline graph or the demo violations into a test fixture.

## Success Criteria

Implementation evidence (2026-12-09, against `data/generated/hr.ttl` in the local store, 19,167 triples):

1. `pytest tests/webapp -v` passes with no Docker, Oxigraph, or network access. **Met (2026-12-15):** 138 passed, 8 skipped offline, and the suite passes with `HR_OXIGRAPH_ENDPOINT` pointed at an unreachable port (the suite grew with `test_catalogue.py`, `test_console.py`, and `test_quality.py`).
2. With the graph loaded in Oxigraph, `python -m webapp` serves the built UI on `127.0.0.1:8000`; search for a name from the snapshot, open the entity page, and see attributes, employments, skills, reporting, projects, and the Wikidata link. **Met:** `ana` returned 13 Employees, 3 Companies, 2 Positions, and 2 Skills; the entity page for Anake Goodall rendered all six sections and the Wikidata badge with no browser errors.
3. The console lists all six saved queries, runs CQ1 with a manager IRI from the snapshot, and returns the same rows the `queries` tests assert on their fixture. **Met:** all six queries returned rows from the browser; CQ1 with the catalogue's manager IRI returned Charles E Mordaunt (indirect) and Keisuke Ikehata (direct).
4. An ad-hoc `SELECT * WHERE { ?s ?p ?o } LIMIT 10` returns ten rows; an UPDATE sent to `/api/query` is rejected with 400 and leaves the store unchanged. **Met:** ten rows returned; `INSERT DATA` rendered `HTTP 400: this console is read-only; …`, and the triple count was unchanged.
5. The quality page shows the report for the loaded graph, and the demo toggle adds each shape's demo violation. **Met:** the clean graph printed "No data-quality problems found."; with the toggle, 9 violations and 1 warning, matching `python -m validation --demo`.
6. Every page renders a deliberate empty state when its data is missing: no manager, no skills, no projects, no search results, no reporting chain. **Met:** the entity page's "No project collaboration recorded." and the search "No matches for …" states were exercised; reporting-poor employees show the empty states.
7. `pnpm typecheck` and `pnpm build` succeed, and the build lands in `webapp/static` so one origin serves both. **Met:** the build wrote `webapp/static/index.html` and assets; `/` and every `#/` route are served from `127.0.0.1:8000`, and an unknown `/api/*` path is a JSON 404.
8. With Oxigraph stopped, every page shows the documented 503 message instead of a blank screen or a stack trace. **Met:** after `docker compose stop oxigraph`, search, entity, console, and quality each rendered `Oxigraph is not reachable at … Start it with 'docker compose up -d'.` with no uncaught errors.
9. `GET /api/quality` caches successful reports for 60 s per `demo` value, re-fetches after expiry, and never caches store or validation errors. **Met (2026-12-15):** `tests/webapp/test_quality.py` covers the TTL window, expiry, independent `demo` keys, and errors not being cached; `/api/quality` tests pass in `tests/webapp`.

## Out of Scope (Deferred)

| Item | Why deferred |
|---|---|
| Authentication and authorisation | The store holds public Wikidata data and synthetic enrichment; there is nothing to protect yet. Trigger: real HR data, per the capability map. |
| Running enrichment from the web app | The web app only reads what is loaded in the store; `python -m enrichment.enrich` stays a separate offline step. |
| Neighbourhood depth > 1 | One hop is what the entity page asks for; deeper traversal needs layout and performance work. Trigger: a user asks for a path between two people. |
| Cytoscape.js force layout | Deterministic SVG covers the small neighbourhoods the current data produces. Trigger: neighbourhoods regularly exceed ~50 nodes. |
| YASGUI | A CDN dependency for a textarea. Trigger: users need syntax highlighting and autocomplete, and the app may load from a CDN. |
| Saved-query editing and personal bookmarks | No storage layer; the six CQs are the only saved queries. Trigger: users need to keep their own queries. |
| CQ1-CQ5 dashboard panels | The console loads the saved CQ templates for editing; a dashboard would duplicate the formats of five different result sets. Trigger: a manager needs one page of answers without typing. |
| Mobile-native layout and i18n | Responsive down to 320 px only. |
| Deployment (reverse proxy, TLS, container) | A local course demo. Trigger: the app must be reachable by the team. |

## Delta 2026-12-19: skill Wikidata badge

Status: **Draft — pending team review.** Backlog item T3 in [`docs/backlog.md`](../docs/backlog.md).

**Why:** the enrichment module links skills to Wikidata, but the entity page showed a Wikidata link only for employees and companies, because `wikidataId` was derived from the IRI and skill IRIs carry no QID.

**What changes:**

1. `webapp/entity.py` reads `owl:sameAs` for Skill nodes and returns its Wikidata QID as `wikidataId` (rule in the [API contract](#api-contract)). The response shape does not change, so the frontend needs no change: `Entity.tsx` already shows the link whenever `wikidataId` is set.
2. `/api/neighbourhood` drops non-HR IRIs. Without this, loading the enriched graph would draw the Wikidata item as an unlabelled node whose link the backend rejects with `400`.
3. The store loads the enriched graph when it is available. This is specified in the [pnpm workspace spec](SPEC-pnpm-workspace.md#delta-2026-12-19-load-the-enriched-graph); without it, `owl:sameAs` never reaches the store and the badge never appears.

**Unchanged:** the ontology (no new `hr:` term), the enrichment module, the queries, the SHACL shapes, and the frontend.

**Verification:** the new entity and neighbourhood tests listed in the [testing strategy](#testing-strategy); `pnpm typecheck` and `pnpm build` stay clean; manually, with the enriched graph loaded, the entity page for `Python` shows `Wikidata Q28865`.

**Evidence (2026-12-19, Windows 11, Python 3.14):** `pytest tests/webapp -q` → 159 passed, 8 skipped; full suite → 431 passed, 20 skipped; `pnpm typecheck` and `pnpm build` clean with no frontend change. Live check against Oxigraph 0.5.13, with the graph built from the committed fictional fixture and enriched: `python -m webapp.dev_store --replace` (the command behind `pnpm store:load`) loaded `hr-enriched.ttl`; `/api/entity` returned `wikidataId` `Q28865` for `Python`, `Q1988917` for `Data Analysis`, and `Q179012` for `Project Management`, and `null` for projects; `/api/neighbourhood` for `Python` returned only HR nodes. After touching `hr.ttl`, the same command warned and loaded `hr.ttl` (`wikidataId` `null`); re-enriching and reloading restored `Q28865`. Without `--replace`, a populated store skipped the load.

## Delta 2026-12-20: frontend portal redesign and explorer views

Status: **Draft — pending team review; portal chrome superseded 2026-12-23** by the [single-canvas frontend delta](SPEC-single-canvas-frontend.md), which retired the top navigation, context strip, Quick-Jump, demo walkthrough, shortcuts modal, and pinned/recent utilities. Implemented on `feat/frontend` with **zero new dependencies** and **no backend or API contract changes**.

**Why:** the V1 frontend was functionally complete but visually sparse, especially on the empty Search page, and several backend capabilities (`GET /api/cq/{name}` for CQ2–CQ5, `GET /api/health`, and `GET /api/search` for IRI lookup) were underused outside the SPARQL console.

**What changes:**

1. **Cardless editorial design system (`styles.css`, `App.tsx`, `storage.ts`):** theme-adaptive Light/Dark/Auto tokens, hairline grid layout, print stylesheet, global `Ctrl+K` quick-jump, `?` keyboard shortcuts (`g+s/o/c/q`, `t`, `/`), demo walkthrough modal, live clickable Oxigraph health check, toast notifications, structured `ErrorState` + `ErrorBoundary`, and event-driven micro-animations respecting `prefers-reduced-motion`.
2. **Portal home (`Search.tsx`, `OntologyDiagram.tsx`, `api.ts`):** adds live graph statistics, an interactive HR ontology schema SVG, graph composition bar, Top Skills and Top Employers charts, browsable category directory, and pinned/recent entities using read-only `POST /api/query`.
3. **New explorer views (`OrgChart.tsx`, `Compare.tsx`):** adds `#/org` (collapsible `hr:reportsTo` hierarchy explorer) and `#/compare?a=…&b=…` (side-by-side comparison, Position Skill-Gap via `hr:requiresSkill`, CQ3 reporting path, and CQ4 overlapping employment).
4. **Upgraded Entity, Console, and Quality views (`Entity.tsx`, `Timeline.tsx`, `Neighbourhood.tsx`, `Console.tsx`, `Quality.tsx`):** adds Career Span Gantt chart, contextual CQ2/CQ4/CQ5 panels on Entity, zoom/filter/animation and `.svg` export on Neighbourhood, IRI search autocomplete + line-numbered SPARQL editor + shareable `#/console?q=…` URLs + CSV/JSON/TSV/Turtle export on Console, and SHACL conformance gauge + clickable shape breakdown chart on Quality.

**Unchanged:** all backend routes and response schemas in `webapp/`, all Python/Node dependency pins, the ontology, pipeline, enrichment, queries, and SHACL shapes.

**Verification (2026-12-20, Windows 11):** `pnpm typecheck` clean; `pnpm build` clean (`34 modules transformed` into `webapp/static/`); `uv run pytest tests/webapp -q` → 159 passed, 8 skipped.

## Delta 2026-12-22: saved query seeds the free-form SPARQL editor

Status: **Implemented** on `feat/cq-dashboard`; merged in PR #22.

**Why:** the Console's Saved queries tab ran queries bound by the backend and kept the CQ SPARQL out of the editor. The Console becomes one free-form view whose picker loads a CQ's raw template.

**What changes:**

1. `/api/queries` gains a `sparql` field per query holding the raw `queries/<name>.rq` template text (unbound; its example `VALUES` line runs as-is). `webapp/models.py` gains the field in `QueryInfo`; `webapp/catalogue.py` reads it with `queries.load_query`.
2. `frontend/src/api.ts` types `QueryInfo.sparql`. `pages/Console.tsx` drops the Saved queries tab, the typed parameter form, and the server-bound `Run saved query` action. The single view has a saved-query picker that loads the chosen query's raw template into the editor; `#/console?cq=<name>` loads that template on arrival and `#/console?q=<sparql>` still seeds the editor directly.
3. `styles.css` drops the unused tab styles.
4. The separately drafted CQ Dashboard (`#/dashboard`) was scrapped on 2026-12-22; its page, route, navigation entry, shared components, spec, and plan were removed.

**Unchanged:** the CQ1–CQ5 `.rq` definitions, catalogue parameters, `/api/cq/{name}` and its Entity/Compare callers, all other endpoints, the dependency pins, and the ontology.

**Verification (2026-12-22):** `python -m pytest tests -q` → 440 passed, 20 skipped; `pnpm typecheck` and `pnpm build` pass. `tests/webapp/test_console.py` asserts each `/api/queries` entry carries the matching `.rq` text. Re-verified 2026-12-23: 441 passed, 20 skipped; `pnpm typecheck` and `pnpm build` clean (31 modules).

## Delta 2026-12-23: single-canvas frontend

Status: **Implemented — verified 2026-12-23.** Authoritative detail: [Single-canvas frontend spec](SPEC-single-canvas-frontend.md). Supersedes the [focused search home spec](SPEC-search-home-focus.md) and the [non-landing UI hierarchy spec](SPEC-non-landing-ui-hierarchy.md).

**Why:** the eight-destination portal, top navigation, context strip, Quick-Jump palette, shortcuts modal, demo walkthrough, and pinned/recent/saved utilities added chrome that competed with the two primary tasks: searching the graph and running SPARQL. One calm canvas keeps the Search hero and Console as the entry point and opens contextual destinations in the same surface.

**What changes:**

1. **One canvas and minimal utilities row (`App.tsx`, `styles.css`):** no persistent destination nav, breadcrumb/context strip, route/scroll progress, back-to-top, or multi-tab chrome. Utilities are the wordmark (`#/`), theme control (`t`), store status (click to re-check), and plain **Data quality** link. Hash routes are `#/`, `#/console` (`?q=`, `?cq=`), `#/entity?iri=`, `#/compare?a=&b=`, `#/org?iri=`, and `#/quality`; unknown/legacy hashes including `#/directory` and `#/overview` normalize to `#/`.
2. **Search ↔ SPARQL hero (`Search.tsx`, `Console.tsx`):** an accessible toggle swaps the centered search hero and console in place, mirrors `#/` ↔ `#/console`, moves focus to the active input, and preserves unsubmitted text/results across toggles and entity visits. Console lazy-mounts and fetches `/api/queries` only on first activation (or direct `#/console`); selecting a saved query loads its raw template without executing it. `#/console?q=…` seeds the editor; `#/console?cq=<name>` loads that template.
3. **Contextual destination actions (`Entity.tsx`, `OrgChart.tsx`, `Compare.tsx`):** Employee reporting exposes **Open org chart** (`#/org?iri=<employee-iri>`); Org Chart expands/highlights/scrolls/focuses that branch while keeping the full hierarchy and invalid/non-employee `iri` fallback; Compare pickers retain search autocomplete and swap. One-step back returns to the previous canvas state; direct deep links fall back to `#/`.
4. **Retirements (`frontend/src`):** Directory, Overview, OntologyDiagram, CommandPalette (`Ctrl+K`), DemoWalkthrough/Help, ShortcutsModal (`?`), `g` chord shortcuts, Pin/recent, pinned/recent/saved storage, saved/recent Compare chips, and dead overview API helpers/icons are removed. Theme persistence and Console query history remain in `storage.ts`. `/`, `t`, `Ctrl+Enter`, `Escape`, toasts, copy-IRI, store status, and structured error/retry states remain.

**Unchanged:** every backend route and response schema in `webapp/`, the API contract, read-only `/api/query` path, 60 s quality cache, CQ1–CQ5 definitions, ontology, pipeline, enrichment, SHACL shapes, and all dependency pins.

**Verification:** see the [Verification Record](SPEC-single-canvas-frontend.md#verification-record-2026-12-23) in the single-canvas delta; `tests/webapp` is unchanged and green.

## Open Questions

None. The last one — search ordering — was decided on 2026-12-09: prefix matches rank first, then alphabetical label (Option B).

## AI Usage

Generative AI (Claude) drafted this specification from the capability map, the queries and SHACL validation specs, and the implemented pipeline code; Command Code recorded the 2026-12-15 review resolutions. Claude drafted the 2026-12-19 skill-badge delta; Gemini (Antigravity) assisted with the 2026-12-20 frontend redesign and explorer views delta. Command Code drafted and implemented the 2026-12-22 Console template-picker delta and recorded its validation. OpenCode assistant drafted and implemented the 2026-12-23 single-canvas frontend delta and refreshed this spec's pages and links. The team approves the scope, the dependency pins, and the API contract.
