# Enterprise HR Knowledge Graph

A Knowledge Graph course project that models organizational structure, employment history, projects, and skills as RDF, then supports competency-question queries with SPARQL.

## Start here

- **Coding agents:** read [AGENTS.md](AGENTS.md) for project rules and the current work gate.
- **Project structure and build order:** see the [capability map](specs/CAPABILITY-MAP.md).
- **Current handoff:** the ontology module is implemented; the [data-pipeline spec](specs/SPEC-data-pipeline.md) is a draft awaiting approval, so pipeline code is not yet authorized. The queries spec has not been drafted.

## Documentation

| Document | Purpose |
|---|---|
| [Agent instructions](AGENTS.md) | Workflow, constraints, and sources of truth |
| [Capability map](specs/CAPABILITY-MAP.md) | Approved modules, dependencies, and cross-module decisions |
| [Ontology spec](specs/SPEC-ontology.md) | Approved RDF schema and ontology acceptance criteria |
| [Data-pipeline spec](specs/SPEC-data-pipeline.md) | Draft source mapping, pipeline contract, and open questions |
| [Data-pipeline plan](tasks/plan.md) | Provisional task breakdown, gated on spec approval |
| [Ontology guide](docs/ontology.md) | CQ-to-term coverage and modeling conventions |
| [AI usage policy](docs/ai-usage-policy.md) | Attribution and use of generative AI |
| [Completed ontology plan](docs/archive/tasks/plan-ontology.md) | Archived implementation notes |

The schema is [`ontology/hr.ttl`](ontology/hr.ttl); its fictional example fixture is [`ontology/examples/sample.ttl`](ontology/examples/sample.ttl). Ontology tests are in [`tests/ontology/`](tests/ontology/). Setup and verification commands are documented in the relevant module spec.
