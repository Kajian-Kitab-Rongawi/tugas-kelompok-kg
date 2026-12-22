# SHACL validation

Project navigation: [README](../README.md) · [Agent instructions](../AGENTS.md) · [Capability map](../specs/CAPABILITY-MAP.md) · [SHACL validation spec](../specs/SPEC-shacl-validation.md) · [Query guide](queries.md)

The HR graph is checked for data-quality problems with SHACL shapes in [`shapes/hr-shapes.ttl`](../shapes/hr-shapes.ttl). The [SHACL validation spec](../specs/SPEC-shacl-validation.md) is authoritative; this page explains how to run the check and read its report.

Validation runs offline with pySHACL and no inference: no reasoner and no network access are used.

## Shapes

Each shape protects an assumption that the competency-question queries rely on. Violations make the graph non-conforming; the one Warning does not.

| Shape | Checks | Severity | Message shown to users | Protects |
|---|---|---|---|---|
| `EmploymentDatesShape` | One `hr:startDate`, at most one `hr:endDate`, both `xsd:date`, start not after end | Violation | An Employment's start date must not be after its end date. (plus messages for a missing or badly typed date) | CQ2, CQ4, CQ5 |
| `EmploymentCompanyShape` | Exactly one `hr:atCompany`, typed `hr:Company` | Violation | An Employment must be at exactly one Company. | CQ2, CQ4 |
| `EmploymentOwnerShape` | Exactly one Employee links to the Employment with `hr:hasEmployment` | Violation | An Employment must belong to exactly one employee. | CQ2, CQ4, CQ5 |
| `EmploymentFlagsShape` | At most one `hr:jobTitle` (text), `hr:isManagerial` (boolean), and `hr:hasPosition` (a Position) | Violation | One message per field, for example: An Employment can have at most one job title, written as text. | CQ2, CQ5 |
| `ReportsToShape` | At most one `hr:reportsTo`, pointing to an Employee | Violation | An employee can have only one direct manager, who must be an employee. | CQ1, CQ3 |
| `NoReportingCycleShape` | The employee is not in their own `hr:reportsTo` chain | Violation | An employee must not appear in their own reporting chain. | CQ1, CQ3 |
| `ProjectLeadShape` | A project's `hr:hasLead` also `hr:collaboratedOn` it | Violation | A project's lead must also be recorded as collaborating on that project. | CQ3, CQ5 |
| `KeyPositionShape` | At most one boolean `hr:isKeyPosition`; a key position requires at least one skill | Violation | A key position must require at least one skill, or it can have no succession candidates. | CQ5 |
| `LabelShape` | Employees, companies, projects, positions, skills, and organisational units have exactly one `rdfs:label` | Violation | Every employee, company, project, position, skill, and organisational unit needs exactly one name. | All CQs (results show labels) |
| `SingleCurrentPositionShape` | At most one ongoing Employment (no `hr:endDate`) carries `hr:hasPosition` | Warning | An employee should have at most one current Employment that carries a Position. | CQ5 |

Every shape targets instances by `rdf:type`, so the data must type its nodes explicitly (`hr:ann a hr:Employee`). The ontology example and the query fixture both conform with no results.

## Running it

From the repository root, after `uv sync` and `source .venv/bin/activate` (see the [packaging guide](packaging.md)):

```sh
# Validate a Turtle file (for example the pipeline output)
python -m validation data/generated/hr.ttl

# Add the demo violations in memory and save the JSON report
python -m validation data/generated/hr.ttl --demo --json data/reports/validation.json
```

The command prints a summary per shape and exits with:

| Exit code | Meaning |
|---|---|
| `0` | The graph conforms (Warnings allowed) |
| `1` | At least one Violation |
| `2` | The file is missing or is not valid Turtle |

Example, using the query fixture with the demo violations:

```text
$ python -m validation tests/queries/fixtures/people.ttl --demo
tests/queries/fixtures/people.ttl: does not conform (9 violations, 1 warnings)
  Violation EmploymentCompanyShape: 1
  Violation EmploymentDatesShape: 1
  ...
  Warning   SingleCurrentPositionShape: 1
```

`data/` is ignored by git, so reports written there stay local.

From Python (this is what the `web-app` backend calls):

```python
from rdflib import Graph
from validation import validate_graph

report = validate_graph(Graph().parse("data/generated/hr.ttl"), demo=False)
```

`validate_graph` never modifies the graph it receives. Calls within a process are serialized because rdflib's SPARQL parser is not thread-safe, so concurrent data-quality requests are safe.

## Report format

```json
{
  "conforms": false,
  "violationCount": 9,
  "warningCount": 1,
  "results": [
    {
      "shape": "https://example.org/hr/shapes#EmploymentDatesShape",
      "severity": "Violation",
      "focusNode": "https://example.org/hr#demoBadDates",
      "focusLabel": null,
      "path": "https://example.org/hr#startDate",
      "value": "2024-05-01",
      "message": "An Employment's start date must not be after its end date."
    }
  ]
}
```

| Field | Meaning |
|---|---|
| `conforms` | `false` only when there is at least one Violation |
| `violationCount`, `warningCount` | Number of results per severity |
| `shape` | The catalogue shape that found the problem |
| `severity` | `Violation` or `Warning` |
| `focusNode` | The node with the problem (an Employee, Employment, Project, and so on) |
| `focusLabel` | Its `rdfs:label`, or `null` (Employments have no label) |
| `path` | The property involved, or `null` for whole-node checks. A leading `^` means the property is read backwards: `^…#hasEmployment` means "the employee that has this Employment". |
| `value` | The offending value as text, or `null` when a value is missing. For whole-node checks it is the node involved, for example the manager in a reporting cycle. |
| `message` | A sentence for HR readers |

Results are sorted by severity (Violations first), then shape, focus node, path, and value, so the same graph always gives the same report. Changing this format requires updating the spec and the `web-app` module.

## Demo violations

[`shapes/demo-violations.ttl`](../shapes/demo-violations.ttl) is fictional data with `hr:demo…` IRIs and exactly one problem per shape, such as an Employment that ends before it starts, an employee who reports to themself, and an organisational unit without a name. It lets the data-quality page show every kind of problem even when the real graph is clean.

It is added only in memory with `--demo` or `demo=True`. Never copy these triples into the source CSV, `data/generated/hr.ttl`, or the Oxigraph default graph.

## Testing

```sh
python -m pytest tests/validation -v
```

The tests run offline and cover: the shapes file itself (catalogue, names and messages, only declared ontology terms, no imports); the two valid fixtures; one minimal broken graph per problem, each expected to trigger exactly one shape; the demo graph; the report format; concurrent validations from a cold process; and the command's exit codes. CI runs them on every pull request.

Generative AI assisted in drafting this document, the shapes, and the validation code from the approved SHACL validation spec.
