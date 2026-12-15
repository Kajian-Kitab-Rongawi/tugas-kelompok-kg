# Intent: Spec decisions and next-round scope

Status: **Confirmed — 2026-12-15** (interview with the repo owner).

## Statement of intent

- **Outcome:** Close the open spec decisions around existing behavior — approve `queries`/`shacl-validation`/`web-app` as implemented; add `enrichment` using `owl:sameAs` + `rdfs:comment` with Q1988917/Q179012/Q28865 and provenance in tracked docs only; add the CI frontend gate and 60 s demo-keyed quality cache.
- **Users:** Team reviewing the contracts; developers/analysts using skills and the quality page.
- **Why now:** Audit fixes are merged; these are the remaining governance and deferred-quality items.
- **Success:** Specs reflect the confirmed decisions; enrichment works offline and reports unmatched skills; CI catches frontend failures; repeated `/api/quality` calls within TTL skip re-validation.
- **Constraint:** Specs updated before code; no new dependencies; pipeline output unchanged; no new `hr:` terms.
- **Out of scope:** Web-app skill badge, ESCO, auth/CORS/security headers, query/SHACL semantic changes.

## Confirmed decisions

- **Queries / SHACL / web-app behavior:** keep exactly as implemented. CQ5 ranking as proposed, CQ2 includes current employment, own-company convention via `hr:hasPosition`, `SingleCurrentPositionShape` stays a Warning, overlap shape deferred, and the pipeline SHACL conformance test stays.
- **Enrichment vocabulary:** `owl:sameAs` on each `hr:Skill` to the Wikidata item, plus `rdfs:comment` from the cached description; no ontology revision.
- **Enrichment Q-IDs:** `Data Analysis` → Q1988917, `Project Management` → Q179012, `Python` → Q28865.
- **Enrichment provenance:** record the endpoint/licence once in tracked documentation; no per-row endpoint or query columns.
- **Web-app skill badge:** deferred to a later web-app delta.
- **CI:** add a Node 24 frontend job with frozen pnpm install, `pnpm typecheck`, and `pnpm build`.
- **Quality caching:** 60 s TTL cache keyed by `demo` for `/api/quality`.

## AI usage

Generative AI (Command Code) helped draft this intent from the interview; the repo owner confirmed it.
