# Capability Map: Enterprise HR Knowledge Graph

Status: **Approved** (human review completed before any module spec was written).

| Module id | Responsibility | Depends on |
|---|---|---|
| `ontology` | [Approved spec](SPEC-ontology.md): lightweight RDFS/OWL schema in Turtle for Employee, OrgUnit, Company, Employment, Position, Project, Skill, and relations; CQ1-CQ5 acceptance criteria. | — |
| `data-pipeline` | [Approved spec](SPEC-data-pipeline.md) and [implementation plan](../tasks/plan.md): Kaggle CSV loader for organizational structure, synthetic Employment/Project/Skill data, Oxigraph Compose service, and load scripts. | ontology |
| `queries` | Planned: CQ1-CQ5 as named `.rq` files, pytest tests against Oxigraph, and saved queries for the UI. `SPEC-queries.md` has not been written. | data-pipeline |

Build order: ontology → data-pipeline → queries

Module ids are stable and are not renamed while the initiative runs. Per-module specs live in `specs/` named `SPEC-<module-id>.md`. This map is the index of the specs that exist.

## Cross-module decisions

- RDF + SPARQL 1.1, no reasoner. Triple store: Oxigraph (Docker, single node).
- Hybrid data: [Egypt E-Commerce Simulation Dataset](https://www.kaggle.com/datasets/osamahegazy/egypt-e-commerce-simulation-dataset), Employees table only, for organisational structure (CC BY-SA 4.0; manual download, not committed); synthetic generator for Employment, Project, and Skill.
- "Interactive explorer" is satisfied by Oxigraph's built-in SPARQL UI (YASGUI-based) or standalone YASGUI with saved queries.
- All repository documents, code, comments, and identifiers are in English.
- Default to open-source components; document and meet the selected dataset's CC BY-SA 4.0 obligations.

## Deferred (YAGNI) and their triggers

| Item | Trigger to build it |
|---|---|
| `cv-extraction` | A real need to ingest unstructured CVs |
| Custom explorer UI | HR users cannot use the saved queries |
| `relationship-discovery` module (generic shortest path) | Paths across many relation types are needed at once |
| Separate `succession-planning` module | Scoring weights need to be changed by a non-developer |
| Reasoner / inference | Property path performance becomes a problem |
| SHACL | Real-source data starts arriving |
| Cross-source entity resolution | There is more than one real data source |
| Access control / sensitive-attribute masking | Real data (salary, ratings) arrives |

## Cross-module open questions

1. The definitions of "key position" and "managerial experience" for CQ5 are not final. The placeholders are documented in the [ontology spec](SPEC-ontology.md); finalize them in the future queries spec.
