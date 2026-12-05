# AGENTS.md

Enterprise HR Knowledge Graph course project. All documents, code, comments, and identifiers are in English. Start with the [project guide](README.md); this file is the coding-agent contract.

## Sources of truth

| File | Contents |
|---|---|
| [`specs/CAPABILITY-MAP.md`](specs/CAPABILITY-MAP.md) | Approved module map, build order, and cross-module decisions. |
| [`specs/SPEC-ontology.md`](specs/SPEC-ontology.md) | Approved RDF schema and ontology criteria. |
| [`specs/SPEC-data-pipeline.md`](specs/SPEC-data-pipeline.md) | Draft only; review and approve before implementation. |
| [`docs/ontology.md`](docs/ontology.md) | CQ-to-term coverage and modeling conventions. |
| Plans | [`tasks/plan.md`](tasks/plan.md) (data-pipeline, provisional; gated on spec approval); [`docs/archive/tasks/plan-ontology.md`](docs/archive/tasks/plan-ontology.md) (ontology, complete). |
| [`docs/ai-usage-policy.md`](docs/ai-usage-policy.md) | Generative AI attribution rules. |

`SPEC-queries.md` has not been written. `tasks/todo.md` is a local ignored checklist, not shared documentation.

## Build order

`ontology` → `data-pipeline` → `queries`. Prove every success criterion before starting the next module. The data-pipeline spec is still a draft; do not implement it until approved.

## Commands

Use the commands in each module spec. The [ontology spec](specs/SPEC-ontology.md) has setup, parse-check, and test commands. The ontology module has no build, lint, or server step.

## Project rules

- Trace every new term to at least one CQ1-CQ5; update the coverage table in [`docs/ontology.md`](docs/ontology.md).
- No reasoner, no SHACL, and no network at test time.
- Never commit real HR data, PII, or the Kaggle dataset.
- Keep `tasks/` active-only; archive completed task files under [`docs/archive/tasks/`](docs/archive/tasks/).
- Do not add a dependency without approval; see the `Boundaries` section of the active module spec.
- Change the spec first when a decision changes, then the code.
- Credit generative AI in any spec, plan, or design it helped shape; see the [AI usage policy](docs/ai-usage-policy.md).

## Workflow (agent-skills)

| Phase | Skill |
|---|---|
| Change a requirement or spec | `spec-driven-development` |
| Break work down | `planning-and-task-breakdown` |
| Implement | `incremental-implementation`, `test-driven-development` |
| Something fails | `debugging-and-error-recovery` |
| Before committing | `code-review-and-quality`, `code-simplification` |
| Commit | `git-workflow-and-versioning` |
| Record a decision | `documentation-and-adrs` |

In every phase: state assumptions before writing, do not guess when unsure, verify the result, and stay within task scope.

## Changing this file

- This is a contract, not a notebook. Change it when a decision changes or a repeated mistake needs a rule.
- Link facts to their source instead of copying them here.
- Keep it to one screen; pair each addition with a deletion.
