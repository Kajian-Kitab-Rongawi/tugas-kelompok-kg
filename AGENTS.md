# AGENTS.md

Enterprise HR Knowledge Graph course project. All documents, code, comments, and identifiers are in English. Start with the [project guide](README.md); this file is the coding-agent contract.

## Sources of truth

| File | Contents |
|---|---|
| [`specs/CAPABILITY-MAP.md`](specs/CAPABILITY-MAP.md) | Module map, build order, and cross-module decisions. Its status line says which modules are approved; the Stream 1 amendment is approved. |
| [`specs/SPEC-ontology.md`](specs/SPEC-ontology.md) | Approved RDF schema and ontology criteria. |
| [`specs/SPEC-data-pipeline.md`](specs/SPEC-data-pipeline.md) | Approved source mapping and implementation contract. |
| [`docs/ontology.md`](docs/ontology.md) | CQ-to-term coverage and modeling conventions. |
| Plans | Completed plans live under [`docs/archive/tasks/`](docs/archive/tasks/); active plans live in `tasks/` and are archived when done. |
| [`docs/ai-usage-policy.md`](docs/ai-usage-policy.md) | Generative AI attribution rules. |

All six module specs are approved and all six modules are implemented.

## Build order

`ontology` → `data-pipeline` → `queries` → `shacl-validation` → `web-app`. The approved amendment adds `enrichment`, `shacl-validation`, and `web-app`; write and approve a new module's spec before coding it. Each module's status is in the [README](README.md#status). Prove every success criterion before starting the next module.

## Commands

Use the commands in each module spec. The environment is uv-managed: run `uv sync`, then `source .venv/bin/activate`; see [docs/packaging.md](docs/packaging.md). The [ontology spec](specs/SPEC-ontology.md) has setup, parse-check, and test commands. The ontology module has no build, lint, or server step. Enable the local guard once per clone: `git config core.hooksPath .githooks`.

## Project rules

- Trace every new term to at least one CQ1-CQ5; update the coverage table in [`docs/ontology.md`](docs/ontology.md).
- No reasoner and no network at test time. pySHACL runs offline: as the pipeline's conformance gate and in the `shacl-validation` module, always against local shapes and fixtures.
- Never commit real HR data, PII, the Wikidata snapshot, or the generated graph.
- Local-only files stay local: env overrides (`.env*`), agent/tooling state (`.commandcode/`, `.mcp.json`), session logs (`session-*.md`), and todo checklists are gitignored by pattern. Never force-add them (except repo-authored `.agents/skills/`), ignore new local artifacts by pattern rather than per-file entries, and never link them from tracked docs.
- Keep `tasks/` active-only; archive completed task files under [`docs/archive/tasks/`](docs/archive/tasks/).
- Do not add a dependency without approval; see the `Boundaries` section of the active module spec.
- Change the spec first when a decision changes, then the code.
- After any implementation or documentation work, refresh stale docs and generated files before committing: status/date lines, test counts, spec evidence, links, captions, and generated outputs such as [`docs/c4/README.md`](docs/c4/README.md). Code or tests passing is not enough.
- Credit generative AI in any spec, plan, or design it helped shape; see the [AI usage policy](docs/ai-usage-policy.md).

## Workflow (agent-skills)

| Phase | Skill |
|---|---|
| Change a requirement or spec | `spec-driven-development` |
| Break work down | `planning-and-task-breakdown` |
| Implement | `incremental-implementation`, `test-driven-development` |
| Something fails | `debugging-and-error-recovery` |
| Before committing | `code-review-and-quality`, `code-simplification`, `docs-freshness-sweep` (the docs/generated-file sweep in Project rules) |
| Commit | `git-workflow-and-versioning` |
| Record a decision | `documentation-and-adrs` |

In every phase: state assumptions before writing, do not guess when unsure, verify the result, and stay within task scope.

## Changing this file

- This is a contract, not a notebook. Change it when a decision changes or a repeated mistake needs a rule.
- Link facts to their source instead of copying them here.
- Keep it to one screen; pair each addition with a deletion.
