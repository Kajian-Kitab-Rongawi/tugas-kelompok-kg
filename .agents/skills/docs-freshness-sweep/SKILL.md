---
name: docs-freshness-sweep
description: Reconcile docs, specs, diagrams, and generated files with the current implementation before committing or after a feature/spec change. Use when docs may be stale, when asked to sync repo state, or after changes to routes, endpoints, scripts, flags, test counts, or module status.
---

# Docs Freshness Sweep

## Overview

[`AGENTS.md`](../../../AGENTS.md) requires refreshing stale docs and generated files before committing. This skill is the repository-specific sweep: compare what is implemented with what the specs, guides, README, backlog, and C4 diagrams claim, update only what is stale, and prove the result with exact evidence.

Separate mechanical checks from judgment:

- `scripts/check-docs.sh` is the mechanical gate: relative Markdown links resolve, and no tracked path matches `.gitignore`. CI runs it; run it locally too.
- `docs/c4/export.sh` regenerates `docs/c4/README.md` from `docs/architecture.dsl`. It needs the Structurizr CLI (Java 17+), which CI does not install, so regeneration stays a local sweep step.
- Status lines, dated evidence, and wording are judgment. Never rewrite dated history or promote a pending review to approved.

## When to Use

- Before committing, as part of the commit phase in `AGENTS.md`.
- After changing routes, pages, endpoints, scripts, flags, environment variables, dependencies, page counts, test counts, or module status.
- When asked to sync docs, diagrams, or repository state with the implementation.

**When NOT to use:** Writing the feature or the spec delta itself. Use `spec-driven-development` first; run this sweep before commit.

## Workflow

### 1. Establish ground truth

Read the implementation, not just the docs:

- Views/routes: `frontend/src/App.tsx`, `frontend/src/pages/`, `frontend/package.json`.
- Endpoints and contracts: `webapp/app.py`, `webapp/models.py`, `webapp/catalogue.py`.
- Commands, flags, environment variables: root `package.json`, `frontend/vite.config.ts`, `pyproject.toml`.
- Status: `specs/CAPABILITY-MAP.md`, spec status lines, module suites under `tests/`.

Run the commands whose results the docs quote:

```sh
uv run --frozen python -m pytest tests -q
pnpm typecheck
pnpm build
sh scripts/check-docs.sh
```

Record the exact counts, skip counts, build result, and date. When a spec or guide cites per-suite counts, run that suite too.

### 2. Reconcile in order

Specs are authoritative for contracts; guides describe how to run and use the system; README, capability map, and backlog index status.

- **Specs (`specs/SPEC-*.md`):** status lines and dated deltas, API contracts, Pages / Project Structure tables, success criteria evidence. Keep `draft — pending team review` unless the team says otherwise. Mark `Implemented` only when code and tests exist. Add a new dated verification line instead of overwriting old evidence.
- **Guides (`docs/*.md`):** page tables, commands, environment variables, API tables, architecture prose/diagrams, packaging verification and CI notes, backlog counts and gated/implemented items.
- **Index and contract:** `README.md` status and documentation table (new research briefs and completed plans belong there; active plans live in `tasks/`, completed plans in `docs/archive/tasks/`), `AGENTS.md` rules and workflow, `specs/CAPABILITY-MAP.md`.
- **Historical records:** dated validation records and archived plans. Do not erase them. When behavior changed later, append `**Amended YYYY-MM-DD:** ...` explaining what changed; fix broken links in archives.

### 3. Regenerate generated artifacts

Edit `docs/architecture.dsl` and/or `docs/c4/export.sh`, then:

```sh
sh docs/c4/export.sh
```

Confirm `structurizr validate` passed, inspect `git diff -- docs/c4/README.md` for expected changes, and never hand-edit the generated README.

### 4. Verify and report

- Run `sh scripts/check-docs.sh`, `git diff --check`, and the tests/builds whose claims changed.
- Check `git status` and `git ls-files` hygiene: local-only files stay ignored, ignore new local artifacts by pattern, and never force-add anything except repo-authored `.agents/skills/`.
- Report files changed by category, exact verification evidence, and intentional leftovers (pending reviews, historical records kept with amendments). Commit only when the user asks.

## Guardrails

- Stay inside task scope; do not touch code or dependencies unless asked.
- No reasoner and no network at test time; never commit real HR data, PII, the Wikidata snapshot, or the generated graph.
- Never edit `.commandcode/taste/` files; use the `taste` tool if a preference needs recording.
- Credit generative AI updates to specs, plans, or designs per `docs/ai-usage-policy.md`.
- Do not duplicate the mechanical checks in ad hoc shell snippets; `scripts/check-docs.sh` is the source of truth.

## Related Skills

`documentation-and-adrs` · `spec-driven-development` · `code-review-and-quality` · `code-simplification` · `git-workflow-and-versioning` · `structurizr-dsl`
