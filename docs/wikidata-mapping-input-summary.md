# Input summary for Wikidata mapping

> **Historical inventory (2026-12-07):** Prepared before the Wikidata revision; it describes the retired Kaggle/Egypt model. See the [data-pipeline guide](data-pipeline.md), [ontology guide](ontology.md), and [SPEC-data-pipeline](../specs/SPEC-data-pipeline.md) for the current source and model.

Read-only inventory of the current model, shapes, spec, queries, and loader, prepared so each
item can be mapped directly against Wikidata properties (P6634, P4264, P108, P39, P580, P582, ...).
Sources: `ontology/hr.ttl`, `shapes/hr-shapes.ttl`, `specs/SPEC-data-pipeline.md`,
`queries/*.rq`, `pipeline/build_graph.py`. No files outside this one were modified.

Namespace: `hr: = https://example.org/hr#`

---

## 1. Ontology (`ontology/hr.ttl`)

### Classes (7)

| Class | Label | Comment / role |
|---|---|---|
| `hr:Employee` | Employee | Person node; roots `reportsTo`, `belongsTo`, `hasEmployment`, `collaboratedOn`, `hasSkill`. |
| `hr:OrgUnit` | Organisational unit | Department; target of `belongsTo`. |
| `hr:Company` | Company | Employer appearing inside an `hr:Employment`. |
| `hr:Employment` | Employment | Reified (agent, timeframe) pair: one period of work by an Employee at a Company. Duration is derived, never stored. |
| `hr:Position` | Position | Role that can be `isKeyPosition` and `requiresSkill`. |
| `hr:Project` | Project | Has `hasLead` and `collaboratedOn` participants. |
| `hr:Skill` | Skill | Held by employees, required by positions. |

No subclass axioms, no disjointness, no cardinality OWL restrictions — all cardinality lives in SHACL.

### Object properties (10)

| Property | Domain | Range | Notes |
|---|---|---|---|
| `hr:reportsTo` | `hr:Employee` | `hr:Employee` | `owl:FunctionalProperty`; transitive used via `reportsTo+` in queries, not asserted. |
| `hr:belongsTo` | `hr:Employee` | `hr:OrgUnit` | |
| `hr:hasEmployment` | `hr:Employee` | `hr:Employment` | Entity-role indirection for WORKED_AT. |
| `hr:atCompany` | `hr:Employment` | `hr:Company` | |
| `hr:hasPosition` | `hr:Employment` | `hr:Position` | Max 1 per Employment (SHACL). |
| `hr:collaboratedOn` | `hr:Employee` | `hr:Project` | |
| `hr:hasLead` | `hr:Project` | `hr:Employee` | Lead must also `collaboratedOn` the project. |
| `hr:hasSkill` | `hr:Employee` | `hr:Skill` | |
| `hr:requiresSkill` | `hr:Position` | `hr:Skill` | |

### Datatype properties (5)

| Property | Domain | Range | Notes |
|---|---|---|---|
| `hr:jobTitle` | `hr:Employment` | `xsd:string` | Max 1 per Employment. |
| `hr:startDate` | `hr:Employment` | `xsd:date` | Required, exactly 1. |
| `hr:endDate` | `hr:Employment` | `xsd:date` | Optional, max 1; absent = ongoing. |
| `hr:isManagerial` | `hr:Employment` | `xsd:boolean` | Max 1. |
| `hr:isKeyPosition` | `hr:Position` | `xsd:boolean` | Max 1. |

Notable: no `rdfs:label` declaration in the schema (used ad hoc), no inverse properties declared,
no company name/industry/location properties, no employee identifier literal (IRI carries identity).

---

## 2. SHACL shapes (`shapes/hr-shapes.ttl`)

Validator: pySHACL, `inference="none"` (no reasoner).

### Required properties (`sh:minCount >= 1`)

| Shape | Target | Path | Constraint |
|---|---|---|---|
| `EmploymentDatesShape` | `hr:Employment` | `hr:startDate` | `minCount 1`, `maxCount 1`, `xsd:date` |
| `EmploymentCompanyShape` | `hr:Employment` | `hr:atCompany` | `minCount 1`, `maxCount 1`, `sh:class hr:Company` |
| `EmploymentOwnerShape` | `hr:Employment` | inverse of `hr:hasEmployment` | `minCount 1`, `maxCount 1` |
| `LabelShape` | Employee, Company, Project, Position, Skill, OrgUnit | `rdfs:label` | `minCount 1`, `maxCount 1` |

That is the entire required-property set: **start date, employer, owning employee, label.** No
shape requires `reportsTo`, `belongsTo`, `jobTitle`, `hasPosition`, `hasSkill`, `requiresSkill`,
`collaboratedOn`, or `hasLead`.

### Other constraints

| Shape | Kind | Constraint |
|---|---|---|
| `EmploymentDatesShape` | core | `endDate` `maxCount 1`, `xsd:date`; `startDate sh:lessThanOrEquals hr:endDate` (inclusive: equal dates valid). |
| `EmploymentFlagsShape` | core | `jobTitle` `maxCount 1` + `xsd:string`; `isManagerial` `maxCount 1` + `xsd:boolean`; `hasPosition` `maxCount 1` + `sh:class hr:Position`. None required. |
| `ReportsToShape` | core | `reportsTo` `maxCount 1`, `sh:class hr:Employee`. Optional link. |
| `NoReportingCycleShape` | SPARQL | Fails if `$this hr:reportsTo ?v` and `?v hr:reportsTo* $this`. |
| `ProjectLeadShape` | SPARQL | Any `hr:hasLead` value must also have `hr:collaboratedOn` the project. |
| `KeyPositionShape` | core + SPARQL | `isKeyPosition` `maxCount 1` + `xsd:boolean`; a `true` key position must have >= 1 `hr:requiresSkill`. |
| `SingleCurrentPositionShape` | SPARQL, **`sh:Warning`** | Employee should have at most one Employment with `hasPosition` and no `endDate`. Only non-fatal shape. |

No `sh:or`, `sh:in`, `sh:pattern`, `sh:nodeKind`, or `sh:closed` anywhere. Cycle and
"key position needs a skill" rules are SPARQL shapes, so they cannot be expressed as plain
Wikidata constraint templates.

---

## 3. Data pipeline spec (`specs/SPEC-data-pipeline.md`)

Status: **Approved**. Module `data-pipeline`, depends on `ontology`.

### Source and constraints

- Dataset: **Egypt E-Commerce Simulation Dataset** (Osama Hegazy, Kaggle), licensed **CC BY-SA 4.0**
  (CC BY-SA obligations apply to adapted output before commit/redistribution — project approval required).
- **Only** the `Employees` table is read (`Egypt/Employees.csv`). Customers, Orders, Products,
  Payments, Suppliers are explicitly out of scope.
- Manual download only; file stays local in git-ignored `Egypt/`. **No Kaggle API, no network
  at build or test time.**
- Local file facts: US-ASCII, **semicolon-delimited**, exact header
  `employee_id;full_name;department;job_title;salary;hire_date;manager_id;city;is_acActiveive`
  (note the doubled typo `is_acActiveive`, which differs from Kaggle's documented `is_active`;
  the local spelling is authoritative).
- `hire_date` is `DD/MM/YYYY`. Status values are exactly `Active` / `Not_Active`. Empty
  `manager_id` = no manager.
- **Allowlisted fields only:** `employee_id`, `full_name`, `department`, `job_title`, `manager_id`,
  `hire_date`, `is_acActiveive`. `salary` and `city` must not be ingested (tests assert absence).

### Field-to-RDF mapping

| Source field | RDF mapping |
|---|---|
| `employee_id` | Stable Employee IRI (no literal emitted) |
| `full_name` | `rdfs:label` on Employee |
| `department` | `hr:OrgUnit` + label, linked via `hr:belongsTo`; trim + case-normalize before dedupe |
| `manager_id` | direct `hr:reportsTo`; no materialized inverse/indirect edges |
| `job_title` | `hr:jobTitle` on current Employment + label of its `hr:Position` (`hr:hasPosition`) |
| `hire_date` | `hr:startDate` on current Employment |
| `is_acActiveive` | `Active` → current Employment with no `endDate`; `Not_Active` → no source-backed current Employment and **no invented termination date** |

### Volume / content requirements

- One row per employee; **all** employees kept (active and inactive) so manager links resolve.
- Exactly **one** `hr:Company` for the simulated organisation, English label `Example Organization`.
- Synthetic enrichment generates: prior Employments at external companies, **>= 1 managerial**
  Employment, Projects, Skills and their relations. Demonstrative only, **fixed seed**, byte-identical
  output for identical input.
- Graph must exhibit: a 3-level reporting chain, dated external Employment, shared Project
  participation, overlapping Employment, ongoing Employment without `endDate`, a Project whose
  `hr:hasLead` also collaborates, and a key Position with a required Skill + qualified candidate.
- No spec-given row/triple counts: "volume" is bounded only by the Kaggle table size plus the
  seeded synthetic set. Derived durations and transitive edges are forbidden in stored data.

### Tech and I/O

- Python 3.11+, `rdflib==7.6.0`, `pytest==9.2.0`, stdlib only otherwise; **no new dependencies**.
- Oxigraph 0.5.13 via Docker Compose, pinned tag, `127.0.0.1:7878` only, Turtle output in `data/generated/hr.ttl`.
- Loader does HTTP `PUT` to `/store?default` (replace, never append).
- Validation before emit: required columns, unique non-empty IDs, non-empty name/department/job_title,
  valid dates, valid statuses, resolvable manager IDs, acyclic reporting graph. Failures name row+field.
- Tests offline, no Docker/Oxigraph/Kaggle/network, hand-authored fictional CSV only.

---

## 4. Query dependencies (`queries/*.rq`)

All queries use only `hr:` and `rdfs:label`. None reference `rdf:type` or any class IRI — every
join is via property paths from bound IRIs.

### `cq1_reports_to.rq` — who reports to a manager (direct or indirect)

| Element | Use |
|---|---|
| `hr:reportsTo` | `+` (ancestor walk) and direct (to get the employee's own manager) |
| `rdfs:label` | employee label |
| Classes | none |

Param `?manager`; flags direct vs indirect with `BIND(?directManager = ?manager)`. Requires a
functional single manager per employee.

### `cq2_company_experience.rq` — experience at a company

| Element | Use |
|---|---|
| `hr:hasEmployment` | employee → Employment |
| `hr:atCompany` | Employment → Company |
| `hr:startDate` | required on every joined Employment |
| `hr:endDate` | OPTIONAL (ongoing = use `?asOf`/today) |
| `hr:jobTitle` | OPTIONAL, read as employment title; also `CONTAINS(LCASE(...))` role filter |
| `rdfs:label` | employee and company labels |
| Classes | none |

Computes whole months by arithmetic on `YEAR/MONTH/DAY` of `xsd:date` values; `?asOf` defaults to
`SUBSTR(STR(NOW()),1,10)` cast to `xsd:date`. Aggregates with `SUM`/`GROUP_CONCAT`/`HAVING`.

### `cq3_reporting_path.rq` — how X and Y connect

| Element | Use |
|---|---|
| `hr:reportsTo` | `*` and `+` paths, lowest-common-manager selection via `FILTER NOT EXISTS` |
| `rdfs:label` | common manager and each member |
| Classes | none |

Distance = `COUNT(DISTINCT ?step)`; `?side` from `BIND`/`UNION`. Depends on `reportsTo*` being finite
(i.e. acyclic — enforced by SHACL).

### `cq3_shared_projects.rq` — projects X and Y both joined

| Element | Use |
|---|---|
| `hr:collaboratedOn` | twice, one per employee |
| `hr:hasLead` | OPTIONAL, then `rdfs:label` on the lead |
| `rdfs:label` | project and lead labels |
| Classes | none |

Relies on the convention that a lead also has `collaboratedOn`.

### `cq4_overlapping_employment.rq` — overlapping work history

| Element | Use |
|---|---|
| `hr:hasEmployment` | twice (self and other) |
| `hr:atCompany` | shared company join |
| `hr:startDate` | required, both sides |
| `hr:endDate` | OPTIONAL, both sides, defaulted to `?asOfDate` |
| `rdfs:label` | other employee, company |
| Classes | none |

Interval overlap via `?myStart <= ?theirEnd && ?theirStart <= ?myEnd` (inclusive); months by
calendar arithmetic. Parameterized by `?employee` (and optional `?other` → also serves CQ3 overlap).

### `cq5_succession_candidates.rq` — internal candidates for a key position

| Element | Use |
|---|---|
| `hr:isKeyPosition` | `true` literal guard on `?position` |
| `hr:hasEmployment` | candidate's current Employment; holder's Employment; managerial Employments |
| `hr:hasPosition` | current position; the key position itself; holder detection |
| `hr:endDate` | `FILTER NOT EXISTS` for "current" (3 sites); OPTIONAL for managerial span |
| `hr:requiresSkill` | required-skill count subquery and matched-skill count subquery |
| `hr:hasSkill` | skill join for `?matchedSkills` |
| `hr:hasLead` | OPTIONAL led-project count (inverse: project → candidate) |
| `hr:collaboratedOn` | OPTIONAL joined-project count |
| `hr:reportsTo` | `+` path for `?inHolderChain` |
| `hr:isManagerial` | `true` guard for managerial months |
| `hr:startDate` | required for managerial months |
| `rdfs:label` | candidate label |
| Classes | none |

Ranking order: `matchedSkills`, `managerialMonths`, `ledProjects`, `inHolderChain` (all DESC), then
label. No weighted score. Uses `EXISTS` in `BIND`, subqueries, `COALESCE`, and `HAVING(BOUND(...))`.

### Cross-query property frequency

| Property | CQ1 | CQ2 | CQ3-path | CQ3-proj | CQ4 | CQ5 |
|---|---|---|---|---|---|---|
| `hr:reportsTo` | ✅ | | ✅ | | | ✅ |
| `hr:hasEmployment` | | ✅ | | | ✅ | ✅ |
| `hr:atCompany` | | ✅ | | | ✅ | |
| `hr:hasPosition` | | | | | | ✅ |
| `hr:startDate` | | ✅ | | | ✅ | ✅ |
| `hr:endDate` | | ✅ | | | ✅ | ✅ |
| `hr:jobTitle` | | ✅ | | | | |
| `hr:collaboratedOn` | | | | ✅ | | ✅ |
| `hr:hasLead` | | | | ✅ | | ✅ |
| `hr:hasSkill` | | | | | | ✅ |
| `hr:requiresSkill` | | | | | | ✅ |
| `hr:isManagerial` | | | | | | ✅ |
| `hr:isKeyPosition` | | | | | | ✅ |
| `rdfs:label` | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| `hr:belongsTo` | | | | | | |
| `hr:OrgUnit` usage | none in queries — `hr:belongsTo` / `hr:OrgUnit` are never queried |

---

## 5. `pipeline/build_graph.py`

**Current state: CSV ingest/validation only (105 lines). No RDF construction, no `rdflib` import,
no CLI entry point, no synthetic enrichment yet** — i.e. only the first slice of the spec's
"build_graph.py → CSV validation, RDF graph construction, synthetic enrichment" is implemented.

### Input format

- Path passed explicitly; opened `encoding="ascii"`, `newline=""`, `csv.DictReader(delimiter=";")`.
- Required header fields, in this order: `employee_id, full_name, department, job_title, hire_date,
  manager_id, is_acActiveive`.
- Extra columns are tolerated; only these 7 are read. `salary` and `city` are ignored, matching the spec.

### Validation performed (`read_employee_csv`)

1. Header present, no duplicate column names, all 7 required fields present.
2. No row with more values than headers (`None` key in the dict row).
3. Every required field present in every row.
4. `employee_id` non-empty and unique.
5. `full_name`, `department`, `job_title` non-empty after strip.
6. `hire_date` parses with `strptime(..., "%d/%m/%Y")` and round-trips exactly to the same string
   (rejects `1/2/2020`, i.e. requires zero-padded `DD/MM/YYYY`).
7. Status in `{"Active", "Not_Active"}` exactly (case-sensitive).
8. Non-empty `manager_id` must resolve to a known employee.
9. Reporting graph must be acyclic (iterative walk with a per-path set and a global `checked` set).
10. Errors are `ValueError` with `row N, field 'x': message` (row numbers start at 2, header = row 1).

### Hardcoded assumptions about the Egypt dataset — the mapping risks

| # | Assumption | Where |
|---|---|---|
| 1 | Semicolon delimiter | `DictReader(delimiter=";")` |
| 2 | ASCII-only file | `encoding="ascii"` |
| 3 | Header typo `is_acActiveive` is exact and mandatory | `REQUIRED_FIELDS` |
| 4 | Hire dates are strictly zero-padded `DD/MM/YYYY` | `strptime` + round-trip check |
| 5 | Status vocabulary is exactly `Active` / `Not_Active` | `VALID_STATUSES` |
| 6 | Manager references are self-contained within the file (no external/unknown managers) | manager resolution loop |
| 7 | Exactly one row per employee, ID is the sole identity key | duplicate-ID check |
| 8 | Employee tree is rooted and acyclic within the file | cycle detection |
| 9 | Department/job title are always present (never empty) | non-empty check |
| 10 | No company name, no currency, no dates beyond `hire_date`; one organisation is implied | spec, not code |

Non-assumptions worth noting: the reader does **not** hardcode a row count, a filename, or the
`Example Organization` label; `--employees`/`--output` flags from the spec's command line are not
implemented yet, and no `if __name__ == "__main__"` block exists.

---

## 6. Wikidata mapping surface (what needs a decision)

Property/entity shape the current model actually needs, per node:

- **Employee** → wikidata person (label; `P108` employer via `Employment`; `P39` position held;
  `P580`/`P582` qualifiers for dates; `P6634` LinkedIn-style external ID vs. `employee_id` role;
  `P4264` if used for a manager/chief relationship).
- **Company** → organization entity (`P108` target); one synthetic organization today.
- **Employment** → Wikidata has no first-class node: it is `P108` with `P580`/`P582` qualifiers,
  optionally `P39` + qualifiers. The ontology's reified `hr:Employment` with `hasPosition`/`jobTitle`/
  `isManagerial` has **no direct Wikidata equivalent**; `hr:isManagerial` has none at all.
- **Position** → `P39` (position held) value, but `hr:Position` is a class of reusable role nodes
  with `requiresSkill`/`isKeyPosition`, which Wikidata models as position/occupation items.
- **Skill** → no property in the listed set; Wikidata would use `P106`/competence items.
- **Project** → no listed equivalent; `hr:collaboratedOn`/`hr:hasLead` would be `P800`-style
  notable-work or project-membership relations.
- **`hr:reportsTo`** → closest listed candidate is `P4264` (or `P1037`-style director/manager),
  and it is `owl:FunctionalProperty` + SHACL `maxCount 1` here, which Wikidata does **not** guarantee.
- **`hr:belongsTo` / `hr:OrgUnit`** → no listed Wikidata property; unused by every query.
- **Dates** → `xsd:date` `P580`/`P582`, with the ontology's "absent `endDate` = ongoing" convention
  needing a stated equivalent (no `P582`, vs. Wikidata's open-ended convention).

Gaps to resolve before a mapping is claimed complete: `isManagerial`, `isKeyPosition`,
`requiresSkill`, `collaboratedOn`, `hasLead`, `belongsTo`, and company-name/label sourcing have
no counterpart in the requested property set.
