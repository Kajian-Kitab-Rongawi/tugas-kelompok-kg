// C4 model for the Enterprise HR Knowledge Graph course project.
// Generative AI assisted in drafting this model from the project specs; the project team reviews it.
// Validate: structurizr-cli validate -workspace docs/architecture.dsl
// Export:   docs/c4/export.sh   (rewrites docs/c4/README.md with every view as Mermaid)

workspace "Enterprise HR Knowledge Graph" "C4 model of the HR knowledge graph: ontology, data pipeline, Oxigraph store, CQ queries, SHACL validation, and the React web application with a FastAPI backend." {
    !identifiers hierarchical

    model {
        hrAnalyst = person "HR Analyst" "Asks competency questions about reporting lines, experience, shared history, and succession candidates."
        dataSteward = person "HR Data Steward" "Checks the graph for data-quality problems and decides how to resolve them."
        developer = person "Developer" "Builds and runs the pipeline, the query library, the validation module, and the web app."

        wikidata = softwareSystem "Wikidata" "Open public knowledge graph, CC0 1.0. The employment snapshot is queried on demand through the Wikidata Query Service; Skill enrichment uses a committed offline cache refreshed on demand." {
            tags "External System" "Data Source"
        }

        hrkg = softwareSystem "Enterprise HR Knowledge Graph" "RDF graph of organizational structure, employment history, projects, and skills, queried with SPARQL to answer five competency questions." {
            ontology = container "HR Ontology" "Defines the seven classes and fourteen properties every module shares; the single source of truth for the schema, with a fictional sample fixture." "RDF 1.1 Turtle (RDFS + OWL)" {
                tags "Schema"
            }

            store = container "Oxigraph Store" "Local single-node triple store holding the default graph; persisted in a Docker volume and published only on host loopback 127.0.0.1:7878." "Oxigraph 0.5.13, Docker" {
                tags "Database"
            }

            pipeline = container "Data Pipeline" "Two-step, local pipeline: fetch a small Wikidata employment snapshot on demand, then offline build ontology-conformant RDF with deterministic synthetic reporting, project, and skill data, and replace the local Oxigraph default graph." "Python 3.11, rdflib, urllib" {
                fetcher = component "Wikidata Fetcher" "Runs the scoped WDQS query on demand and freezes the nine-column CSV snapshot in ignored data/raw/. Never runs in tests or CI." "Python, urllib"
                parser = component "Snapshot Validator and Normalizer" "Validates the nine-column contract, normalizes dates, deduplicates Employments, and elects the current Position." "Python, csv"
                graphBuilder = component "RDF Graph Builder" "Maps normalized records to Employee, Company, and Employment, adds deterministic synthetic reporting, projects, skills, and flags, and serialises sorted Turtle." "Python, rdflib"
                loader = component "Oxigraph Loader" "Replaces the default graph through the Graph Store Protocol so reruns never duplicate or leave stale triples." "Python, urllib"

                fetcher -> wikidata "Queries the employment snapshot from" "WDQS SPARQL, on demand"
                parser -> fetcher "Reads the frozen snapshot written by"
                parser -> graphBuilder "Passes normalized records to"
                graphBuilder -> ontology "Builds RDF using the terms declared in"
                graphBuilder -> loader "Writes Turtle consumed by"
                loader -> store "Replaces the default graph in" "HTTP PUT /store?default"
            }

            queries = container "SPARQL Query Library" "Six named SPARQL 1.1 queries answering CQ1-CQ5, plus a binder that rewrites their parameter block for the API." "SPARQL 1.1, Python" {
                catalogue = component "Query Catalogue" "Six named .rq files for CQ1-CQ5 (CQ3 is split across two), each with documented parameters, stable result columns, and example values that run in a console." "SPARQL 1.1"
                binder = component "Parameter Binder" "load_query and bind_query rewrite the single VALUES block with typed parameters and reject unknown or missing required names." "Python, rdflib"

                binder -> catalogue "Binds parameters into the saved queries in"
                catalogue -> ontology "Uses the terms and modelling conventions of"
            }

            validation = container "SHACL Validation" "Checks the graph against ten data-quality shapes and returns a stable JSON report for the UI." "Python, pySHACL 0.40.2" {
                shapes = component "Shape Catalogue" "Ten SHACL node shapes covering dates, company and ownership, reporting, project leads, key positions, labels, and a single current position." "SHACL, Turtle"
                demo = component "Demo Violations" "Fictional data with exactly one problem per shape, added in memory only when a report is requested with demo=True. Never written to a file or to the store." "Turtle"
                engine = component "Validation Engine" "Runs pySHACL with inference=none, serializes calls for rdflib's non-thread-safe parser, maps results to catalogue shapes, sorts them, and exposes validate_graph plus a CLI." "Python, pySHACL"

                engine -> shapes "Validates graph data against"
                engine -> demo "Adds in memory when requested"
                shapes -> ontology "Constrains the terms declared in"
            }

            enrichment = container "Skill Enrichment" "Links the hr:Skill instances to Wikidata items with owl:sameAs and copies rdfs:comment descriptions; reads a committed offline cache and writes a second Turtle file, so the pipeline's byte-identical output stays intact. The network is used only by an explicit refresh command." "Python, urllib" {
                enrichment -> pipeline "Reads the generated hr.ttl from"
                enrichment -> wikidata "Refreshes cached skill attributes from" "explicit refresh only"
            }

            web = container "HR Web Application" "Single-canvas browser application: centered Search hero with an in-place SPARQL toggle, entity profile (timeline, skills, reporting chain, neighbourhood graph, Wikidata badge), contextual Compare, Org Chart, and Data quality views, with only a minimal utilities row (wordmark, theme, store status, Data quality)." "FastAPI, React 19, Vite 8, TypeScript" {
                api = component "API Routes" "Exposes eight endpoints under /api, maps store failures to 503, 504, and 502, rejects update keywords in ad-hoc queries, caches quality reports for 60 s per demo flag, serializes SHACL validation, and mounts the built UI last so it cannot shadow an API route." "Python, FastAPI, uvicorn"
                entityReads = component "Entity Reads" "Label search, entity detail, and the depth-1 neighbourhood. Every IRI is checked against the HR namespace before it reaches a query." "Python, SPARQL"
                console = component "Query Console Service" "Typed metadata and raw templates for the six saved queries, the update-keyword guard, and classification of the store's answer by Content-Type." "Python"
                storeClient = component "Store Client" "The only code that opens a connection to Oxigraph: SPARQL over POST /query and a Graph Store GET. It never calls /update." "Python, urllib"
                devStore = component "Dev Store Helper" "Waits for Oxigraph and loads the HR graph, preferring hr-enriched.ttl when current, when the default graph is empty or with --replace. Used by pnpm dev and pnpm store:load." "Python"
                frontend = component "React Application" "Hash-routed single-page single canvas with a deterministic SVG neighbourhood graph, a Search/SPARQL hero toggle, context actions for Compare and Org Chart, and shareable console links; no router, no force layout, no CDN." "React 19, TypeScript, Vite"

                frontend -> api "Calls /api through" "JSON over HTTP"
                api -> entityReads "Delegates search, entity, and neighbourhood reads to"
                api -> console "Delegates saved and ad-hoc queries to"
                api -> storeClient "Checks health and fetches the default graph through"
                api -> validation "Requests a data-quality report from"
                entityReads -> storeClient "Runs SPARQL SELECTs through"
                console -> storeClient "Runs SPARQL queries through"
                console -> queries.binder "Binds saved CQ queries with" "queries.bind_query"
                storeClient -> store "Executes SPARQL 1.1 queries and Graph Store reads against" "HTTP"
                devStore -> storeClient "Polls readiness through"
                devStore -> pipeline.loader "Reuses replace_graph from" "Python import, dev only"
            }
        }

        hrAnalyst -> hrkg.web "Searches people and reads career timelines in"
        dataSteward -> hrkg.web "Reviews data-quality findings in"
        developer -> hrkg.pipeline "Runs the fetch, build, and load commands in"
        developer -> hrkg.validation "Runs offline SHACL checks with"
        developer -> hrkg.store "Explores the graph through the built-in Oxigraph UI in"

        local = deploymentEnvironment "Local development" {
            workstation = deploymentNode "Developer workstation" "Runs everything on loopback by default; pnpm dev:network exposes only the Vite UI to the network." "Linux, macOS, or Windows" {
                docker = deploymentNode "Docker Compose" "docker-compose.yml; pnpm store:up" "Docker" {
                    oxigraph = containerInstance hrkg.store
                    volume = infrastructureNode "oxigraph-data" "Keeps the store across restarts." "Docker named volume"
                    oxigraph -> volume "Persists to"
                }
                python = deploymentNode "Python environment" "uv sync; 127.0.0.1:8000" "Python 3.11+, uvicorn" {
                    api = containerInstance hrkg.web
                }
                vite = deploymentNode "Vite dev server" "pnpm dev; localhost:5173 (0.0.0.0 with pnpm dev:network); absent in the single-origin build" "Node 24, Vite 8" {
                    proxy = infrastructureNode "Dev proxy" "Forwards /api to the backend on :8000." "Vite server.proxy"
                }
                vite.proxy -> python.api "Forwards /api to" "HTTP"
            }
        }
    }

    views {
        systemContext hrkg "system-context" "Enterprise HR Knowledge Graph — system context." {
            include *
            autolayout lr
        }

        container hrkg "containers" "Enterprise HR Knowledge Graph — containers." {
            include *
            autolayout lr
        }

        component hrkg.pipeline "pipeline-components" "Data Pipeline — components." {
            include *
            autolayout lr
        }

        component hrkg.web "web-components" "HR Web Application — components." {
            include *
            autolayout lr
        }

        component hrkg.queries "queries-components" "SPARQL Query Library — components." {
            include *
            autolayout lr
        }

        component hrkg.validation "validation-components" "SHACL Validation — components." {
            include *
            autolayout lr
        }

        dynamic hrkg.web "entity-request" "Entity page: entity detail, neighbourhood graph, and contextual CQ insight." {
            hrkg.web.frontend -> hrkg.web.api "GET /api/entity?iri=..."
            hrkg.web.api -> hrkg.web.entityReads "entity_detail(store, iri)"
            hrkg.web.entityReads -> hrkg.web.storeClient "select() six times: node, unit, reporting, employments, skills, projects"
            hrkg.web.storeClient -> hrkg.store "POST /query"
            hrkg.web.frontend -> hrkg.web.api "GET /api/neighbourhood?iri=... (sent by the graph component)"
            hrkg.web.api -> hrkg.web.entityReads "neighbourhood(store, iri)"
            hrkg.web.entityReads -> hrkg.web.storeClient "select() twice: node check, neighbours"
            hrkg.web.storeClient -> hrkg.store "POST /query"
            hrkg.web.frontend -> hrkg.web.api "GET /api/cq/{name}?<params> (CQ2, CQ4, or CQ5 insight)"
            hrkg.web.api -> hrkg.web.console "catalogue.run(store, name, params)"
            hrkg.web.console -> hrkg.web.storeClient "select() with the bound query"
            hrkg.web.storeClient -> hrkg.store "POST /query"
            autolayout lr
        }

        dynamic hrkg.web "quality-request" "Data-quality page: the report is cached for 60 s per demo flag; a cache miss re-validates the whole graph." {
            hrkg.web.frontend -> hrkg.web.api "GET /api/quality?demo=false"
            hrkg.web.api -> hrkg.web.storeClient "fetch_graph()"
            hrkg.web.storeClient -> hrkg.store "GET /store?default (Turtle)"
            hrkg.web.api -> hrkg.validation "validate_graph(graph, demo)"
            autolayout lr
        }

        deployment hrkg "Local development" "local-development" "Local development: three processes; the API and store stay on loopback, and pnpm dev:network exposes only the Vite dev server." {
            include *
            autolayout lr
        }

        styles {
            element "Person" {
                shape person
                background #08427b
                color #ffffff
            }

            element "Software System" {
                background #1168bd
                color #ffffff
            }

            element "External System" {
                background #8c8c8c
                color #ffffff
            }

            element "Container" {
                background #438dd5
                color #ffffff
            }

            element "Database" {
                shape cylinder
                background #2e6da4
                color #ffffff
            }

            element "Schema" {
                shape folder
                background #5a8f7b
                color #ffffff
            }

            element "Component" {
                background #85bbf0
                color #000000
            }

            element "Planned" {
                border dashed
                opacity 70
            }

            relationship "Relationship" {
                color #707070
            }
        }
    }
}
