# Spec Delta: pnpm Workspace & Full-Stack Dev Orchestration

Status: **Implemented — 2026-12-10; CI frontend gate implemented 2026-12-15.** Open questions resolved by user: add `concurrently` (`10.1.0`) as a root `devDependency`, and auto-load `data/generated/hr.ttl` in `pnpm dev` when Oxigraph is empty and the file exists. **Delta 2026-12-19 (load the enriched graph): draft — pending team review;** see [the delta](#delta-2026-12-19-load-the-enriched-graph). **Delta 2026-12-22 (expose the Vite dev server to the network): implemented;** see [the delta](#delta-2026-12-22-expose-the-vite-dev-server-to-the-network).

Base specs & docs: [web-app spec](SPEC-web-app.md) · [web-app guide](../docs/web-app.md) · [packaging guide](../docs/packaging.md) · [project guide](../README.md)

## Objective

Provide a single `pnpm` command at the repository root to start the full local development stack (Oxigraph, FastAPI backend, and Vite frontend dev server) while preserving standalone backend-only startup (`pnpm dev:backend` as well as direct `uv run` / `python -m` commands).

This replaces `npm` (`frontend/package-lock.json`) with a `pnpm` workspace (`pnpm-workspace.yaml` + root `package.json` + `pnpm-lock.yaml`), without altering the Python `uv` environment or the repository's root-level module layout.

## Current Behavior

Per [the web-app spec](SPEC-web-app.md#commands) and [the web-app guide](../docs/web-app.md#development):

- There is no root `package.json`; only `frontend/package.json` (`hr-web-app`) exists, managed with `npm` (`frontend/package-lock.json`).
- Starting the full dev stack requires manual steps across terminals:
  1. `docker compose up -d` (and `python -m pipeline.load_graph ...` when the store is empty)
  2. `uvicorn webapp.app:app --reload --port 8000`
  3. `cd frontend && npm install && npm run dev`
- Backend-only startup works via `uvicorn webapp.app:app --reload --port 8000` or `python -m webapp` (the static UI mount in `webapp/app.py` is conditional on `webapp/static/index.html` existing).
- `.gitignore` ignores `/frontend/node_modules/` and `/webapp/static/`.

## New Behavior

### Workspace layout

```text
package.json            → Private root workspace manifest, concurrently devDependency, and scripts
pnpm-workspace.yaml     → Declares `frontend` as the workspace package
pnpm-lock.yaml          → Replaces frontend/package-lock.json (committed)
frontend/package.json   → Keeps existing React/Vite/TypeScript dependencies unchanged
webapp/dev_store.py     → Waits briefly for Oxigraph readiness; auto-loads the HR graph if empty (enriched graph preferred, see delta 2026-12-19)
tests/webapp/test_dev_store.py → Offline tests for webapp.dev_store
.gitignore              → Ignores `node_modules/` (root and workspace), local env overrides, and local task/agent state
```

`frontend/package-lock.json` is removed when `pnpm-lock.yaml` is generated.

### Root `package.json` scripts

| Script | Command / behavior | Purpose |
|---|---|---|
| `pnpm dev` | `pnpm store:up && uv run python -m webapp.dev_store && pnpm dev:services` | Full-stack dev mode in one command |
| `pnpm dev:services` | `concurrently --kill-others --names api,ui --prefix-colors cyan,magenta "uv run uvicorn webapp.app:app --reload --port 8000" "pnpm --filter hr-web-app dev"` | Run backend (`:8000`) and Vite (`:5173`) concurrently |
| `pnpm dev:network` | `pnpm store:up && uv run python -m webapp.dev_store && pnpm dev:services:network` | Full-stack dev mode with the Vite UI exposed on all interfaces (delta 2026-12-22) |
| `pnpm dev:services:network` | Same `concurrently` command as `dev:services`, with `pnpm --filter hr-web-app dev:network` for the UI | Run backend (`127.0.0.1:8000`) and exposed Vite (`:5173`) concurrently |
| `pnpm dev:backend` | `uv run uvicorn webapp.app:app --reload --port 8000` | Spin up only the FastAPI backend (with reload) |
| `pnpm dev:frontend` | `pnpm --filter hr-web-app dev` | Spin up only the Vite dev server |
| `pnpm dev:frontend:network` | `pnpm --filter hr-web-app dev:network` | Spin up only the Vite dev server, exposed on all interfaces (delta 2026-12-22) |
| `pnpm store:up` | `docker compose up -d` | Start Oxigraph only |
| `pnpm store:down` | `docker compose down` | Stop Oxigraph |
| `pnpm store:load` | `uv run python -m webapp.dev_store --replace` | Load/replace default graph in local Oxigraph, preferring the enriched graph (delta 2026-12-19) |
| `pnpm build` | `pnpm --filter hr-web-app build` | Type-check and build frontend into `webapp/static/` |
| `pnpm typecheck` | `pnpm --filter hr-web-app typecheck` | Run `tsc --noEmit` in `frontend/` |

`pnpm store:load` passes no `--endpoint`: `pipeline.load_graph` reads `HR_OXIGRAPH_ENDPOINT` when set, converts it to a `/store?default` Graph Store URL, and otherwise falls back to its default endpoint (`http://localhost:7878/store?default`). Dropping the literal single-quoted argument also keeps the command working on Windows `cmd.exe`.

### Process & Oxigraph lifecycle in `pnpm dev`

1. Oxigraph is started via `docker compose up -d` (idempotent if already running). Oxigraph stays running in Docker when `pnpm dev` exits (`Ctrl+C`), matching standard `docker compose up -d` workflow; `pnpm store:down` stops it explicitly.
2. `uv run python -m webapp.dev_store` polls `HR_OXIGRAPH_ENDPOINT` (default `http://127.0.0.1:7878/query`) with `ASK { ?s ?p ?o }` until Oxigraph responds (bounded wait, default 15 s). It fails fast on 4xx store responses instead of waiting out the timeout, and retries `ValueError` (such as non-JSON bodies while Oxigraph boots) along with the other transient startup errors.
   - If the store already contains triples (`boolean == true`), it skips loading.
   - If the store is empty (`boolean == false`) and `data/generated/hr.ttl` exists, it calls `pipeline.load_graph.replace_graph` against `store_url(endpoint)`.
   - If the store is empty and `data/generated/hr.ttl` is missing, it prints a reminder showing the `pipeline.build_graph` + `pnpm store:load` commands and exits `0` so dev servers still start (the UI surfaces the empty state cleanly).
   - If Oxigraph remains unreachable past the timeout, it prints a clear error and exits non-zero before starting the dev servers.
3. `concurrently --kill-others` launches FastAPI (`:8000`, `--reload`) and Vite (`:5173`, proxying `/api` to `127.0.0.1:8000`) with prefixed output. Pressing `Ctrl+C` (SIGINT/SIGTERM) terminates both processes cleanly.
4. Direct Python commands (`uv run uvicorn webapp.app:app --reload --port 8000`, `uv run python -m webapp`, `uv run --frozen pytest ...`) remain unchanged and do not require Node or `pnpm`.

### Documentation updates

- Update `README.md`, `docs/web-app.md`, and `docs/packaging.md` so `pnpm install`, `pnpm dev`, `pnpm dev:backend`, and `pnpm build` replace `cd frontend && npm ...` instructions.

### CI frontend gate (approved 2026-12-15)

- `.github/workflows/ci.yml` keeps the existing Python test steps and adds a `frontend` job on `ubuntu-latest`.
- The job sets up Node 24 and pnpm, runs `pnpm install --frozen-lockfile` from the repository root, then runs `pnpm typecheck` and `pnpm build`.
- The job runs on every pull request to `main` and every push to `main`, alongside the Python tests. Build output stays git-ignored and is not committed.

## Dependencies & Tooling

- **Package manager:** `pnpm` (`10.x`, local installation verified at `10.32.1`) with Node 24 (`v24.12.0`).
- **Node engine:** root `package.json` declares `engines.node` as `>=22.12` (`concurrently@10.1.0` requires Node 22+; verified with Node 24).
- **Approved new root `devDependency`:** `concurrently@10.1.0` (pinned exact version in root `package.json`, approved on 2026-12-10).
- **Existing frontend packages:** Unchanged (`react@19.3.1`, `react-dom@19.3.1`, `vite@8.4.2`, `@vitejs/plugin-react@6.3.1`, `typescript@7.0.2`, `@types/react@19.3.3`, `@types/react-dom@19.3.0`).

## Success Criteria

1. From a clean workspace install (`pnpm install`), `pnpm dev` starts Oxigraph (`127.0.0.1:7878`), ensures the store is ready (loading `data/generated/hr.ttl` automatically when empty and present), and starts the FastAPI backend (`127.0.0.1:8000`) and Vite dev server (`localhost:5173`) in one command; `http://localhost:5173/` serves the UI and proxies `/api/health` to the backend.
2. Pressing `Ctrl+C` on `pnpm dev` stops both the backend and frontend processes cleanly (no lingering `uvicorn` or `vite` process listening on `:8000` or `:5173`).
3. `pnpm dev:backend` starts **only** the FastAPI backend on `127.0.0.1:8000` without starting Vite (`:5173` remains unbound).
4. Direct Python backend startup (`uv run uvicorn webapp.app:app --reload --port 8000` and `uv run python -m webapp`) still works without invoking `pnpm` or Node.
5. `pnpm typecheck` and `pnpm build` pass and output to `webapp/static/`.
6. `uv run --frozen pytest tests -q` passes offline (existing suite + new `tests/webapp/test_dev_store.py`; no Docker or network required).
7. Unchanged: `pyproject.toml`, `uv.lock`, Python module paths, and `AGENTS.md` build order. `node_modules/` and `webapp/static/` remain git-ignored; `frontend/package-lock.json` is removed and replaced by `pnpm-lock.yaml`.
8. CI runs a Node 24 frontend job with `pnpm install --frozen-lockfile`, `pnpm typecheck`, and `pnpm build`; the existing Python test steps stay. **Met (2026-12-15):** `.github/workflows/ci.yml` adds the `frontend` job; `actionlint`, local `pnpm typecheck`/`pnpm build`, and the `frontend` and `tests` checks on PR #14 passed.

## Boundaries

Inherits all boundaries from [SPEC-web-app.md](SPEC-web-app.md#boundaries), with these deltas:

- **Always:**
  - Keep `uv` as the sole Python environment manager and `pnpm` as the sole Node workspace manager.
  - Ensure `pnpm dev:backend` and direct `uv run` backend commands stay independent of Vite.
  - Keep `tests/webapp/test_dev_store.py` offline and Oxigraph-free.
  - Keep the CI frontend job on Node 24 with a frozen pnpm install and both typecheck and build.
- **Ask first:**
  - Adding any npm package beyond `concurrently` and the existing `frontend/package.json` dependencies.
  - Changing the CI frontend job's Node version, install mode, or checks.
- **Never:**
  - Commit `node_modules/`, `webapp/static/`, or `data/`.
  - Manage Python dependencies through `package.json` or `pnpm`.

## Out of Scope (Deferred)

- **Single-command built/production preview (`pnpm preview` / `build` + `python -m webapp`):** Deferred because only dev mode was requested.
- **Automated pipeline build (`pipeline.build_graph`) inside `pnpm dev`:** Building `hr.ttl` from the raw CSV belongs to `data-pipeline`; `pnpm dev` should not silently regenerate data.

## Decisions (approved 2026-12-15)

- **CI frontend gate:** approved; the previous deferred trigger was met. The workflow adds a Node 24 `frontend` job with a frozen pnpm install, typecheck, and build.

## Delta 2026-12-19: load the enriched graph

Status: **Draft — pending team review.** Required by the [web-app skill-badge delta](SPEC-web-app.md#delta-2026-12-19-skill-wikidata-badge) (backlog item T3).

**Why:** `python -m enrichment.enrich` writes `data/generated/hr-enriched.ttl` and never touches `hr.ttl`, but both `pnpm store:load` and the `pnpm dev` auto-load loaded only `hr.ttl`. The skill → Wikidata links therefore never reached the store.

**Graph selection** (in `webapp/dev_store.py`, used by both commands when `--input` is not given):

| Files present | Loaded | Message |
|---|---|---|
| `hr-enriched.ttl` at least as new as `hr.ttl` (or `hr.ttl` absent) | `hr-enriched.ttl` | — |
| `hr-enriched.ttl` older than `hr.ttl` | `hr.ttl` | Warning: the enriched graph is stale; re-run `python -m enrichment.enrich` |
| Only `hr.ttl` | `hr.ttl` | — |
| Neither | nothing | The existing build reminder, now also naming the enrich step |

An explicit `--input` always wins and skips the selection. The stale check compares file modification times, so a rebuilt `hr.ttl` is never shadowed by an older enriched copy.

**Commands:**

- `pnpm dev` is unchanged: `uv run python -m webapp.dev_store` loads the selected graph only when the store is empty.
- `pnpm store:load` becomes `uv run python -m webapp.dev_store --replace`: wait for Oxigraph, then replace the default graph with the selected graph even when the store has data. If neither graph file exists, it prints the build reminder as an error and exits `1`; unlike `pnpm dev`, a load command must not succeed without loading. `python -m pipeline.load_graph --input …` keeps working unchanged for loading a specific file.
- `webapp/dev_store.py` imports nothing from `enrichment`; it only knows the output path. `pipeline/load_graph.py` is unchanged, because the pipeline must not depend on the enrichment module.

**Tests (offline, in `tests/webapp/test_dev_store.py`):** each row of the selection table, including the stale case and its warning; `--input` overriding the selection; `--replace` loading into a populated store and exiting `1` when no graph file exists; without `--replace`, a populated store still skipping the load; and `package.json`'s `store:load` script matching the command above.

**Docs:** README startup commands, `docs/web-app.md`, and `docs/enrichment.md` say that `pnpm store:load` and `pnpm dev` pick up the enriched graph.

## Delta 2026-12-22: expose the Vite dev server to the network

Status: **Implemented — 2026-12-22.**

**Why:** a developer needs to open the UI from another device (LAN or VPN host) without rebuilding the stack or opening a second terminal. The base scripts bind Vite to `localhost` only.

**Commands:** `frontend/package.json` gains `dev:network` = `vite --host 0.0.0.0`; the root gains `dev:frontend:network`, `dev:services:network`, and `dev:network` (table above). `vite --host` only changes the bind address; the `/api` proxy and the rest of `server` config are unchanged.

**Boundaries:** only Vite is exposed. `uvicorn` keeps its `127.0.0.1` default and Oxigraph stays in its loopback Docker mapping, so remote browsers reach `/api` through the Vite proxy and the unauthenticated store is never directly reachable. The dev server has no authentication; the option targets trusted networks. No new dependency.

**Allowed hosts:** `frontend/vite.config.ts` reads `DEV_ALLOWED_HOSTS` via `loadEnv(mode, ".", "DEV_")`, so the list comes from the shell or a git-ignored `frontend/.env.local` (added to `.gitignore`) instead of machine-specific entries in the tracked config. The value is a comma-separated list of hostnames (trimmed, empty entries dropped); the default is `localhost,127.0.0.1`, and IP addresses are always accepted by Vite anyway. `DEV_ALLOWED_HOSTS=*` maps to `allowedHosts: true`, which disables the host check for trusted networks. Vite's `--host` flag remains the only bind-address switch.

**Tests:** `tests/webapp/test_dev_store.py` asserts the script strings: `dev:network` ends in `pnpm dev:services:network`, `dev:services:network` runs the exposed frontend and a backend command without `--host`, `dev:frontend:network` delegates to the workspace script, and `frontend/package.json` uses `vite --host 0.0.0.0`. Verified manually with `curl` against the dev server: a Host in `DEV_ALLOWED_HOSTS` returns `200`, another hostname returns `403`, and `DEV_ALLOWED_HOSTS=*` accepts any hostname.

**Docs:** README startup commands and `docs/web-app.md` document `pnpm dev:network`, `pnpm dev:frontend:network`, `DEV_ALLOWED_HOSTS`, and the loopback boundary.

## Open Questions

None. Both open questions (`concurrently` and auto-loading an empty Oxigraph store) were resolved on 2026-12-10.

## AI Usage

Generative AI assisted in drafting this delta specification from the existing `SPEC-web-app.md` and `docs/packaging.md`. The team reviewed and approved the workspace layout, `concurrently` dependency, and auto-load behavior before planning and implementation. Generative AI (Claude) drafted the 2026-12-19 enriched-graph delta, which awaits team review, and drafted and implemented the 2026-12-22 network-exposure delta.
