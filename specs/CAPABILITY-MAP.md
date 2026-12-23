# Capability Map: Enterprise HR Knowledge Graph

Status: **Approved — Stream 1 amendment reviewed by the team on 2026-12-07; all module specs approved on 2026-12-15.** The original map was approved before any module spec was written. The amendment adds the modules the course's Stream 1 (PoC Application) brief requires; see [Why this amendment](#why-this-amendment). **Implemented:** all six modules (`ontology`, `data-pipeline`, `queries`, `enrichment`, `shacl-validation`, `web-app`).

| Module id | Responsibility | Depends on |
|---|---|---|
| `ontology` | **Implemented:** [approved spec](SPEC-ontology.md). Lightweight RDFS/OWL schema in Turtle for Employee, OrgUnit, Company, Employment, Position, Project, Skill, and relations; CQ1-CQ5 acceptance criteria. | — |
| `data-pipeline` | **Implemented:** [approved spec](SPEC-data-pipeline.md), [archived plan](../docs/archive/tasks/plan-data-pipeline.md), and [pipeline guide](../docs/data-pipeline.md). Wikidata LinkedIn employment snapshot loader for real Employee/Company/Employment data, deterministic synthetic reporting/Project/Skill enrichment, Oxigraph Compose service, and load scripts. | ontology |
| `queries` | **Implemented:** [approved spec](SPEC-queries.md) and [query guide](../docs/queries.md). CQ1-CQ5 as named, parameterised `.rq` files, offline pytest tests on a fixture with rdflib, and an optional check against local Oxigraph. | data-pipeline |
| `enrichment` | **Implemented:** [approved spec](SPEC-enrichment.md) and [enrichment guide](../docs/enrichment.md). Link `hr:Skill` instances to Wikidata (ESCO is deferred) with `owl:sameAs` and `rdfs:comment`, writing to a second graph file so the pipeline's byte-identical output stays intact. Lookups run offline from a committed cache file; the network is used only by an explicit refresh command. | data-pipeline |
| `shacl-validation` | **Implemented:** [approved spec](SPEC-shacl-validation.md) and [validation guide](../docs/validation.md) (advanced feature): SHACL shapes for data quality, such as end date not before start date, at most one direct manager, no reporting cycles, and a project lead who also collaborates. Produces a validation report for the UI. Demo violations are injected into a separate demo graph and never into the source snapshot. | data-pipeline |
| `web-app` | **Implemented:** [approved spec](SPEC-web-app.md), [single-canvas frontend spec](SPEC-single-canvas-frontend.md), [archived plan](../docs/archive/tasks/plan-web-app.md), and [guide](../docs/web-app.md). Web UI and thin backend API offering one calm single-canvas React surface: centered Search hero with an in-place Search ↔ SPARQL toggle, entity profile (attributes, career timeline, skills, reporting chain, neighbourhood graph, Wikidata badge), contextual Compare and Org Chart destinations, a read-only SPARQL console with the six saved CQ templates, and a data-quality page showing the SHACL report. Persistent chrome is limited to the wordmark, theme control, store status, and plain Data quality link. | queries, shacl-validation (`enrichment` is optional; it supplies the skill Wikidata badge) |

Build order: ontology → data-pipeline → queries, enrichment, shacl-validation (in parallel) → web-app. The web-app skeleton can begin early against the `ontology/examples/sample.ttl` fixture.

Module ids are stable and are not renamed while the initiative runs. Per-module specs live in `specs/` named `SPEC-<module-id>.md`. This map is the index of the specs that exist.

## Why this amendment

The Stream 1 brief requires features the original map deferred:

| Stream 1 requirement | Original map | Covered by |
|---|---|---|
| Internal raw data converted to RDF, including ontology design | Covered | `ontology`, `data-pipeline` |
| External enrichment from an open, public KG | Not covered | `enrichment` |
| Search: users can find entities | Deferred ("Custom explorer UI") | `web-app` |
| Query interface: a free-form SPARQL console | Covered by Oxigraph's built-in UI | `web-app` (embedded console), `queries` |
| Entity view: all attributes of one entity | Deferred | `web-app` |
| At least one advanced feature (OWL reasoning, SHACL, graph embeddings, or GraphRAG) | Reasoner and SHACL both deferred | `shacl-validation` |

SHACL is selected over OWL reasoning because it works alongside Oxigraph unchanged and keeps the "no reasoner, no stored derived triples" decisions intact. OWL reasoning would require a different triple store (for example GraphDB) and would reverse those decisions.

## Cross-module decisions

- RDF + SPARQL 1.1, no reasoner. Triple store: Oxigraph (Docker, single node).
- Hybrid data: Wikidata LinkedIn employment data (`P6634`, `P4264`, `P108`, `P580`, `P582`, `P39`) queried on demand through WDQS under CC0 1.0; the local snapshot is never committed. The synthetic generator supplies reporting, Project, Skill, and flag data.
- External enrichment is scoped to Skills. Companies are already real Wikidata entities from the snapshot, so they need no second lookup.
- Approved new dependencies: `pyshacl` for `shacl-validation` and the data-pipeline conformance gate, and FastAPI for the `web-app` backend. Each module spec lists its exact packages and version pins.
- No network access in automated tests. Enrichment tests read the committed cache; SHACL tests run pySHACL against local fixtures.
- The `web-app` backend uses FastAPI: it validates request parameters through type hints and generates OpenAPI docs, which the frontend developer can use as the API contract.
- The "interactive explorer" is the `web-app` module. It reads the live Oxigraph store through a FastAPI backend and renders a React + Vite frontend ([spec](SPEC-web-app.md)); Oxigraph's built-in UI remains available for developers.
- All repository documents, code, comments, and identifiers are in English.
- Default to open-source components; record provenance for the CC0 1.0 Wikidata source.

## Deferred (YAGNI) and their triggers

| Item | Trigger to build it |
|---|---|
| `cv-extraction` | A real need to ingest unstructured CVs |
| `relationship-discovery` module (generic shortest path) | Paths across many relation types are needed at once |
| Separate `succession-planning` module | Scoring weights need to be changed by a non-developer |
| Reasoner / OWL inference | Property path performance becomes a problem, or the team chooses OWL reasoning as a second advanced feature |
| GraphRAG (natural language to SPARQL) | Core Stream 1 features are complete and time remains; optional extra |
| Cross-source entity resolution | There is more than one real data source |
| Access control / sensitive-attribute masking | Real data (salary, ratings) arrives |

## Cross-module open questions

1. ~~The definitions of "key position" and "managerial experience" for CQ5 are not final.~~ **Resolved 2026-12-15:** the definitions in the [queries spec](SPEC-queries.md#query-semantics) are approved as implemented.
2. ~~The frontend stack needs team approval before the `web-app` spec is written.~~ **Resolved 2026-12-09:** React 19 + Vite, reading the live Oxigraph store. The [web-app spec](SPEC-web-app.md) declines Cytoscape.js and YASGUI for V1 (deterministic SVG and a plain console), so neither is approved. Approved on 2026-12-07: `pyshacl` (shacl-validation) and FastAPI (web-app backend).
3. ~~Whether the ontology adds alignment links to public vocabularies (for example `rdfs:subClassOf foaf:Person`, W3C ORG) to support the design-justification requirement.~~ **Resolved 2026-12-19:** yes. Seven terms are aligned to FOAF and W3C ORG with `rdfs:subClassOf` / `rdfs:subPropertyOf` only, with no import and no reasoner; see [ontology Decision 7](SPEC-ontology.md#alignment-to-public-vocabularies-decision-7-2026-12-19).

## AI Usage

Generative AI (Claude) assisted with comparing the original map against the course brief and drafting this amendment. The project team reviews and approves the module scope.
