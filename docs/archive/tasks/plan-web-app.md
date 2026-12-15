# Web-App Implementation Plan

> **Status: Completed — merged in PR #6 (2026-12-10). Archived 2026-12-15.**

> **For agentic workers:** implement this plan slice by slice with `incremental-implementation` and `test-driven-development`, as required by [`AGENTS.md`](../../../AGENTS.md).

**Goal:** Put a browser application on the HR graph: a FastAPI backend that speaks SPARQL to the local Oxigraph store, and a React application with search, entity view, a read-only SPARQL console with the six saved queries, and the SHACL data-quality page.

**Architecture:** The backend is the only component that talks to Oxigraph (SPARQL HTTP on `/query`, Graph Store Protocol on `/store?default` for the quality page). It reuses `queries.bind_query` and `validation.validate_graph` unchanged. The frontend is a Vite-built React SPA whose four pages call the backend's eight endpoints; the built assets are served by the same FastAPI process. Tests replace the store client with a fake backed by rdflib.

**Tech Stack:** Python 3.11+, `fastapi==0.166.0`, `uvicorn==0.56.0`, `httpx2==2.18.1` (test-only), existing `rdflib==7.6.0`, `pyshacl==0.40.2`, `pytest==9.2.0`; Node 24, `react@19.3.1`, `vite@8.4.2`, `typescript@7.0.2`.

**Spec:** [`SPEC-web-app.md`](../../../specs/SPEC-web-app.md); implemented, with the spec still marked draft pending team review.

**Navigation:** [README](../../../README.md) · [Capability map](../../../specs/CAPABILITY-MAP.md) · [Validation guide](../../../docs/validation.md) · [Query guide](../../../docs/queries.md)

## Global Constraints

- All dependencies in this plan are already pinned and approved. Nothing else is added: no router, no Cytoscape.js, no YASGUI, no test framework for the frontend.
- Backend tests run offline. No Docker, Oxigraph, or network. Store responses come from a fake client over an rdflib fixture.
- Every IRI that enters a SPARQL query is validated against `^https://example\.org/hr#[A-Za-z0-9_.-]+$` and serialised as a `URIRef`; no raw string interpolation.
- The backend binds to `127.0.0.1` only and never calls `/update`.
- `ontology/examples/sample.ttl`, `tests/queries/`, `queries/*.rq`, and `validation/` are read-only in this module.
- `webapp/static/` and `frontend/node_modules/` are build output and stay git-ignored.
- The test fixture is fictional. Never copy `data/generated/hr.ttl`, `data/raw/`, or `shapes/demo-violations.ttl` into it.

## Review Focus

- The response shapes in the spec are the frontend contract. A changed field name means the spec changes first.
- Oxigraph's response `Content-Type` values decide how `/api/query` classifies a result. Confirm them against the running container before trusting the proxy (Slice 1).
- Missing relations are normal here: 12 `hr:reportsTo` triples in the whole snapshot. Every page needs an explicit empty state.
- The Vite dev server proxies `/api`, so no CORS configuration is needed. Do not add one.

---

## Slice List

### Slice 1: Store client

**Description:** The single HTTP boundary to Oxigraph: form-encoded SPARQL POSTs, a Graph Store fetch, timeouts, and error mapping. Everything else in the backend sits on top of it.

**Files:**
- Create: `webapp/__init__.py`
- Create: `webapp/graph.py`
- Create: `tests/webapp/conftest.py`
- Create: `tests/webapp/test_graph.py`
- Modify: `requirements.txt`

**Interfaces:**
- `StoreClient(endpoint: str | None = None)` reads `HR_OXIGRAPH_ENDPOINT`, default `http://127.0.0.1:7878/query`.
- `client.select(query: str) -> dict` returns `{"columns": [...], "rows": [[...]]}`, values as `str | None`.
- `client.raw(query: str, accept: str) -> tuple[str, bytes]` returns the response `Content-Type` and body.
- `client.fetch_graph() -> rdflib.Graph` performs the Graph Store `GET /store?default`.
- `StoreUnreachable`, `StoreTimeout` exceptions, mapped to 503 and 504 by the routes.
- `store_url(endpoint)` derives `{scheme}://{netloc}/store?default`.

**Acceptance criteria:**
- [x] A POST to `/query` carries `query=` form-encoded and `Accept: application/sparql-results+json`; the recorded request URL in the test stub ends in `/query`, never `/update`.
- [x] SPARQL JSON bindings become positional rows in `head.vars` order; an `ASK` response becomes `{"columns": [], "rows": [], "boolean": true}`.
- [x] A connection refusal raises `StoreUnreachable`; a read that exceeds 30 s raises `StoreTimeout`.
- [x] `store_url("http://127.0.0.1:7878/query") == "http://127.0.0.1:7878/store?default"`.
- [x] `requirements.txt` gains exactly `fastapi==0.166.0`, `uvicorn==0.56.0`, `httpx2==2.18.1` (marked test-only in a comment).
- [x] A non-2xx store response keeps its status and body in `StoreHTTPError`; a non-Turtle body raises `StoreResponseError`.

**Verification:** `pytest tests/webapp/test_graph.py -v` — 10 passed. Manual gate against the running container (2026-12-09): a bindings query and `ASK` both return `content-type: application/sparql-results+json`; `CONSTRUCT` and `GET /store?default` both return `content-type: text/turtle`. The proxy's `Content-Type` classification is therefore sound as specified.

**Dependencies:** None.

**Estimated scope:** Medium.

---

### Slice 2: App skeleton, health, static serving

**Description:** Wire the FastAPI application, dependency injection for the store client, the health endpoint, the static mount, and the `python -m webapp` entrypoint.

**Files:**
- Create: `webapp/app.py`
- Create: `webapp/__main__.py`
- Create: `tests/webapp/test_health.py`

**Interfaces:**
- `create_app(client: StoreClient | None = None) -> FastAPI`, so tests inject the fake without an override mechanism.
- `GET /api/health` → `{"status": "ok", "store": "ok" | "unreachable"}`.
- `python -m webapp` runs uvicorn on `127.0.0.1:8000`.
- The static mount is registered after every `/api` route and only when `webapp/static/index.html` exists.

**Acceptance criteria:**
- [x] Health reports `store: "ok"` with the fake and `store: "unreachable"` when the fake raises, both with HTTP 200.
- [x] The app starts with no `webapp/static/` directory present (build is not a prerequisite for the API).
- [x] `/api/health` is reachable when a static mount exists (crafted-order regression test).
- [x] `python -m webapp` binds `127.0.0.1`, never `0.0.0.0`.

**Verification:** `pytest tests/webapp -v` — 16 passed; `python -m webapp` then `curl -s 127.0.0.1:8000/api/health`.

**Dependencies:** Slice 1.

**Estimated scope:** Small.

---

### Checkpoint A: Backend boots

- [x] `pytest tests/webapp -v` passes with no Docker and no network.
- [x] With Oxigraph stopped, `/api/health` answers `unreachable` and does not raise.
- [x] Review with human before the first feature endpoint.

---

### Slice 3: Search

**Description:** The first vertical read path: label search with prefix-first ranking, over the six labelled node types.

**Files:**
- Create: `webapp/entity.py`
- Create: `tests/webapp/fixtures/graph.ttl`
- Create: `tests/webapp/test_search.py`

**Interfaces:**
- `async def search(client, q: str, limit: int = 20) -> dict` → `{"results": [...], "truncated": bool}`.
- `IRI_PATTERN` and `validate_iri(iri: str) -> URIRef` live here and are reused by every later slice.

**Acceptance criteria:**
- [x] Case-insensitive substring match on `rdfs:label`, restricted to `Employee`, `Company`, `Project`, `Skill`, `Position`, `OrgUnit`.
- [x] `q=li` returns "Liam" before "Aaliyah"; equal ranks fall back to alphabetical label.
- [x] Empty or whitespace `q` returns `[]`; no match returns `[]`; `limit` clamps to 1–100.
- [x] The fixture is fictional, uses only ontology terms, and includes one node without a QID.

**Verification:** `pytest tests/webapp/test_search.py -v` — 12 passed. Live check against the loaded store: `q=ana` returns five rows across Employee, Company, and Position.

**Dependencies:** Slices 1–2.

**Estimated scope:** Medium.

---

### Slice 4: Entity view

**Description:** One composite query set returning everything the entity page renders, per the spec's response shape.

**Files:**
- Modify: `webapp/entity.py`
- Create: `tests/webapp/test_entity.py`

**Interfaces:**
- `def entity_detail(client, iri: str) -> dict` → the documented shape; raises `EntityNotFound` for a missing node.
- `wikidata_id(iri: str) -> str | None` extracts a trailing `Q\d+` for Employee and Company only.

**Acceptance criteria:**
- [x] Attributes, employments (newest first, ongoing first), skills, projects with `isLead`, `manager`, `reports`, and `reportingChain` follow the spec exactly.
- [x] Missing manager, skills, or projects are `null` / `[]`, never absent keys.
- [x] Unknown IRI → 404; IRI outside the namespace → 400; a crafted IRI containing `}` or `#` does not alter the query (assert the serialised query text).
- [x] `wikidataId` is set for `…employee-Q100395042` and `…company-Q10001`, and `null` otherwise.

**Verification:** `pytest tests/webapp/test_entity.py -v` — 12 passed. Live check against the loaded store returned a full entity with two employments and two skills.

**Dependencies:** Slice 3 (shares `validate_iri` and the fixture).

**Estimated scope:** Medium.

---

### Slice 5: Neighbourhood

**Description:** Depth-1 nodes and edges around one entity for the graph component.

**Files:**
- Modify: `webapp/entity.py`
- Create: `tests/webapp/test_neighbourhood.py`

**Interfaces:**
- `async def neighbourhood(client, iri: str, max_nodes: int = 100) -> dict` → `{"nodes", "edges", "truncated"}`.

**Acceptance criteria:**
- [x] Both directions are included: an employee's manager appears with a `reportsTo` edge whose `source` is the employee.
- [x] Edges carry the predicate as a full IRI; node ids are the entity IRIs.
- [x] Exceeding `max_nodes` sets `truncated: true` and drops edges that reference a dropped node.
- [x] Unknown IRI → 404.
- [x] Literal neighbours and `rdf:type` edges are excluded, so a class or a date never becomes a node.

**Verification:** `pytest tests/webapp/test_neighbourhood.py -v` — 8 passed. Live check: an employee with a manager returned 7 nodes and 6 edges.

**Dependencies:** Slice 4.

**Estimated scope:** Small.

---

### Checkpoint B: Read API complete, offline

- [x] `pytest tests/webapp -v` covers search, entity, and neighbourhood with no network.
- [x] Every response matches the spec's JSON shapes field for field.
- [x] Review with human before starting the frontend.

---

### Slice 6: Frontend scaffold and API client

**Description:** Vite + React + TypeScript project, hash routing, layout, and the typed fetch layer that mirrors the spec's response shapes.

**Files:**
- Create: `frontend/package.json`, `frontend/vite.config.ts`, `frontend/tsconfig.json`, `frontend/index.html`
- Create: `frontend/src/main.tsx`, `frontend/src/App.tsx`, `frontend/src/api.ts`

**Interfaces:**
- `vite.config.ts` sets `build.outDir = "../webapp/static"`, `emptyOutDir`, and a dev proxy from `/api` to `http://127.0.0.1:8000`.
- `api.ts` exports one typed function per endpoint and a shared `ApiError` carrying `status` and `detail`.

**Acceptance criteria:**
- [x] `npm install && npm run typecheck && npm run build` succeeds; the build lands in `webapp/static`.
- [x] `App.tsx` routes `#/` and `#/entity` without a router dependency; `#/console` and `#/quality` join in S10 and S13.
- [x] `api.ts` types mirror the spec: `SearchResponse`, `EntityResponse`, `NeighbourhoodResponse`; `QueryResult` and `QualityReport` join in S10 and S12.
- [x] `npx tsc` resolves to a global 5.9.2, so the scripts use the local 7.0.2 via `npm run typecheck`.

**Verification:** `npm run typecheck` clean; `npm run build` wrote `index.html`, a CSS file, and a 221 kB JS bundle (69 kB gzip) into `webapp/static`. The dev server proxies `/api` to the backend (checked with `curl localhost:5173/api/search`).

**Dependencies:** Checkpoint B.

**Estimated scope:** Medium.

---

### Slice 7: Search page

**Description:** The first end-to-end path: type a name, see ranked results, click through.

**Files:**
- Create: `frontend/src/pages/Search.tsx`
- Modify: `frontend/src/App.tsx`

**Interfaces:** consumes `search()` from `api.ts`.

**Acceptance criteria:**
- [x] Results are grouped by type with per-group counts, sorted prefix matches first as returned by the API.
- [x] Empty query, loading, no results, and API error each render a distinct state.
- [x] A result links to `#/entity?iri=<encoded>`; the entity page is still a stub at this point.
- [x] Usable at 320 px width; the input has a label.

**Verification:** `npm run typecheck` clean, build clean, and the API answers through the dev proxy and through the built app on one origin. Verified in Chrome via Browser MCP on 2026-12-09: `ana` rendered 13 Employees, 3 Companies, 2 Positions, and 2 Skills, grouped and ranked; `zzzz` rendered "No matches for “zzzz”."; the browser console had no messages.

**Dependencies:** Slices 3, 6.

**Estimated scope:** Small.

---

### Checkpoint C: Search works end to end

- [x] With the pipeline graph loaded, a real name from the snapshot is found and links through.
- [x] Clicking a result moves to `#/entity?iri=…` with the IRI correctly encoded in the hash.
- [x] Review with human before the entity page.

---

### Slice 8: Entity page

**Description:** The entity view: heading, Wikidata link, attributes, career timeline, skills, reporting, projects.

**Files:**
- Create: `frontend/src/pages/Entity.tsx`
- Create: `frontend/src/components/Timeline.tsx`
- Modify: `frontend/src/App.tsx`

**Acceptance criteria:**
- [x] Every section renders from the spec's fields; a missing section prints one sentence saying what is missing.
- [x] The timeline shows company, job title (or an explicit "no title recorded"), dates, and the managerial flag, newest first.
- [x] The Wikidata link appears only when `wikidataId` is set and opens `https://www.wikidata.org/wiki/<id>`.
- [x] 404 and 400 from the API render distinct messages, not a blank page.
- [x] Unlabelled references fall back to the IRI's local name, not the whole IRI.

**Verification:** manual on an employee with two employments and on one with no manager or skills; `tsc --noEmit`. In Chrome: Robert Tomaszewski (manager, chain of ten, one report) and Vinh N Lu (eight employments, no manager, no reports) both render every section; `#/entity?iri=…employee-Q000000000` prints "Entity not found"; an IRI outside the namespace prints "Invalid entity address".

**Dependencies:** Slices 4, 7.

**Estimated scope:** Medium.

---

### Slice 9: Neighbourhood graph

**Description:** The deterministic SVG graph, placed on the entity page.

**Files:**
- Create: `frontend/src/components/Neighbourhood.tsx`
- Modify: `frontend/src/pages/Entity.tsx`

**Interfaces:** pure function `layout(nodes, edges) -> {positions, paths}` so the geometry is testable by inspection and deterministic.

**Acceptance criteria:**
- [x] The focused node sits at the centre; other nodes are placed on one ring in the API's order, so the same data always renders the same picture.
- [x] Edges are drawn under nodes; a self-loop does not appear (a node's own triple is excluded).
- [x] Nodes are keyboard-reachable links to `#/entity?iri=…`; each has an accessible name.
- [x] `truncated: true` prints "showing the first 100 neighbours".
- [x] Node labels keep their tail when truncated, so unlabelled employment IRIs stay distinguishable.

**Verification:** manual on an employee with a manager and on one with none; `tsc --noEmit`. In Chrome: the ring renders, edge arrows point source → target, focusing a node prints a black 3 px ring, clicking "William Toledo" in the graph navigates to his entity without a reload.

**Dependencies:** Slices 5, 8.

**Estimated scope:** Medium.

---

### Checkpoint D: Entity flow complete

- [x] Search → entity → graphed neighbour → another entity works without a reload.
- [x] Reporting-poor employees show the empty states, not empty boxes.
- [x] Review with human.

---

### Slice 10: Saved queries and the query proxy

**Description:** The read-only console backend: catalogue metadata for the six CQs, typed parameter binding, and free-form query passthrough.

**Files:**
- Create: `webapp/catalogue.py`
- Modify: `webapp/app.py`
- Create: `tests/webapp/test_catalogue.py`
- Create: `tests/webapp/test_console.py`

**Interfaces:**
- `CATALOGUE: dict[str, QueryInfo]` with `label` and ordered `params: list[ParamInfo(name, label, type, required, example)]`, `type` ∈ `iri | string | int | date`.
- `GET /api/queries` → `{"queries": [...]}`.
- `GET /api/cq/{name}?<params>` binds through `queries.bind_query` and returns a bindings result.
- `POST /api/query` body `{"query": "..."}` → `bindings | boolean | graph` per the spec.

**Acceptance criteria:**
- [x] `test_catalogue.py` asserts the catalogue names equal the six `.rq` files and the parameter names match each file's `# @params` line, so drift fails a test.
- [x] `iri` params reach `bind_query` as `URIRef`, `int` as `int`, `date`/`string` as `Literal`; a malformed date is 400.
- [x] Unknown query name or unknown parameter is 400; a missing required parameter is 400 with the name.
- [x] The proxy maps `application/sparql-results+json` to bindings or boolean, `text/turtle` to a graph, and anything else to 502.
- [x] No test or code path can reach `/update`.

**Verification:** `pytest tests/webapp/test_catalogue.py tests/webapp/test_console.py -v` — 43 passed offline. The fake store now answers ASK and CONSTRUCT through rdflib's result type instead of guessing from the return class.

**Dependencies:** Slices 1–5.

**Estimated scope:** Medium.

---

### Slice 11: Console page

**Description:** The browser console: prefix preset, saved-query picker, typed inputs, results table.

**Files:**
- Create: `frontend/src/pages/Console.tsx`
- Modify: `frontend/src/api.ts`

**Acceptance criteria:**
- [x] The picker lists the six queries and renders one labelled input per parameter, prefilled with the example value.
- [x] Running a query shows a table for bindings, a `<pre>` for Turtle, and a sentence for a boolean.
- [x] A store error shows the HTTP status and the store's message verbatim.
- [x] More than 500 rows prints the shown count and the withheld count; the rest is not rendered.

**Verification:** `npm run typecheck` and `npm run build` clean. Verified in headless Chrome against the loaded store: all six saved queries returned rows (CQ3 reporting path needed a pair inside the same tree — the catalogue example now uses Q84948572 with Q102398887, 14 rows); `SELECT ?s WHERE { ?s a <…Employee> } LIMIT 3` rendered a table, `ASK` rendered "The store answered true.", `CONSTRUCT` rendered Turtle; an `INSERT DATA` read "HTTP 400: this console is read-only; …"; a malformed query showed the store's `HTTP 502: error at 1:16: …` verbatim; `LIMIT 10000` printed "Showing 500 of 10000 rows; 9500 withheld."; at 320 px the table scrolls inside its wrapper while the page stays 320 px wide; zero browser errors.

**Dependencies:** Slices 10, 6.

**Estimated scope:** Medium.

---

### Checkpoint E: Console works

- [x] All six saved queries run from the browser without editing SPARQL.
- [x] An ad-hoc `SELECT * WHERE { ?s ?p ?o } LIMIT 10` returns ten rows.
- [x] Review with human.

---

### Slice 12: Quality endpoint

**Description:** The SHACL report for the live store, reused from `validation.validate_graph`.

**Files:**
- Modify: `webapp/app.py`
- Create: `tests/webapp/test_quality.py`

**Interfaces:**
- `GET /api/quality?demo=false` → the report exactly as `validation.validate_graph` returns it.

**Acceptance criteria:**
- [x] The report is passed through unchanged: `conforms`, `violationCount`, `warningCount`, `results` with all documented fields.
- [x] `demo=true` validates an in-memory copy with the demo violations and still never writes to the store.
- [x] An unreachable store is 503 with the documented message; a Graph Store body that is not Turtle is 502.
- [x] The route is documented as re-fetching per request, with caching named as a known improvement.

**Verification:** `pytest tests/webapp/test_quality.py -v` — 7 passed. Manual against the loaded graph: `GET /api/quality` returned `conforms: true`, 0 violations; `demo=true` returned 9 violations and 1 warning, matching `python -m validation data/generated/hr.ttl --demo` exactly. The live response takes ~12 s for 19,167 triples (SHACL validation of the whole graph), which is the cost the caching note refers to.

**Dependencies:** Slice 2.

**Estimated scope:** Small.

---

### Slice 13: Quality page

**Description:** The data-steward view of the report.

**Files:**
- Create: `frontend/src/pages/Quality.tsx`
- Modify: `frontend/src/App.tsx`, `frontend/src/api.ts`

**Acceptance criteria:**
- [x] The summary shows conformance, violations, and warnings; the table shows shape, severity, focus node, path, value, and message with `null` rendered as an em dash.
- [x] Violations sort above warnings, matching the report order.
- [x] The "Include demo violations" toggle re-requests with `demo=true` and the page recovers when it is switched off.
- [x] A clean graph prints "No data-quality problems found." rather than an empty table.

**Verification:** `npm run typecheck` and `npm run build` clean. In headless Chrome against the loaded store: clean graph printed "No data-quality problems found." with Conforms Yes / 0 / 0; the demo toggle re-requested and showed Conforms No, 9 violations, 1 warning, ten rows in report order (nine Violations then the Warning); switching it off restored the clean state; 320 px keeps the page 320 px wide with the table scrolling inside its wrapper; zero browser errors. Cross-checked field for field against `python -m validation data/generated/hr.ttl --demo` (9 violations, 1 warning).

**Dependencies:** Slices 12, 6.

**Estimated scope:** Small.

---

### Checkpoint F: All five surfaces complete

- [x] Search, entity, console, quality, and the neighbourhood graph all work against the loaded store.
- [x] `pytest tests/webapp -v` is green offline and `npm run build` is clean.
- [x] Review with human before documentation and the final build.

---

### Slice 14: Build wiring, documentation, and end-to-end check

**Description:** One origin serves API and UI, and the module gets its guide page.

**Files:**
- Modify: `webapp/app.py` (static fallback), `README.md`, `specs/CAPABILITY-MAP.md`, `.gitignore`
- Create: `docs/web-app.md`

**Acceptance criteria:**
- [x] `npm run build` then `python -m webapp` serves `/` and every `#/` route from `127.0.0.1:8000`.
- [x] An unknown `/api/*` path returns a JSON 404, not `index.html`.
- [x] `docs/web-app.md` covers prerequisites, both dev processes, the build-and-serve path, the endpoint table, and the 503/504 behaviour.
- [x] The capability map marks `web-app` with its spec link; README's handoff paragraph names it.
- [x] `git status` shows no `webapp/static/` or `node_modules/` additions.
- [x] The spec's eight success criteria are each checked off with evidence.

**Verification:** the spec's manual walk-through, in one run, with the store loaded and then stopped — `/` served `text/html` and `/api/health` `application/json` from `127.0.0.1:8000`; `/api/nope` answered `404` with a JSON body; `git check-ignore` confirms `webapp/static/` and `frontend/node_modules/` are ignored; the eight criteria carry their 2026-12-09 evidence in the spec.

**Dependencies:** Checkpoints A–F.

**Estimated scope:** Medium.

---

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| Oxigraph's `Content-Type` does not distinguish as assumed | Med | Slice 1 verifies both headers against the container before any route depends on them; adapt `raw()` and the spec together. |
| A static catch-all shadows `/api` routes | Med | Mount last, and keep the crafted-order test in Slice 2. |
| SPARQL injection through an IRI parameter | High | One `validate_iri` allowlist, `URIRef` serialisation, and an injection test in Slice 4. |
| The console is used to write or wipe the graph | High | Only `/query` is ever requested; no `/update` path exists. |
| pySHACL over the live graph is slow | Low | 30 s timeout, explicit error, and caching recorded as the known improvement. |
| Sparse `reportsTo` looks like a broken feature | Med | Empty states are part of the acceptance criteria in Slices 8 and 9. |
| `node_modules` or build output is committed | Low | Both git-ignored; Slice 14 checks `git status`. |
| Frontend has no automated tests | Med | `tsc --noEmit`, a deterministic layout function, and the Checkpoint C–F manual scripts are the guard; Vitest is deferred with its trigger. |

## Open Questions

None. The spec's last question (search ordering) was decided on 2026-12-09.

## AI Usage

Generative AI (Claude) wrote this plan from the approved web-app spec and the existing module specs. The project team reviews it before implementation starts.
