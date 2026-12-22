# Web application

Project navigation: [README](../README.md) · [Agent instructions](../AGENTS.md) · [Capability map](../specs/CAPABILITY-MAP.md) · [Web-app spec](../specs/SPEC-web-app.md) · [Focused search home spec](../specs/SPEC-search-home-focus.md) · [CQ dashboard spec](../specs/SPEC-cq-dashboard.md) · [Query guide](queries.md) · [Validation guide](validation.md)

The web application makes the HR graph usable in a browser. A thin FastAPI backend owns every SPARQL and SHACL call; a React single-page application renders nine views over a cardless, theme-adaptive (Auto/Light/Dark) editorial layout. The saved-query catalogue answers the five competency questions (CQ1–CQ5). The [web-app spec](../specs/SPEC-web-app.md) is authoritative for the API contract; the [focused search home spec](../specs/SPEC-search-home-focus.md), [non-landing UI hierarchy spec](../specs/SPEC-non-landing-ui-hierarchy.md), and [CQ dashboard spec](../specs/SPEC-cq-dashboard.md) record the current information architecture. This page explains how to run the app.

## Prerequisites

- Python 3.11+ and the project virtual environment (`uv sync`, see [packaging](packaging.md)).
- Node 22.12+ (verified with Node 24) and `pnpm` (10+), for the frontend workspace and dev orchestration. Vite 8 requires Node `^20.19 || >=22.12`, and `concurrently@10.1.0` raises the workspace floor to 22.12.
- A local Oxigraph store with the built graph loaded (`docker compose up -d`, then `pnpm store:load` or `python -m webapp.dev_store --replace`). The load prefers `data/generated/hr-enriched.ttl` when it is at least as new as `hr.ttl`, because only the enriched graph carries the skills' Wikidata links; see [loading the graph](enrichment.md#loading-into-the-store). The backend reads the store; it never writes to it.
- The store location comes from `HR_OXIGRAPH_ENDPOINT`, default `http://127.0.0.1:7878/query`.

## Pages

| Route | Page | Shows |
|---|---|---|
| `#/` | Search | Entity search with type filters and keyboard navigation (`↑`/`↓` + `Enter`), plus CQ1–CQ5 suggestions loaded from the query catalogue |
| `#/directory` | Directory | Category browsing for employees, companies, skills, projects, org units, and positions; shows the first 12 results for the selected category |
| `#/overview` | Graph overview | Graph statistics and ontology diagram stay visible; composition and Top Skills/Top Employers charts are collapsible and expanded by default |
| `#/org` | Org Chart | Compact four-metric summary row above the reporting hierarchy, with expand/collapse controls and live tree filtering |
| `#/dashboard` | CQ Dashboard | Read-only five-section view of the six saved CQ1–CQ5 queries: catalogue-driven inputs with entity-name lookup for IRIs, explicit Run per section, per-result loading/empty/error/retry states, CQ3's shared X/Y inputs feeding reporting path, shared projects, and overlapping employment, CQ5's candidate-discovery caveat, the demo/synthetic-relations notice, and a 500-row display cap consistent with the Console |
| `#/entity?iri=…` | Entity | Profile banner with six-facet coverage matrix, Career Span Gantt chart and timeline with durations, skills, projects, organisational unit card, visual reporting tree, Wikidata badge (employees/companies from QID; skills from `owl:sameAs`), zoomable/filterable neighbourhood SVG with `.svg` export, pin/compare actions, and contextual CQ2/CQ4/CQ5 panels. Career and Skills start expanded; Projects, Organization (unit/reporting), Neighbourhood, and CQ insights start collapsed. Facet links open their target section; contextual return targets the immediately preceding route |
| `#/compare?a=…&b=…` | Compare | Summary followed by topic-grouped shared/unique skills, shared projects and employers, Position Skill-Gap analysis (`hr:requiresSkill`), and employee CQ3 reporting path + CQ4 overlapping employment; contextual return targets the immediately preceding route (Entity when opened from Entity) |
| `#/console` | Console | One saved-query dropdown selector for CQ1–CQ5 and a separate free-form SPARQL mode; retains the read-only editor with line numbers, query-type badge, prefix chips and snippets, query history, shareable `#/console?q=…` URLs, sortable/filterable results, auto numeric bar preview, and CSV/JSON/TSV/Turtle export. Editor tools and history are grouped in a disclosure |
| `#/quality` | Quality | SHACL validation flow visual, conformance ring gauge, KPI strip, filterable validation table, clickable findings-by-shape bar chart (collapsible, collapsed by default), and demo violations |

Routing is `window.location.hash`, so one origin serves every page with no server-side fallback.

### Global workspace controls

- **Quick-Jump (`Ctrl+K`):** Search and jump to any entity (or pinned/recent items) from any page.
- **Help:** Groups the Demo guide and Keyboard shortcuts. The shortcut guide documents `/` to focus search, `g` then `s`/`o`/`c`/`q` to switch views, `t` to cycle theme (`Auto` / `Light` / `Dark`), and `Ctrl+Enter` to run free-form SPARQL.
- **Theme and store status:** Remain directly visible alongside Quick-Jump.
- **Store status & error handling:** Clicking the Oxigraph status indicator re-checks `/api/health`; HTTP 400/404/502/503/504 errors render structured `ErrorState` panels with verbatim messages and a Retry action.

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

On 2026-12-22, validation ran against the local UI (`localhost:5173`), API (`127.0.0.1:8000`), and Oxigraph store (`localhost:7878`) with a temporary Playwright/Chromium harness outside the repository; no dependency or test runner was added. `pnpm typecheck`, `pnpm build`, and `git diff --check` pass.

A layout/focus/heading/accessibility-tree sweep covered 11 route states (Search, Directory, Graph overview, Org Chart, employee/company/position Entity, employee/employee and employee/position Compare, Console, Quality) at 1280×900, 320×720, and 640×450 at 2× device scale factor (headless 200% zoom equivalent). It found no page-level horizontal overflow, no missing visible focus ring, no heading-level jumps, and no focused control off-screen or obscured by the sticky header.

Interaction checks (95 assertions) passed: Search query/result, CQ suggestions, and keyboard `Enter` to Entity; Directory's six category controls and results; Help keyboard toggle with Demo guide and Keyboard shortcuts grouped, `?` and `Ctrl+K` dialogs, focus trap, Escape close, and focus restore; one-step contextual returns across Directory → Entity, Entity → Compare, Compare → Entity → Compare, and swap; Entity facet links opening collapsed disclosures and moving focus to targets; Overview charts expanded by default and keyboard-collapsible; Org Chart four-item metric description list and live filter; Company/Position/Skill profiles, contextual CQ2/CQ5, and empty states; Compare summary, topic groups, both pairings, and headings; Console single saved-query dropdown (six queries), explicit run, free-form editor, tools/history disclosure, history, exports, and `Ctrl+Enter`; Quality clean/demo states, collapsed-by-default shape chart, keyboard open, shape click-to-filter, severity filter, and filtered-empty state.

Loading, empty, error, and long/high-volume states were exercised with synthetic responses via request interception: Entity loading/503/retry/recovery; Compare loading/503 and loading reset when both IRIs clear; Search empty/503; Org Chart loading/empty/503; Console 200-row results, 400 error, and 0-row results at 1280 and 320; a long Entity profile (18 employments, 35 skills, 35 projects, 35 reports/chain) at 1280 and 320; and high-volume Quality (120 findings across 15 shapes) at 320 with the shape chart collapsed by default, keyboard-openable, and an internally scrolling results table.

Validation fixes included Career/Skills facet focus targets, Help menu viewport positioning at 320px and focus return to the Help summary when launching dialogs, sticky-header scroll padding for keyboard focus, a non-interactive absent-Wikidata facet, removal of duplicate hardcoded error-page Search returns on Entity/Compare, and a Compare loading reset when both IRIs clear. Only a pre-existing missing `/favicon.ico` request logs a 404.

A follow-up CQ Dashboard validation on 2026-12-22 ran against `python -m webapp` serving the built UI and API on `127.0.0.1:8000` with the enriched fictional fixture graph in Oxigraph, using a temporary headless Playwright/Chromium harness outside the repository. `pnpm typecheck`, `pnpm build` (40 modules transformed into `webapp/static`), and `python -m pytest tests -q` (439 passed, 20 skipped) passed. It covered all five CQ sections and six result blocks, explicit-run/no-auto-run, catalogue-derived labels and parameters, entity-name lookup, required-field messages, 400/502/503/504 and unsupported-result states, 503 retry/recovery, the 500-row display cap with withheld count, CQ3 independent block failure and retry, catalogue unavailable/retry and missing-entry notices, all seven primary-route current states and breadcrumbs, keyboard activation of the new nav link, Search's six CQ suggestions and console opening without auto-run, contextual Entity → CQ Dashboard return, and clean normal-flow console/page output. Reflow and focus checks at 320 CSS px and 640 px at 2× device scale factor (200% zoom equivalent) showed no page-level horizontal overflow and no focus obscured by the sticky header; sticky-header scroll padding was raised for the seventh navigation destination. The local fixture graph is small, so high-volume and error states used synthetic request interception. These are expert headless-browser inspection results, not screen-reader or usability testing.

These results are expert browser/keyboard/accessibility-tree inspection, not a claim of WCAG 2.2 AA conformance. Real screen-reader testing, task-based usability testing, and tree testing were not performed; participant counts and pass criteria remain open. High-volume/long-content checks used synthetic intercepted data because the demo store is small. Headless viewport/device-scale emulation is not identical to browser zoom. Some pre-existing inline links and controls (for example timeline links and the Quality demo checkbox) remain below 24 CSS px in one dimension; newly introduced disclosure summaries and Org toggle targets were raised to roughly 24px, but a full legacy target-size pass was not undertaken.

Generative AI assisted in drafting this document, implementing the hierarchy changes and the CQ Dashboard, and running the browser-based validation.
