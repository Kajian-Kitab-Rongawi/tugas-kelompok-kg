"""Validate, normalize, and build the HR graph from the Wikidata snapshot.

Step 2 of the pipeline: offline only. `read_wikidata_csv` enforces the
nine-column source contract, `normalize_rows` derives stable Q-ID fields,
normalized dates, deduplicated Employments, and the position election, and
`build_graph` emits ontology-conformant RDF with a deterministic synthetic layer.
"""

import argparse
import csv
import hashlib
import re
from datetime import date, datetime
from pathlib import Path

from rdflib import Graph, Literal, Namespace, URIRef
from rdflib.namespace import RDF, RDFS, XSD, NamespaceManager

COLUMNS = (
    "person",
    "personLabel",
    "personLinkedIn",
    "company",
    "companyLabel",
    "companyLinkedIn",
    "startDate",
    "endDate",
    "roleLabel",
)
REQUIRED_NON_EMPTY = COLUMNS[:7]

QID_PATTERN = re.compile(r"Q[1-9][0-9]*")
ISO_DATE_PATTERN = re.compile(r"\d{4}-\d{2}-\d{2}(?:T.*)?")


def _invalid(row_number: int, field: str, message: str) -> ValueError:
    return ValueError(f"row {row_number}, field '{field}': {message}")


def _qid_from_uri(uri: str) -> str:
    segment = uri.rsplit("/", 1)[-1]
    if not QID_PATTERN.fullmatch(segment):
        raise ValueError(f"not a Wikidata entity URI ending in a Q-ID: {uri!r}")
    return segment


def _parse_date(value: str) -> date:
    if not ISO_DATE_PATTERN.fullmatch(value):
        raise ValueError(f"not an ISO 8601 date or date-time: {value!r}")
    try:
        return datetime.fromisoformat(value).date()
    except ValueError as exc:
        raise ValueError(f"not a valid ISO 8601 date or date-time: {value!r}") from exc


def read_wikidata_csv(path: Path) -> list[dict[str, str]]:
    """Read and validate the snapshot, returning the nine contract columns."""
    with path.open(encoding="utf-8", newline="") as source:
        reader = csv.DictReader(source)
        headers = reader.fieldnames
        if not headers:
            raise _invalid(1, "header", "missing CSV header")
        if len(headers) != len(set(headers)):
            raise _invalid(1, "header", "duplicate CSV column name")
        missing = [column for column in COLUMNS if column not in headers]
        if missing:
            raise _invalid(
                1, "header", f"missing required field(s): {', '.join(missing)}"
            )

        rows = []
        for row_number, row in enumerate(reader, start=2):
            if None in row:
                raise _invalid(row_number, "CSV row", "contains more values than headers")

            record = {column: (row.get(column) or "").strip() for column in COLUMNS}
            for field in REQUIRED_NON_EMPTY:
                if not record[field]:
                    raise _invalid(row_number, field, "must not be empty")

            _require_qid(record["person"], row_number, "person")
            _require_qid(record["company"], row_number, "company")

            start = _require_date(record["startDate"], row_number, "startDate")
            if record["endDate"]:
                end = _require_date(record["endDate"], row_number, "endDate")
                if start > end:
                    raise _invalid(row_number, "endDate", "must not be before startDate")

            rows.append(record)

    return rows


def _require_qid(uri: str, row_number: int, field: str) -> str:
    try:
        return _qid_from_uri(uri)
    except ValueError as exc:
        raise _invalid(
            row_number, field, f"must be a Wikidata entity URI ending in a Q-ID, got {uri!r}"
        ) from exc


def _require_date(value: str, row_number: int, field: str) -> date:
    try:
        return _parse_date(value)
    except ValueError as exc:
        raise _invalid(
            row_number, field, f"must be an ISO 8601 date or date-time, got {value!r}"
        ) from exc


def _employment_key(
    person_qid: str, company_qid: str, start: date, end: date | None
) -> str:
    end_part = f"{end:%Y%m%d}" if end else "ongoing"
    return f"employment-{person_qid}-{company_qid}-{start:%Y%m%d}-{end_part}"


def normalize_rows(rows: list[dict[str, str]]) -> list[dict[str, str]]:
    """Normalize dates, deduplicate Employments, and elect current Positions."""
    records: list[dict[str, str]] = []
    seen: dict[tuple[str, str, str, str], dict] = {}

    for row in rows:
        start = _parse_date(row["startDate"])
        end = _parse_date(row["endDate"]) if row["endDate"] else None
        key = (
            row["person"],
            row["company"],
            start.isoformat(),
            end.isoformat() if end else "",
        )

        if key in seen:
            existing = seen[key]
            role = row["roleLabel"].strip()
            if not existing["roleLabel"] and role:
                existing["roleLabel"] = role
            continue

        person_qid = _qid_from_uri(row["person"])
        company_qid = _qid_from_uri(row["company"])
        record = {
            "person": row["person"],
            "personLabel": row["personLabel"].strip(),
            "personLinkedIn": row["personLinkedIn"].strip(),
            "company": row["company"],
            "companyLabel": row["companyLabel"].strip(),
            "companyLinkedIn": row["companyLinkedIn"].strip(),
            "startDate": start.isoformat(),
            "endDate": end.isoformat() if end else "",
            "roleLabel": row["roleLabel"].strip(),
            "personQID": person_qid,
            "companyQID": company_qid,
            "employmentKey": _employment_key(person_qid, company_qid, start, end),
            "hasPosition": False,
        }
        seen[key] = record
        records.append(record)

    _elect_positions(records)
    return records


def _elect_positions(records: list[dict]) -> None:
    """Mark at most one ongoing Employment per Employee with ``hasPosition``.

    The elected Employment has the latest ``startDate``; equal start dates break
    the tie by the ascending Employment key. Closed Employments are never elected.
    """
    elected: dict[str, dict] = {}
    for record in records:
        if record["endDate"] or not record["roleLabel"]:
            continue
        current = elected.get(record["personQID"])
        if current is None or (
            record["startDate"] > current["startDate"]
            or (
                record["startDate"] == current["startDate"]
                and record["employmentKey"] < current["employmentKey"]
            )
        ):
            elected[record["personQID"]] = record

    for record in elected.values():
        record["hasPosition"] = True


# --- RDF construction ------------------------------------------------------

HR = Namespace("https://example.org/hr#")
PREFIXES = (("hr", HR), ("rdf", RDF), ("rdfs", RDFS), ("xsd", XSD))
LOCAL_NAME = re.compile(r"[A-Za-z_][A-Za-z0-9_-]*")

SKILL_NAMES = ("Data Analysis", "Project Management", "Python")
ORG_UNIT_NAMES = ("Engineering", "Finance", "People Operations")
PROJECT_NAMES = ("Atlas Platform", "Beacon Analytics", "Cobalt Migration", "Delta Onboarding")
ROLE_NAMES = ("Analyst", "Coordinator", "Specialist", "Manager")


def _slug(text: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", text.casefold()).strip("-")
    return slug or "item"


def _position_iris(labels) -> dict[str, URIRef]:
    """Map each job title to a stable Position IRI, hashing slug collisions."""
    by_slug: dict[str, list[str]] = {}
    for label in sorted(set(labels)):
        by_slug.setdefault(_slug(label), []).append(label)

    iris = {}
    for slug, group in by_slug.items():
        if len(group) == 1:
            iris[group[0]] = HR[f"position-{slug}"]
        else:
            for label in group:
                digest = hashlib.sha1(label.encode("utf-8")).hexdigest()[:8]
                iris[label] = HR[f"position-{slug}-{digest}"]
    return iris


def _position_assignments(
    records: list[dict[str, str]], seed: int
) -> list[tuple[str, str, str]]:
    """Return ``(personQID, employmentKey, roleLabel)`` for one ongoing Employment each.

    A real ``roleLabel`` wins; otherwise a deterministic synthetic role from
    ``ROLE_NAMES`` labels the Position, so Positions exist when Wikidata lacks P39.
    """
    ongoing: dict[str, list[dict[str, str]]] = {}
    for record in records:
        if not record["endDate"]:
            ongoing.setdefault(record["personQID"], []).append(record)

    assignments = []
    for index, person_qid in enumerate(sorted(ongoing)):
        candidates = ongoing[person_qid]
        real = [record for record in candidates if record["hasPosition"]]
        if real:
            record = real[0]
            label = record["roleLabel"]
        else:
            latest = max(record["startDate"] for record in candidates)
            record = min(
                (r for r in candidates if r["startDate"] == latest),
                key=lambda r: r["employmentKey"],
            )
            label = ROLE_NAMES[(index + seed) % len(ROLE_NAMES)]
        assignments.append((person_qid, record["employmentKey"], label))
    return assignments


def build_graph(records: list[dict[str, str]], seed: int = 42) -> Graph:
    """Return the ontology-conformant graph for ``records`` and ``seed``."""
    if not records:
        raise ValueError("no employment records were parsed; increase --limit.")

    assignments = _position_assignments(records, seed)
    if not assignments:
        raise ValueError(
            "the snapshot yields no ongoing Employment, so no Position can be built; "
            "increase --limit."
        )

    position_iris = _position_iris(label for _, _, label in assignments)
    current_positions = {
        HR[f"employee-{person_qid}"]: position_iris[label]
        for person_qid, _, label in assignments
    }
    graph = Graph()
    _add_real_layer(graph, records)
    _add_positions(graph, assignments, position_iris)
    _add_synthetic_layer(graph, records, position_iris, current_positions, seed)
    return graph


def _add_real_layer(graph: Graph, records: list[dict[str, str]]) -> None:
    for record in records:
        employee = HR[f"employee-{record['personQID']}"]
        company = HR[f"company-{record['companyQID']}"]
        employment = HR[record["employmentKey"]]

        graph.add((employee, RDF.type, HR.Employee))
        graph.add((employee, RDFS.label, Literal(record["personLabel"])))
        graph.add((company, RDF.type, HR.Company))
        graph.add((company, RDFS.label, Literal(record["companyLabel"])))
        graph.add((employee, HR.hasEmployment, employment))
        graph.add((employment, RDF.type, HR.Employment))
        graph.add((employment, HR.atCompany, company))
        graph.add(
            (employment, HR.startDate, Literal(record["startDate"], datatype=XSD.date))
        )
        if record["endDate"]:
            graph.add(
                (employment, HR.endDate, Literal(record["endDate"], datatype=XSD.date))
            )
        if record["roleLabel"]:
            graph.add((employment, HR.jobTitle, Literal(record["roleLabel"])))


def _add_positions(
    graph: Graph,
    assignments: list[tuple[str, str, str]],
    position_iris: dict[str, URIRef],
) -> None:
    for _, employment_key, label in assignments:
        position = position_iris[label]
        graph.add((position, RDF.type, HR.Position))
        graph.add((position, RDFS.label, Literal(label)))
        graph.add((HR[employment_key], HR.hasPosition, position))


def _add_synthetic_layer(
    graph: Graph,
    records: list[dict[str, str]],
    position_iris: dict[str, URIRef],
    current_positions: dict[URIRef, URIRef],
    seed: int,
) -> None:
    employees = sorted({HR[f"employee-{r['personQID']}"] for r in records}, key=str)

    companies_by_employee: dict[URIRef, set[URIRef]] = {}
    employees_by_company: dict[URIRef, set[URIRef]] = {}
    for record in records:
        employee = HR[f"employee-{record['personQID']}"]
        company = HR[f"company-{record['companyQID']}"]
        companies_by_employee.setdefault(employee, set()).add(company)
        employees_by_company.setdefault(company, set()).add(employee)

    _add_org_units(graph, employees)
    skills, skills_of = _add_skills(graph, employees)
    managers = _add_reporting(graph, employees, companies_by_employee, employees_by_company)
    _add_managerial_flags(graph, records, managers)
    _add_projects(graph, employees, seed)
    _add_position_skills(graph, position_iris, skills)
    _add_key_position(graph, position_iris, skills_of, current_positions)


def _add_org_units(graph: Graph, employees: list[URIRef]) -> None:
    units = []
    for name in ORG_UNIT_NAMES:
        unit = HR[f"org-unit-{_slug(name)}"]
        graph.add((unit, RDF.type, HR.OrgUnit))
        graph.add((unit, RDFS.label, Literal(name)))
        units.append(unit)

    for index, employee in enumerate(employees):
        graph.add((employee, HR.belongsTo, units[index % len(units)]))


def _add_skills(
    graph: Graph, employees: list[URIRef]
) -> tuple[dict[str, URIRef], dict[URIRef, set[URIRef]]]:
    skills = {}
    for name in SKILL_NAMES:
        skill = HR[f"skill-{_slug(name)}"]
        graph.add((skill, RDF.type, HR.Skill))
        graph.add((skill, RDFS.label, Literal(name)))
        skills[name] = skill

    names = list(SKILL_NAMES)
    skills_of = {}
    for index, employee in enumerate(employees):
        held = {names[(index + offset) % len(names)] for offset in (0, 1)}
        skills_of[employee] = {skills[name] for name in held}
        for name in held:
            graph.add((employee, HR.hasSkill, skills[name]))
    return skills, skills_of


def _add_reporting(
    graph: Graph,
    employees: list[URIRef],
    companies_by_employee: dict[URIRef, set[URIRef]],
    employees_by_company: dict[URIRef, set[URIRef]],
) -> set[URIRef]:
    """Build the acyclic reporting forest and return the managers."""
    anchors = sorted(
        (company for company, members in employees_by_company.items() if len(members) >= 3),
        key=str,
    )
    if not anchors:
        raise ValueError(
            "no Company has at least three Employees, so the reporting chain cannot be "
            "built; increase --limit."
        )

    anchor_employees = sorted(employees_by_company[anchors[0]], key=str)
    manager_of: dict[URIRef, URIRef] = {}
    for manager, report in zip(anchor_employees, anchor_employees[1:]):
        manager_of[report] = manager

    assigned = list(anchor_employees)
    assigned_set = set(assigned)
    for employee in employees:
        if employee in assigned_set:
            continue
        shared = sorted(
            (
                company
                for company in companies_by_employee[employee]
                if employees_by_company[company] & assigned_set
            ),
            key=str,
        )
        if not shared:
            continue
        manager = min(employees_by_company[shared[0]] & assigned_set, key=str)
        manager_of[employee] = manager
        assigned.append(employee)
        assigned_set.add(employee)

    for report, manager in manager_of.items():
        graph.add((report, HR.reportsTo, manager))
    return set(manager_of.values())


def _add_managerial_flags(
    graph: Graph, records: list[dict[str, str]], managers: set[URIRef]
) -> None:
    ongoing: dict[URIRef, list[dict[str, str]]] = {}
    for record in records:
        if not record["endDate"]:
            ongoing.setdefault(HR[f"employee-{record['personQID']}"], []).append(record)

    flagged = False
    for employee in sorted(managers, key=str):
        candidates = ongoing.get(employee, [])
        if not candidates:
            continue
        elected = [record for record in candidates if record["hasPosition"]]
        record = (elected or sorted(candidates, key=lambda r: r["employmentKey"]))[0]
        graph.add((HR[record["employmentKey"]], HR.isManagerial, Literal(True)))
        flagged = True

    if not flagged:
        first = min((HR[record["employmentKey"]] for record in records), key=str)
        graph.add((first, HR.isManagerial, Literal(True)))


def _add_projects(graph: Graph, employees: list[URIRef], seed: int) -> None:
    if len(employees) < 2:
        raise ValueError(
            "at least two Employees are needed to build Projects; increase --limit."
        )

    project_count = 2 if len(employees) >= 3 else 1
    offset = seed % len(PROJECT_NAMES)
    names = [
        PROJECT_NAMES[(offset + index) % len(PROJECT_NAMES)]
        for index in range(project_count)
    ]
    for index, name in enumerate(names):
        size = min(3, len(employees))
        members = [employees[(index + offset) % len(employees)] for offset in range(size)]
        project = HR[f"project-{_slug(name)}"]
        graph.add((project, RDF.type, HR.Project))
        graph.add((project, RDFS.label, Literal(name)))
        graph.add((project, HR.hasLead, members[0]))
        for member in members:
            graph.add((member, HR.collaboratedOn, project))


def _add_position_skills(
    graph: Graph, position_iris: dict[str, URIRef], skills: dict[str, URIRef]
) -> None:
    names = list(SKILL_NAMES)
    for index, label in enumerate(sorted(position_iris)):
        graph.add(
            (position_iris[label], HR.requiresSkill, skills[names[index % len(names)]])
        )


def _add_key_position(
    graph: Graph,
    position_iris: dict[str, URIRef],
    skills_of: dict[URIRef, set[URIRef]],
    current_positions: dict[URIRef, URIRef],
) -> None:
    for label in sorted(position_iris):
        position = position_iris[label]
        required = set(graph.objects(position, HR.requiresSkill))
        for employee in sorted(current_positions, key=str):
            if current_positions[employee] == position:
                continue
            if skills_of[employee] & required:
                graph.add((position, HR.isKeyPosition, Literal(True)))
                return

    raise ValueError(
        "no Position has both a required skill and a qualified candidate; increase --limit."
    )


def _curie(term: URIRef) -> str:
    text = str(term)
    for prefix, namespace in PREFIXES:
        base = str(namespace)
        if text.startswith(base):
            local = text[len(base) :]
            if LOCAL_NAME.fullmatch(local):
                return f"{prefix}:{local}"
    return f"<{text}>"


def _namespace_manager() -> NamespaceManager:
    manager = NamespaceManager(Graph())
    for prefix, namespace in PREFIXES:
        manager.bind(prefix, namespace)
    return manager


def _object(term, namespace_manager: NamespaceManager) -> str:
    if isinstance(term, URIRef):
        return _curie(term)
    if isinstance(term, Literal):
        return term.n3(namespace_manager)
    return term.n3()


def serialize_graph(graph: Graph) -> str:
    """Serialize ``graph`` as Turtle with a stable, sorted triple order."""
    namespace_manager = _namespace_manager()
    grouped: dict[URIRef, list[tuple]] = {}
    for subject, predicate, obj in graph:
        grouped.setdefault(subject, []).append((predicate, obj))

    blocks = []
    for subject in sorted(grouped, key=str):
        triples = sorted(
            grouped[subject],
            key=lambda pair: (str(pair[0]), _object(pair[1], namespace_manager)),
        )
        statements = []
        for predicate, obj in triples:
            label = "a" if predicate == RDF.type else _curie(predicate)
            statements.append(f"    {label} {_object(obj, namespace_manager)}")
        blocks.append(_curie(subject) + "\n" + " ;\n".join(statements) + " .")

    prefix_lines = [f"@prefix {prefix}: <{namespace}> ." for prefix, namespace in PREFIXES]
    return "\n".join(prefix_lines) + "\n\n" + "\n\n".join(blocks) + "\n"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Build ontology-conformant RDF from a Wikidata employment snapshot."
    )
    parser.add_argument("--input", type=Path, required=True, help="snapshot CSV path")
    parser.add_argument(
        "--output",
        type=Path,
        default=Path("data/generated/hr.ttl"),
        help="Turtle output path (default: data/generated/hr.ttl)",
    )
    parser.add_argument("--seed", type=int, default=42, help="synthetic layer seed")
    args = parser.parse_args(argv)

    try:
        records = normalize_rows(read_wikidata_csv(args.input))
        text = serialize_graph(build_graph(records, args.seed))
    except (ValueError, RuntimeError) as exc:
        parser.exit(1, f"error: {exc}\n")

    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(text, encoding="utf-8", newline="\n")
    print(f"Wrote {args.output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
