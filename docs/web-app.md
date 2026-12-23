# Web application

Project navigation: [README](../README.md) · [Agent instructions](../AGENTS.md) · [Capability map](../specs/CAPABILITY-MAP.md) · [Web-app spec](../specs/SPEC-web-app.md) · [Single-canvas frontend spec](../specs/SPEC-single-canvas-frontend.md) · [Query guide](queries.md) · [Validation guide](validation.md)

The web application makes the HR graph usable in a browser. A thin FastAPI backend owns every SPARQL and SHACL call; a React single-page application renders one calm single canvas over a cardless, theme-adaptive (Auto/Light/Dark) editorial layout. The saved-query catalogue answers the five competency questions (CQ1–CQ5). The [web-app spec](../specs/SPEC-web-app.md) is authoritative for the API contract; the [single-canvas frontend spec](../specs/SPEC-single-canvas-frontend.md) records the current information architecture. This page explains how to run and verify the app.

## Prerequisites

- Python 3.11+ and the project virtual environment (`uv sync`, see [packaging](packaging.md)).
- Node 22.12+ (verified with Node 24) and `pnpm` (10+), for the frontend workspace and dev orchestration. Vite 8 requires Node `^20.19 || >=22.12`, and `concurrently@10.1.0` raises the workspace floor to 22.12.
- A local Oxigraph store with the built graph loaded (`docker compose up -d`, then `pnpm store:load` or `python -m webapp.dev_store --replace`). The load prefers `data/generated/hr-enriched.ttl` when it is at least as new as `hr.ttl`, because only the enriched graph carries the skills' Wikidata links; see [loading the graph](enrichment.md#loading-into-the-store). The backend reads the store; it never writes to it.
- The store location comes from `HR_OXIGRAPH_ENDPOINT`, default `http://127.0.0.1:7878/query`.

## Pages

One calm canvas replaces the portal: persistent chrome is limited to a compact utilities row (wordmark → `#/`, theme control, clickable store status, and a plain **Data quality** link with no live badge or preload). There is no persistent destination navigation, breadcrumb/context strip, route/scroll progress, back-to-top control, or multi-tab chrome. The canvas shows one primary state at a time; unknown and legacy hashes (including `#/directory` and `#/overview`) normalize to `#/`.

| Route | State | Shows |
|---|---|---|
| `#/` | Search hero | Large centered entity-search field with grouped results, type-filter pills, keyboard navigation (`↑`/`↓` + `Enter`, `/` focuses), and explicit loading/empty/truncated/error states; an accessible Search ↔ SPARQL toggle swaps the hero in place |
| `#/console` | SPARQL hero | The same toggle returns to Search. Free-form read-only SPARQL editor with saved-query picker (loads the chosen CQ1–CQ5 query's raw template without running it), Run / `Ctrl+Enter` with editor-bar Reset prefixes / Copy query / Share link tools, shareable `#/console?q=…` and `#/console?cq=<name>` links, a top-layer **History** sidebar (persisted recent queries; selecting one replaces the editor content and closes the sidebar; Clear history), results table/Turtle block directly below the editor with scroll-to-results, and CSV/JSON/TSV/Turtle export. Search text/results and Console text/results persist across toggles and entity visits for the session |
| `#/entity?iri=…` | Entity profile | Identity banner, local IRI, Wikidata badge/link, summary counts, six-facet coverage matrix, Career timeline with Career Span Gantt, Skills, Projects, Organization (unit card, reporting tree), zoomable/filterable neighbourhood SVG with `.svg` export, contextual CQ2/CQ4/CQ5 panels, and copy-IRI. Employee reporting exposes **Open org chart**; all profiles expose **Compare**. Career and Skills start expanded; Projects, Organization, Neighbourhood, and CQ insights start collapsed. Back returns to the previous canvas state and restores search text/results when returning to Search |
| `#/compare?a=…&b=…` | Compare | Summary metrics followed by topic-grouped shared/unique skills, shared projects and employers, Position Skill-Gap analysis (`hr:requiresSkill`), CQ3 reporting path, and CQ4 overlapping employment. Search-based entity pickers and Swap A/B; saved/recent chips were retired. Back returns to the previous canvas state (Entity when opened from Entity) |
| `#/org?iri=…` | Org Chart | Collapsible `hr:reportsTo` hierarchy explorer with compact metric row, expand/collapse controls, and live tree filter. With an employee `iri`, expands and highlights the ancestor path plus that employee's direct reports, then scrolls/focuses the branch; direct `#/org` or an unknown/non-employee `iri` shows the full hierarchy |
| `#/quality` | Data quality | SHACL validation flow visual, conformance ring gauge, KPI strip, filterable validation table, clickable findings-by-shape chart (collapsed by default), and demo-violations toggle. Fetched only when opened |

Routing is `window.location.hash`, so one origin serves every state with no server-side fallback. Back/return is one-step in-app hash history; a direct deep link with no history returns to `#/`.

### Global utilities and retained shortcuts

- **Wordmark and theme:** the wordmark returns to `#/`; the theme control cycles Auto → Light → Dark (`t` when focus is not in an editable field) and persists.
- **Store status and Data quality:** clicking the Oxigraph status re-checks `/api/health`; the plain **Data quality** link opens `#/quality` without preloading it. HTTP 400/404/502/503/504 errors render structured `ErrorState` panels with verbatim messages and a Retry action.
- **Retired utilities:** Quick-Jump (`Ctrl+K`), Demo walkthrough/Help menu, keyboard-shortcuts modal (`?`), `g` chord shortcuts, entity Pin action, recent/pinned storage, and saved/recent chips in Compare pickers are removed. Theme persistence and Console query history remain in `storage.ts`.
- **Retained keyboard behavior:** `/` focuses search while the Search hero is active, `t` cycles theme, `Ctrl+Enter` runs in the Console, and `Escape` cancels search result selection.

## Development

Run `pnpm install` once from the repository root. Then start the whole stack in one command (Oxigraph via Docker Compose, auto-loading the graph if the store is empty (`hr-enriched.ttl` when current, else `hr.ttl`), FastAPI on `:8000`, and Vite on `:5173` proxying `/api` to `:8000`):

```sh
pnpm dev
```

Or run the services individually; for example, to spin up **only** the backend:

```sh
# Backend only on 127.0.0.1:8000 (or: uv run uvicorn webapp.app:app --reload --port 8000)
pnpm dev:backend

# Frontend only on localhost:5173, proxying /api to :8000
pnpm dev:frontend
```

To open the UI from another device, expose only the Vite dev server:

```sh
# Full stack with the UI on every interface; the API and store stay local
pnpm dev:network

# Frontend only, exposed (pair with pnpm store:up / pnpm dev:backend)
pnpm dev:frontend:network
```

Vite prints the network URLs next to the local one; `vite --host 0.0.0.0` is the only change, so the API proxy is untouched. The browser's `/api` calls are proxied by Vite on this machine, so the FastAPI backend (`127.0.0.1:8000`) and the Oxigraph store (`127.0.0.1:7878`) are not exposed themselves. The dev server has no authentication, so use this only on a trusted network (LAN or VPN).

Vite accepts `localhost` and IP addresses as the request `Host` header by default. To open the UI by hostname, set `DEV_ALLOWED_HOSTS` as a comma-separated list in the git-ignored `frontend/.env.local` or in the shell:

```sh
DEV_ALLOWED_HOSTS=a36-milik-fernanda,my-laptop.local pnpm dev:network
```

`DEV_ALLOWED_HOSTS=*` disables the host allow-list entirely; do this only on a trusted network.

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
| `GET` | `/api/queries` | The six saved queries with parameter metadata and raw SPARQL template |
| `GET` | `/api/cq/{name}?<params>` | A saved query, bound and executed |
| `POST` | `/api/query` | Free-form SPARQL, read-only (`{"query": "…"}`) |
| `GET` | `/api/quality?demo=false` | The SHACL report for the store's default graph |

The console is read-only: `/api/query` forwards only to Oxigraph's `/query` endpoint, and `/update` is never called. An update keyword outside strings, comments, and IRIs in a free-form query is rejected with `400` before it reaches the store.

`/api/quality` validates the default graph on a cache miss, which takes roughly 12 s for the 19k-triple graph. Successful reports are held for 60 s in a process-local cache keyed by `demo`; errors are not cached. Validation calls are serialized within the process because rdflib's SPARQL parser is not thread-safe, so concurrent requests do not corrupt the parser.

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

## Cross-route verification

The earlier portal verification (2026-12-22) covered the superseded eight-view UI and is retained in the [non-landing UI hierarchy spec](../specs/SPEC-non-landing-ui-hierarchy.md#verification-record-2026-12-22) for history.

On 2026-12-23 the single-canvas UI was verified against the production build (`pnpm build`) served by FastAPI on `127.0.0.1:8010` backed by an offline `FakeStore` over `tests/webapp/fixtures/graph.ttl` (including a quality graph fetch); no Docker/Oxigraph container or real HR data was used. `python -m pytest tests/webapp -v` → 161 passed, 8 skipped; `pnpm typecheck` and `pnpm build` pass; `git diff --check` is clean.

Browser checks covered `#/`, `#/console` (including `?q=` and `?cq=` deep links), `#/entity` (employee, skill, invalid-IRI 400), `#/compare` (direct and opened from Entity), `#/org` (direct, valid employee focus, invalid `iri`), and `#/quality` (direct and from the plain utility link); `#/directory` and `#/overview` normalized to `#/`. Search → Entity → Back restored the query and results; the Search ↔ SPARQL toggle preserved unsubmitted text/results in both modes and focused `#search` / `#sparql`; Console mounted and fetched `/api/queries` only on first activation; selecting `cq5_succession_candidates` loaded the template without running it; `Ctrl+Enter` ran a free-form query and rendered two rows; `#/` loaded only `/api/health` with no quality preload; Pin and saved/recent Compare chips were absent; `/` focused search, `t` cycled theme to Light and persisted, `?` and `Ctrl+K` opened no dialogs, and `g` did not navigate.

A same-origin iframe sweep at 320 CSS px and 640 CSS px (equivalent viewport width for 200% zoom on a 1280 px window) measured `documentElement.scrollWidth === clientWidth` on every route with no page-level horizontal overflow; Compare's wide table scrolled inside its contained wrapper as intended. This is expert browser/keyboard inspection, not a claim of WCAG 2.2 AA conformance; screen-reader testing and real-data/high-volume checks were not run.

Later on 2026-12-23 the folded Console history sidebar, editor toolbar, and results-scroll behavior were verified with headless Chrome at 1440×900 and 320×800: history persisted in `hrkg-sparql-history` across reloads; the sidebar opened as a right-anchored top-layer modal without shifting the hero column; closing (selection, Close, `Escape`, or navigating away from `#/console`) slides it back out to the right before the dialog closes, instantly under reduced motion; Run scrolled the result below the sticky utilities bar with the 80vh tail and 250 ms entrance delay (0 ms under reduced motion); Clear history removed the stored key; the sidebar fit at 320 px with no dialog or page overflow; and every route had zero page-level horizontal overflow. `python -m pytest tests/webapp -v` → 161 passed, 8 skipped; `pnpm typecheck` and `pnpm build` pass.

Generative AI assisted in drafting this document, implementing the single-canvas changes, folding the Console history sidebar and results-scroll refinements, and running the browser-based validation.
