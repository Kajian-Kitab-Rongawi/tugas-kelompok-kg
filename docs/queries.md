# Queries

Project navigation: [README](../README.md) · [Agent instructions](../AGENTS.md) · [Capability map](../specs/CAPABILITY-MAP.md) · [Queries spec](../specs/SPEC-queries.md) · [Ontology guide](ontology.md)

The [`queries/`](../queries/) folder holds the SPARQL 1.1 files for the competency questions (CQs): six named queries covering CQ1-CQ5, with CQ3 split across two files. The [queries spec](../specs/SPEC-queries.md) is authoritative; this page is the reference for running the queries and reading their results.

## Catalogue

| File | Question | Parameters | Result columns |
|---|---|---|---|
| [`cq1_reports_to.rq`](../queries/cq1_reports_to.rq) | CQ1: Who reports directly or indirectly to manager M? | `?manager` | `?employee ?employeeLabel ?directManager ?isDirect` |
| [`cq2_company_experience.rq`](../queries/cq2_company_experience.rq) | CQ2: Who has worked at company Y for at least N years, or in role R? | `?company`, optional `?minYears`, `?role`, `?asOf` | `?employee ?employeeLabel ?company ?companyLabel ?totalMonths ?jobTitles` |
| [`cq3_reporting_path.rq`](../queries/cq3_reporting_path.rq) | CQ3: How are X and Y connected through the hierarchy? | `?employeeX`, `?employeeY` | `?commonManager ?commonManagerLabel ?member ?memberLabel ?side ?distance` |
| [`cq3_shared_projects.rq`](../queries/cq3_shared_projects.rq) | CQ3: Which projects have X and Y both worked on? | `?employeeX`, `?employeeY` | `?project ?projectLabel ?leadLabel` |
| [`cq4_overlapping_employment.rq`](../queries/cq4_overlapping_employment.rq) | CQ4: Whose work history overlaps with X at the same company? Also CQ3's work-history part, with `?other` = Y. | `?employee`, optional `?other`, `?asOf` | `?employment ?otherEmployment ?other ?otherLabel ?company ?companyLabel ?overlapStart ?overlapEnd ?overlapMonths` |
| [`cq5_succession_candidates.rq`](../queries/cq5_succession_candidates.rq) | CQ5: Who are the internal succession candidates for key position P? | `?position`, optional `?asOf` | `?candidate ?candidateLabel ?matchedSkills ?requiredSkills ?managerialMonths ?ledProjects ?projects ?inHolderChain` |

CQ3 is split in three because SPARQL property paths can test whether a path exists but cannot return it. A path that mixes relation types (for example X → shared project → Z → reports to → Y) needs a graph search; it is deferred to a future `relationship-discovery` module (see the capability map).

## Parameters

Each file declares its parameters in one `VALUES` line directly after a `# @params` comment:

```sparql
  # @params
  VALUES (?company ?minYears ?role ?asOf) { (hr:acmeSystems UNDEF UNDEF UNDEF) }
```

- **In a SPARQL console** (the web app's `#/console`, Oxigraph's UI, or any other), edit the values on that line and run. `UNDEF` leaves an optional parameter unset. The example values refer to the test fixture, so they return no rows on the pipeline graph until you replace them with real IRIs; the web app's saved-query picker prefills IRIs that do match the loaded graph.
- **From Python**, bind the parameters with `bind_query`. Pass IRIs as `URIRef` and typed values such as dates as `Literal`; a plain `str` or `int` is wrapped in a `Literal` for you:

  ```python
  from datetime import date
  from rdflib import Literal, URIRef
  from queries import bind_query

  sparql = bind_query(
      "cq2_company_experience",
      company=URIRef("https://example.org/hr#acmeSystems"),
      minYears=4,
      role="engineer",
      asOf=Literal(date(2026, 1, 1)),
  )
  ```

  `bind_query` raises `ValueError` for an unknown parameter, a missing required parameter, or an invalid query name, and `TypeError` for an unsupported value type.

`?asOf` is the end date used for ongoing employment and defaults to today. Each query that uses dates turns it into `?asOfDate` right after the `# @params` line. Bind `?asOf` to get repeatable results.

## Definitions

- **Months** are whole completed months: 2017-01-01 to 2020-12-31 is 47 months, and 2015-05-01 to 2019-05-01 is 48.
- **CQ2 total experience** sums all of an employee's Employments at the company, including current employment. `?role` matches any job title at that company containing the text, ignoring case. It chooses employees, not periods, so the total still covers every period.
- **CQ4 overlap** treats periods as inclusive: a period that starts on another's last day overlaps for one day (0 months). Each row is one pair of Employment periods, identified by `?employment` and `?otherEmployment`.
- **CQ5 candidates** (approved 2026-12-15):
  - A **key position** has `hr:isKeyPosition true`.
  - A **candidate** has a current position, at least one skill the position requires, and does not hold the position now.
  - **Managerial experience** is the total months of `hr:isManagerial true` Employments at any company.
  - `?inHolderChain` is true when the candidate reports, directly or indirectly, to a current holder.
  - Candidates are ranked by matched skills, managerial months, projects led, and `?inHolderChain` (all descending), then by name. There is no weighted score.

## Example results

From the fictional test fixture [`tests/queries/fixtures/people.ttl`](../tests/queries/fixtures/people.ttl), with `?asOf` = 2026-01-01.

**CQ1**, `?manager` = `hr:frank`:

| `employee` | `employeeLabel` | `directManager` | `isDirect` |
|---|---|---|---|
| hr:gina | Gina Larsen | hr:frank | true |
| hr:hugo | Hugo Brandt | hr:gina | false |
| hr:ivan | Ivan Petrov | hr:frank | true |

**CQ2**, `?company` = `hr:acmeSystems`, `?minYears` = 4. Ivan's 52 months come from two separate periods; Gina (47 months) falls below the threshold.

| `employee` | `employeeLabel` | `companyLabel` | `totalMonths` | `jobTitles` |
|---|---|---|---|---|
| hr:ivan | Ivan Petrov | Acme Systems | 52 | Data Analyst; Data Engineer |
| hr:frank | Frank Osei | Acme Systems | 48 | Senior Software Engineer |
| hr:liam | Liam Novak | Acme Systems | 48 | Board Advisor |

**CQ3 reporting path**, `?employeeX` = `hr:hugo`, `?employeeY` = `hr:kai`. Both chains meet at Dana:

| `commonManagerLabel` | `memberLabel` | `side` | `distance` |
|---|---|---|---|
| Dana Reyes | Hugo Brandt | X | 0 |
| Dana Reyes | Gina Larsen | X | 1 |
| Dana Reyes | Frank Osei | X | 2 |
| Dana Reyes | Erin Walsh | X | 3 |
| Dana Reyes | Dana Reyes | X | 4 |
| Dana Reyes | Kai Moreno | Y | 0 |
| Dana Reyes | Jade Okafor | Y | 1 |
| Dana Reyes | Dana Reyes | Y | 2 |

**CQ3 shared projects**, same pair:

| `project` | `projectLabel` | `leadLabel` |
|---|---|---|
| hr:projectPhoenix | Project Phoenix | Frank Osei |

**CQ4**, `?employee` = `hr:gina`, `?other` = `hr:frank`. `?employment` and `?otherEmployment` (not shown) identify each pair of periods:

| `otherLabel` | `companyLabel` | `overlapStart` | `overlapEnd` | `overlapMonths` |
|---|---|---|---|---|
| Frank Osei | Acme Systems | 2017-01-01 | 2019-05-01 | 28 |
| Frank Osei | Example Organization | 2021-02-01 | 2026-01-01 | 59 |

**CQ5**, `?position` = `hr:headOfEngineering` (requires Data Engineering and Leadership; held by Erin):

| `candidateLabel` | `matchedSkills` | `requiredSkills` | `managerialMonths` | `ledProjects` | `projects` | `inHolderChain` |
|---|---|---|---|---|---|---|
| Frank Osei | 2 | 2 | 79 | 1 | 2 | true |
| Jade Okafor | 1 | 2 | 167 | 0 | 0 | false |
| Gina Larsen | 1 | 2 | 0 | 0 | 1 | true |
| Ivan Petrov | 1 | 2 | 0 | 0 | 1 | true |

## Testing

```sh
# Offline tests against the fixture (no Docker, Oxigraph, or network)
python -m pytest tests/queries -v

# Optional: also run every query against a local Oxigraph loaded by the data pipeline
HR_OXIGRAPH_ENDPOINT=http://localhost:7878/query python -m pytest tests/queries -v
```

The Oxigraph check is skipped unless `HR_OXIGRAPH_ENDPOINT` is set. It runs each file unmodified, then again with parameters found in the loaded graph, and expects at least one row from each. It is a manual step, not part of CI.

Generative AI assisted in drafting this document and the query files from the approved ontology and the approved queries spec.
