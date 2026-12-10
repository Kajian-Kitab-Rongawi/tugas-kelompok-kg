// C4 model for the Enterprise HR Knowledge Graph course project.
// Generative AI assisted in drafting this model from the project specs; the project team reviews it.
// Validate: structurizr-cli validate -workspace docs/architecture.dsl
// Export:   structurizr-cli export -workspace docs/architecture.dsl -format mermaid -output docs/c4

workspace "Enterprise HR Knowledge Graph" "C4 model of the HR knowledge graph: ontology, data pipeline, Oxigraph store, CQ queries, SHACL validation, and the React web application with a FastAPI backend." {
    !identifiers hierarchical

    model {
        hrAnalyst = person "HR Analyst" "Asks competency questions about reporting lines, experience, shared history, and succession candidates."
        dataSteward = person "HR Data Steward" "Checks the graph for data-quality problems and decides how to resolve them."
        developer = person "Developer" "Builds and runs the pipeline, the query library, and the validation module."

        wikidata = softwareSystem "Wikidata" "Open public knowledge graph, CC0 1.0. The employment snapshot is queried on demand through the Wikidata Query Service; Skill enrichment is a later, cached lookup." {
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
                catalogue = component "Query Catalogue" "One .rq file per competency question, each with documented parameters, stable result columns, and example values that run in a console." "SPARQL 1.1"
                binder = component "Parameter Binder" "load_query and bind_query rewrite the single VALUES block with typed parameters and reject unknown or missing required names." "Python, rdflib"

                binder -> catalogue "Binds parameters into the saved queries in"
                catalogue -> ontology "Uses the terms and modelling conventions of"
            }

            validation = container "SHACL Validation" "Checks the graph against ten data-quality shapes and returns a stable JSON report for the UI." "Python, pySHACL 0.40.2" {
                shapes = component "Shape Catalogue" "Ten SHACL node shapes covering dates, company and ownership, reporting, project leads, key positions, labels, and a single current position." "SHACL, Turtle"
                engine = component "Validation Engine" "Runs pySHACL with inference=none, maps results to catalogue shapes, sorts them, and exposes validate_graph plus a CLI." "Python, pySHACL"

                engine -> shapes "Validates graph data against"
                shapes -> ontology "Constrains the terms declared in"
            }

            enrichment = container "Skill Enrichment (planned)" "Links hr:Skill instances to Wikidata IRIs and selected attributes from a committed offline cache; the network is used only by an explicit refresh command." "Python, HTTP" {
                tags "Planned"
                enrichment -> wikidata "Resolves Skill IRIs from" "committed cache; explicit refresh only"
                enrichment -> store "Adds external Skill links to"
            }

            web = container "HR Web Application" "Entity search and entity view with career timeline, skills, reporting chain, and neighbourhood graph; a read-only SPARQL console with the six CQ queries; and a data-quality page." "FastAPI, React 19, Vite 8, TypeScript" {
                backend = component "FastAPI Backend" "Owns every SPARQL and SHACL call, validates IRI parameters, and exposes eight endpoints under /api; serves the built UI on one origin." "Python, FastAPI, uvicorn"
                frontend = component "React Application" "Hash-routed single page with four pages and a deterministic SVG neighbourhood graph; no router, no force layout, no CDN." "React 19, TypeScript, Vite"

                frontend -> backend "Calls /api through" "JSON over HTTP"
                backend -> store "Executes SPARQL 1.1 queries against" "HTTP"
                backend -> queries "Loads and parameterises saved CQ queries from"
                backend -> validation "Requests a data-quality report from"
            }
        }

        hrAnalyst -> hrkg.web "Searches people and reads career timelines in"
        dataSteward -> hrkg.web "Reviews data-quality findings in"
        developer -> hrkg.pipeline "Runs the fetch, build, and load commands in"
        developer -> hrkg.validation "Runs offline SHACL checks with"
        developer -> hrkg.store "Explores the graph through the built-in Oxigraph UI in"
    }

    views {
        systemLandscape "system-landscape" "Enterprise HR Knowledge Graph — system landscape." {
            include *
            autolayout lr
        }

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
