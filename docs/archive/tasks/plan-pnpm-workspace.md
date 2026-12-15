# Implementation Plan: pnpm Workspace & Full-Stack Dev Orchestration

Source spec: [`SPEC-pnpm-workspace.md`](../../../specs/SPEC-pnpm-workspace.md)

## Overview

Migrate the single Node package (`frontend/`) from `npm` to a `pnpm` workspace with a root `package.json` and `concurrently`, add a small offline-tested Python helper (`webapp/dev_store.py`) so `pnpm dev` waits for Oxigraph and auto-loads `data/generated/hr.ttl` when empty, and update the documentation while keeping `pnpm dev:backend`, `uv`, and CI unchanged.

## Architecture Decisions

- **Store readiness & auto-load in Python (`webapp/dev_store.py`):** Reuses `webapp.graph.StoreClient`, `webapp.graph.store_url`, and `pipeline.load_graph.replace_graph` rather than duplicating HTTP/Graph Store logic in Node. Tested offline via fakes/monkeypatching in `tests/webapp/test_dev_store.py`.
- **Process supervision with `concurrently`:** Root `package.json` runs `uv run uvicorn webapp.app:app --reload --port 8000` and `pnpm --filter hr-web-app dev` with `--kill-others` so `Ctrl+C` stops both dev servers cleanly without custom signal-forwarding code.
- **Preserve `tasks/plan.md` untouched:** `tasks/plan.md` belongs to the open `feat/web-app` PR (#6); keeping this delta plan separate avoids merge conflicts.

## Task List

### Phase 1: Store Readiness & Auto-Load (TDD)
- [x] **Task 1: Add `webapp/dev_store.py` with offline unit tests**
  - Acceptance: `ensure_store()` polls `ASK { ?s ?p ?o }` until Oxigraph answers (retrying `StoreUnreachable` up to timeout), skips loading if non-empty, calls `replace_graph` if empty and `data/generated/hr.ttl` exists, prints a helpful hint and exits `0` if empty and `hr.ttl` is absent, and exits non-zero if Oxigraph never becomes reachable.
  - Verify: `uv run --frozen pytest tests/webapp/test_dev_store.py -v` (RED first, then GREEN).
  - Files: `tests/webapp/test_dev_store.py`, `webapp/dev_store.py`.

### Checkpoint: Store Helper
- [x] `tests/webapp/test_dev_store.py` passes offline; full `uv run --frozen pytest tests -q` passes with no regressions.

### Phase 2: pnpm Workspace & Scripts
- [x] **Task 2: Configure pnpm workspace, root `package.json`, `concurrently`, and `.gitignore`**
  - Acceptance: `pnpm-workspace.yaml` declares `frontend`; root `package.json` pins `concurrently` and defines `dev`, `dev:services`, `dev:backend`, `dev:frontend`, `store:up`, `store:down`, `store:load`, `build`, `typecheck`; `.gitignore` ignores `node_modules/`; `frontend/package-lock.json` is replaced by `pnpm-lock.yaml` via `pnpm install`.
  - Verify: `pnpm typecheck && pnpm build` succeed; `git check-ignore node_modules frontend/node_modules webapp/static` confirms all three are ignored.
  - Files: `package.json`, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `.gitignore`, delete `frontend/package-lock.json`.

### Phase 3: Documentation & Runtime Verification
- [x] **Task 3: Update docs for pnpm workspace and dev workflow**
  - Acceptance: `README.md`, `docs/web-app.md`, and `docs/packaging.md` document `pnpm install`, `pnpm dev`, `pnpm dev:backend`, and `pnpm build` accurately while preserving `uv` and direct Python commands.
  - Verify: Review links and commands against the implemented scripts.
  - Files: `README.md`, `docs/web-app.md`, `docs/packaging.md`.

- [x] **Task 4: End-to-end runtime verification (full-stack + backend-only + offline suite)**
  - Acceptance:
    - `pnpm dev` brings up Oxigraph (`:7878`), auto-loads if empty, starts API (`:8000`) and Vite (`:5173`), `/api/health` returns `{"status":"ok","store":"ok"}` via `:5173` proxy, and `SIGINT` stops both API and Vite cleanly.
    - `pnpm dev:backend` starts `:8000` only (`:5173` unbound).
    - `uv run --frozen pytest tests -q` and `pnpm typecheck && pnpm build` pass after final edits.
  - Files: `tasks/plan-pnpm-workspace.md` (check off tasks).

## Risks and Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| `concurrently` leaves `uvicorn --reload` child processes running on `SIGINT` | Med | Verify port `:8000` and `:5173` are unbound after sending `SIGINT` to `pnpm dev` during Task 4. |
| `pnpm dev` run when Docker daemon is stopped | Low | `docker compose up -d` fails immediately with Docker's diagnostic before `dev_store` waits. |

## AI Usage

Generative AI assisted in drafting this implementation plan from `specs/SPEC-pnpm-workspace.md`.
