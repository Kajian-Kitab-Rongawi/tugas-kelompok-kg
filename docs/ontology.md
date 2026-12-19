# Ontology

Project navigation: [README](../README.md) · [Agent instructions](../AGENTS.md) · [Capability map](../specs/CAPABILITY-MAP.md) · [Approved data-pipeline spec](../specs/SPEC-data-pipeline.md)

The schema in [`ontology/hr.ttl`](../ontology/hr.ttl) defines the terms used by the HR knowledge graph. The approved [`ontology spec`](../specs/SPEC-ontology.md) is authoritative; the CQ table below maps its inventory to the fixture in [`ontology/examples/sample.ttl`](../ontology/examples/sample.ttl).

## Schema

Seven classes and fourteen properties, all in the `hr:` namespace. Arrows are object properties and point from the domain to the range. Datatype properties sit inside the class that is their domain.

```mermaid
classDiagram
  direction LR
  class Employee
  class OrgUnit
  class Company
  class Employment {
    jobTitle : string
    startDate : date
    endDate : date
    isManagerial : boolean
  }
  class Position {
    isKeyPosition : boolean
  }
  class Project
  class Skill

  Employee --> Employee : reportsTo (functional)
  Employee --> OrgUnit : belongsTo
  Employee --> Employment : hasEmployment
  Employment --> Company : atCompany
  Employment --> Position : hasPosition
  Employee --> Project : collaboratedOn
  Project --> Employee : hasLead
  Employee --> Skill : hasSkill
  Position --> Skill : requiresSkill
```

`hr:endDate` is optional, and its absence means the Employment is current. The [validation guide](validation.md) lists the shapes that constrain these terms further, such as exactly one `hr:atCompany` per Employment.

## CQ-to-term coverage

| CQ | Schema terms | Fixture example |
|---|---|---|
| CQ1 | `hr:Employee`, `hr:reportsTo` | Three-level chain: Casey → Blake → Alex. |
| CQ2 | `hr:Employee`, `hr:Employment`, `hr:Company`, `hr:hasEmployment`, `hr:atCompany`, `hr:jobTitle`, `hr:startDate`, `hr:endDate` | Dated Acme Systems employment periods with job titles. |
| CQ3 | `hr:Employee`, `hr:Employment`, `hr:Company`, `hr:Project`, `hr:reportsTo`, `hr:hasEmployment`, `hr:atCompany`, `hr:collaboratedOn`, `hr:startDate`, `hr:endDate` | Reporting links and shared Project Atlas participation; work-history dates are represented on Employment. |
| CQ4 | `hr:Employee`, `hr:Employment`, `hr:Company`, `hr:hasEmployment`, `hr:atCompany`, `hr:startDate`, `hr:endDate` | Blake and Casey have overlapping Acme Systems employment; current employment omits `hr:endDate`. |
| CQ5 | `hr:Employee`, `hr:Employment`, `hr:Position`, `hr:Project`, `hr:Skill`, `hr:reportsTo`, `hr:hasEmployment`, `hr:hasPosition`, `hr:collaboratedOn`, `hr:hasLead`, `hr:hasSkill`, `hr:requiresSkill`, `hr:isManagerial`, `hr:isKeyPosition` | Engineering Manager is a key position requiring Data Engineering; Blake has the skill, a managerial employment, and leads Project Atlas as a collaborator. |

`hr:OrgUnit` and `hr:belongsTo` are retained without a CQ under approved decision 3 in the spec. The fixture uses both so no schema term is orphaned.

## Alignment to public vocabularies

Seven terms are linked to [FOAF](http://xmlns.com/foaf/spec/) and the [W3C Organization Ontology](https://www.w3.org/TR/vocab-org/) (ORG), so the schema visibly reuses standard vocabularies instead of inventing everything ([Decision 7](../specs/SPEC-ontology.md#alignment-to-public-vocabularies-decision-7-2026-12-19)).

| `hr:` term | Aligned with |
|---|---|
| `hr:Employee` | `rdfs:subClassOf foaf:Person` |
| `hr:Company` | `rdfs:subClassOf org:Organization` |
| `hr:OrgUnit` | `rdfs:subClassOf org:OrganizationalUnit` |
| `hr:Position` | `rdfs:subClassOf org:Post` |
| `hr:Project` | `rdfs:subClassOf foaf:Project` |
| `hr:reportsTo` | `rdfs:subPropertyOf org:reportsTo` |
| `hr:belongsTo` | `rdfs:subPropertyOf org:memberOf` |

These are subclass and subproperty links only: the `hr:` terms are narrower than the standard ones, not equivalent. FOAF and ORG are referenced by IRI, not imported, and no reasoner runs, so queries, shapes, and the pipeline still use only `hr:` terms and the CQ coverage above is unchanged. `hr:Employment` is not aligned with `org:Membership` because their structure differs, and `hr:Skill` has no FOAF or ORG counterpart. [`tests/ontology/test_alignment.py`](../tests/ontology/test_alignment.py) pins exactly these seven links.

## Modelling conventions

1. **Reified work history:** `hr:hasEmployment` links an Employee to an Employment period, and `hr:atCompany` links that period to a Company. No direct `WORKED_AT` edge is stored.
2. **Ongoing employment:** absence of `hr:endDate` means the Employment period is current.
3. **Derived duration:** experience is computed from `hr:startDate` and optional `hr:endDate`; duration is not stored.
4. **Reporting hierarchy:** `hr:reportsTo` records only the direct manager (at most one). Indirect reporting uses `hr:reportsTo+`; no inverse is materialised.
5. **Current position:** an Employment at the organisation's own Company with no `hr:endDate` carries `hr:hasPosition`.
6. **Project lead invariant:** a Project's `hr:hasLead` Employee must also have `hr:collaboratedOn` for that Project.
7. **No reasoner:** `rdfs:domain`, `rdfs:range`, and the FOAF/ORG alignments document the schema and are checked directly by tests; they are not used for inference.

Generative AI assisted in drafting this document and the ontology artifacts from the approved spec and plan, and drafted the 2026-12-19 alignment section.
