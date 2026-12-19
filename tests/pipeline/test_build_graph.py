"""Offline tests for the Wikidata snapshot parser and normalizer.

The fixture is hand-authored and fictional; its Q-IDs are never dereferenced.
Nothing here imports ``fetch_wikidata`` or touches the network.
"""

import csv
from pathlib import Path

import pytest
from rdflib import Graph, Literal, Namespace
from rdflib.namespace import OWL, RDF, RDFS, XSD

from pipeline.build_graph import (
    build_graph,
    main,
    normalize_rows,
    read_wikidata_csv,
    serialize_graph,
)
from queries import bind_query

FIXTURE = Path(__file__).parent / "fixtures" / "wikidata_employment.csv"
ROOT = Path(__file__).resolve().parents[2]
HR = Namespace("https://example.org/hr#")
HEADERS = (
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
REQUIRED_NON_EMPTY = HEADERS[:7]
ENTITY = "http://www.wikidata.org/entity/"


def fixture_rows():
    with FIXTURE.open(encoding="utf-8", newline="") as source:
        return list(csv.DictReader(source))


def write_csv(tmp_path, rows, headers=HEADERS, name="snapshot.csv"):
    path = tmp_path / name
    with path.open("w", encoding="utf-8", newline="") as destination:
        writer = csv.DictWriter(
            destination, fieldnames=headers, extrasaction="ignore"
        )
        writer.writeheader()
        writer.writerows(rows)
    return path


def write_text(tmp_path, text, name="snapshot.csv"):
    path = tmp_path / name
    path.write_text(text, encoding="utf-8")
    return path


def one_row(**overrides):
    row = {
        "person": f"{ENTITY}Q1001",
        "personLabel": "Alice Example",
        "personLinkedIn": "alice-example",
        "company": f"{ENTITY}Q2001",
        "companyLabel": "Acme Analytics",
        "companyLinkedIn": "acme-analytics",
        "startDate": "2018-03-01",
        "endDate": "2020-06-30",
        "roleLabel": "Data Analyst",
    }
    row.update(overrides)
    return row


def run_normalize(tmp_path, rows):
    return normalize_rows(read_wikidata_csv(write_csv(tmp_path, rows)))


# --- reading ---------------------------------------------------------------


def test_reads_fictional_fixture_with_the_nine_columns():
    rows = read_wikidata_csv(FIXTURE)

    assert len(rows) == 7
    assert set(rows[0]) == set(HEADERS)
    assert rows[0]["personLabel"] == "Alice Example"
    assert rows[1]["endDate"] == ""
    assert all(row["person"].startswith(ENTITY) for row in rows)


def test_trims_surrounding_whitespace(tmp_path):
    path = write_text(
        tmp_path,
        ",".join(HEADERS)
        + "\n"
        + f"  {ENTITY}Q1 , Alice Example , alice , {ENTITY}Q2 , Acme , acme ,"
        " 2018-03-01 , , Analyst \n",
    )

    rows = read_wikidata_csv(path)

    assert rows[0]["person"] == f"{ENTITY}Q1"
    assert rows[0]["personLabel"] == "Alice Example"
    assert rows[0]["roleLabel"] == "Analyst"


def test_ignores_surplus_columns(tmp_path):
    path = write_text(
        tmp_path,
        ",".join(HEADERS)
        + ",notes\n"
        + f"{ENTITY}Q1001,Alice Example,alice,{ENTITY}Q2001,Acme,acme,"
        "2018-03-01,,Analyst,ignored\n",
    )

    rows = read_wikidata_csv(path)

    assert set(rows[0]) == set(HEADERS)
    assert "notes" not in rows[0]


def test_rejects_missing_required_header(tmp_path):
    headers = tuple(h for h in HEADERS if h != "roleLabel")
    path = write_csv(tmp_path, [one_row()], headers=headers)

    with pytest.raises(ValueError, match="row 1.*header.*roleLabel"):
        read_wikidata_csv(path)


def test_rejects_duplicate_header_names(tmp_path):
    path = write_text(
        tmp_path,
        "person,personLabel,personLinkedIn,company,companyLabel,companyLinkedIn,"
        "startDate,endDate,roleLabel,personLabel\n"
        f"{ENTITY}Q1,Alice,alice,{ENTITY}Q2,Acme,acme,2018-03-01,,\n",
    )

    with pytest.raises(ValueError, match="row 1.*header.*duplicate"):
        read_wikidata_csv(path)


def test_rejects_row_with_more_values_than_headers(tmp_path):
    path = write_text(
        tmp_path,
        ",".join(HEADERS) + "\n"
        f"{ENTITY}Q1,Alice,alice,{ENTITY}Q2,Acme,acme,2018-03-01,,,surplus\n",
    )

    with pytest.raises(ValueError, match="row 2.*CSV row.*more values"):
        read_wikidata_csv(path)


@pytest.mark.parametrize("field", REQUIRED_NON_EMPTY)
def test_rejects_empty_required_value_with_row_and_field(tmp_path, field):
    path = write_csv(tmp_path, [one_row(), one_row(**{field: "   "})])

    with pytest.raises(ValueError, match=rf"row 3.*field '{field}'"):
        read_wikidata_csv(path)


@pytest.mark.parametrize("field", ("person", "company"))
@pytest.mark.parametrize(
    "value",
    [
        "not-a-uri",
        f"{ENTITY}Q0",
        f"{ENTITY}Q01",
        f"{ENTITY}abc",
        "http://www.wikidata.org/entity/Q1001/extra",
    ],
)
def test_rejects_malformed_entity_uri(tmp_path, field, value):
    path = write_csv(tmp_path, [one_row(**{field: value})])

    with pytest.raises(ValueError, match=rf"row 2.*field '{field}'.*Q-ID"):
        read_wikidata_csv(path)


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("startDate", "01/03/2018"),
        ("startDate", "2018-13-01"),
        ("startDate", "2018-02-30"),
        ("startDate", "March 2018"),
        ("startDate", "2018"),
        ("endDate", "2020/06/30"),
        ("endDate", "2020-06-31"),
    ],
)
def test_rejects_invalid_dates_with_row_and_field(tmp_path, field, value):
    path = write_csv(tmp_path, [one_row(**{field: value})])

    with pytest.raises(ValueError, match=rf"row 2.*field '{field}'"):
        read_wikidata_csv(path)


def test_rejects_start_after_end(tmp_path):
    path = write_csv(
        tmp_path, [one_row(startDate="2021-01-01", endDate="2020-12-31")]
    )

    with pytest.raises(ValueError, match="row 2.*field 'endDate'.*before"):
        read_wikidata_csv(path)


def test_accepts_date_time_values(tmp_path):
    path = write_csv(
        tmp_path,
        [
            one_row(
                startDate="2018-03-01T09:30:00Z",
                endDate="2020-06-30T23:59:59+07:00",
            )
        ],
    )

    rows = read_wikidata_csv(path)

    assert rows[0]["startDate"] == "2018-03-01T09:30:00Z"


# --- normalization ---------------------------------------------------------


def test_dates_reduce_to_iso_date():
    rows = [
        one_row(startDate="2018-03-01T09:30:00Z", endDate="2020-06-30T23:59:59Z")
    ]

    record = normalize_rows(rows)[0]

    assert record["startDate"] == "2018-03-01"
    assert record["endDate"] == "2020-06-30"


def test_date_and_date_time_inputs_normalize_identically():
    as_dates = normalize_rows([one_row()])
    as_date_times = normalize_rows(
        [
            one_row(
                startDate="2018-03-01T00:00:00Z",
                endDate="2020-06-30T00:00:00Z",
            )
        ]
    )

    assert as_date_times[0]["startDate"] == as_dates[0]["startDate"]
    assert as_date_times[0]["endDate"] == as_dates[0]["endDate"]


def test_ongoing_employment_keeps_empty_end_date():
    record = normalize_rows([one_row(endDate="")])[0]

    assert record["endDate"] == ""


def test_adds_qid_derived_fields_and_employment_key():
    record = normalize_rows([one_row()])[0]

    assert record["personQID"] == "Q1001"
    assert record["companyQID"] == "Q2001"
    assert record["employmentKey"] == "employment-Q1001-Q2001-20180301-20200630"


def test_ongoing_employment_key_ends_with_ongoing():
    record = normalize_rows([one_row(endDate="")])[0]

    assert record["employmentKey"] == "employment-Q1001-Q2001-20180301-ongoing"


def test_deduplicates_on_person_company_dates():
    rows = normalize_rows(
        [
            one_row(roleLabel="Engineer"),
            one_row(roleLabel=""),
            one_row(roleLabel="Senior Engineer"),
        ]
    )

    assert len(rows) == 1
    assert rows[0]["roleLabel"] == "Engineer"


def test_duplicate_keeps_first_non_empty_role_label():
    rows = normalize_rows(
        [one_row(roleLabel=""), one_row(roleLabel="Engineer"), one_row(roleLabel="")]
    )

    assert len(rows) == 1
    assert rows[0]["roleLabel"] == "Engineer"


def test_duplicate_with_only_empty_roles_has_no_job_title():
    rows = normalize_rows([one_row(roleLabel=""), one_row(roleLabel="")])

    assert len(rows) == 1
    assert rows[0]["roleLabel"] == ""
    assert rows[0]["hasPosition"] is False


def test_fixture_dedupes_to_five_employments():
    rows = read_wikidata_csv(FIXTURE)

    normalized = normalize_rows(rows)

    assert [record["employmentKey"] for record in normalized] == [
        "employment-Q1001-Q2001-20180301-20200630",
        "employment-Q1001-Q2001-20200701-ongoing",
        "employment-Q1002-Q2001-20190115-ongoing",
        "employment-Q1003-Q2001-20210901-20231231",
        "employment-Q1004-Q2002-20170501-ongoing",
    ]
    roles = {(r["personQID"], r["companyQID"], r["startDate"]): r["roleLabel"] for r in normalized}
    assert roles[("Q1002", "Q2001", "2019-01-15")] == "Engineer"
    assert roles[("Q1003", "Q2001", "2021-09-01")] == "Engineer"


def test_elects_latest_ongoing_employment_for_has_position(tmp_path):
    rows = [
        one_row(startDate="2015-01-01", endDate="", roleLabel="Analyst"),
        one_row(
            person=f"{ENTITY}Q1001",
            startDate="2020-01-01",
            endDate="",
            roleLabel="Manager",
            company=f"{ENTITY}Q2003",
            companyLabel="Third Co",
            companyLinkedIn="third-co",
        ),
    ]

    records = run_normalize(tmp_path, rows)

    elected = [record for record in records if record["hasPosition"]]
    assert [record["roleLabel"] for record in elected] == ["Manager"]


def test_election_tie_breaks_on_ascending_employment_key(tmp_path):
    rows = [
        one_row(
            startDate="2020-01-01",
            endDate="",
            roleLabel="Analyst",
            company=f"{ENTITY}Q2003",
            companyLabel="Third Co",
            companyLinkedIn="third-co",
        ),
        one_row(startDate="2020-01-01", endDate="", roleLabel="Analyst"),
    ]

    records = run_normalize(tmp_path, rows)

    elected = [record for record in records if record["hasPosition"]]
    assert [record["companyQID"] for record in elected] == ["Q2001"]


def test_closed_employment_is_never_elected(tmp_path):
    rows = [one_row(startDate="2020-01-01", endDate="2021-01-01", roleLabel="Analyst")]

    records = run_normalize(tmp_path, rows)

    assert records[0]["hasPosition"] is False


def test_employee_with_no_ongoing_role_gets_no_position(tmp_path):
    rows = [
        one_row(roleLabel=""),
        one_row(startDate="2019-01-01", endDate="", roleLabel=""),
    ]

    records = run_normalize(tmp_path, rows)

    assert all(record["hasPosition"] is False for record in records)


def test_at_most_one_position_per_employee_in_fixture():
    records = normalize_rows(read_wikidata_csv(FIXTURE))

    per_person = {}
    for record in records:
        per_person.setdefault(record["personQID"], 0)
        per_person[record["personQID"]] += int(record["hasPosition"])
    assert all(count <= 1 for count in per_person.values())
    assert per_person["Q1001"] == 1
    assert per_person["Q1002"] == 1
    assert per_person["Q1003"] == 0


# --- RDF construction ------------------------------------------------------


@pytest.fixture(scope="module")
def records():
    return normalize_rows(read_wikidata_csv(FIXTURE))


@pytest.fixture(scope="module")
def graph(records):
    return build_graph(records)


def test_real_layer_creates_employees_companies_and_employments(graph):
    assert (HR["employee-Q1001"], RDF.type, HR.Employee) in graph
    assert (HR["employee-Q1001"], RDFS.label, Literal("Alice Example")) in graph
    assert (HR["company-Q2001"], RDF.type, HR.Company) in graph
    assert (HR["company-Q2001"], RDFS.label, Literal("Acme Analytics")) in graph

    employment = HR["employment-Q1001-Q2001-20180301-20200630"]
    assert (employment, RDF.type, HR.Employment) in graph
    assert (employment, HR.atCompany, HR["company-Q2001"]) in graph
    assert (HR["employee-Q1001"], HR.hasEmployment, employment) in graph


def test_dates_are_typed_xsd_date(graph):
    start = graph.value(HR["employment-Q1001-Q2001-20180301-20200630"], HR.startDate)

    assert start == Literal("2018-03-01", datatype=XSD.date)
    assert start.datatype == XSD.date


def test_ongoing_employment_has_no_end_date(graph):
    employment = HR["employment-Q1002-Q2001-20190115-ongoing"]

    assert graph.value(employment, HR.endDate) is None


def test_closed_employment_has_end_date_and_job_title(graph):
    employment = HR["employment-Q1001-Q2001-20180301-20200630"]

    assert graph.value(employment, HR.endDate) == Literal("2020-06-30", datatype=XSD.date)
    assert graph.value(employment, HR.jobTitle) == Literal("Data Analyst")


def test_real_layer_keeps_multiple_companies(graph):
    assert set(graph.subjects(RDF.type, HR.Company)) == {
        HR["company-Q2001"],
        HR["company-Q2002"],
    }


def test_no_linkedin_identifiers_are_emitted(graph):
    literals = {str(value) for value in graph.objects() if isinstance(value, Literal)}

    assert "alice-example" not in literals
    assert "acme-analytics" not in literals
    assert "dave-example" not in literals


def test_position_only_on_elected_employment(graph):
    assert (
        HR["employment-Q1001-Q2001-20200701-ongoing"],
        HR.hasPosition,
        HR["position-senior-data-analyst"],
    ) in graph
    assert (HR["position-engineer"], RDFS.label, Literal("Engineer")) in graph

    closed = HR["employment-Q1003-Q2001-20210901-20231231"]
    assert list(graph.objects(closed, HR.hasPosition)) == []


def test_reporting_forest_is_functional(graph):
    for employee in graph.subjects(RDF.type, HR.Employee):
        assert len(list(graph.objects(employee, HR.reportsTo))) <= 1


def test_reporting_forest_has_a_three_level_chain(graph):
    assert (HR["employee-Q1002"], HR.reportsTo, HR["employee-Q1001"]) in graph
    assert (HR["employee-Q1003"], HR.reportsTo, HR["employee-Q1002"]) in graph

    for employee in graph.subjects(RDF.type, HR.Employee):
        seen = {employee}
        current = graph.value(employee, HR.reportsTo)
        while current is not None:
            assert current not in seen
            seen.add(current)
            current = graph.value(current, HR.reportsTo)


def test_each_project_has_two_collaborators_and_a_collaborating_lead(graph):
    projects = list(graph.subjects(RDF.type, HR.Project))

    assert len(projects) >= 2
    for project in projects:
        collaborators = set(graph.subjects(HR.collaboratedOn, project))
        assert len(collaborators) >= 2
        assert set(graph.objects(project, HR.hasLead)) <= collaborators


def test_managerial_and_key_position_flags_are_set(graph):
    managerial = list(graph.subjects(HR.isManagerial, Literal(True)))
    key_positions = list(graph.subjects(HR.isKeyPosition, Literal(True)))

    assert managerial
    assert managerial[0].startswith(str(HR))
    assert key_positions
    for position in key_positions:
        assert list(graph.objects(position, HR.requiresSkill))


def test_every_employee_belongs_to_exactly_one_labelled_org_unit(graph):
    for employee in graph.subjects(RDF.type, HR.Employee):
        units = list(graph.objects(employee, HR.belongsTo))

        assert len(units) == 1
        assert (units[0], RDF.type, HR.OrgUnit) in graph
        assert len(list(graph.objects(units[0], RDFS.label))) == 1


def test_graph_uses_only_declared_ontology_terms(graph):
    ontology = Graph().parse(ROOT / "ontology" / "hr.ttl", format="turtle")
    declared_classes = set(ontology.subjects(RDF.type, OWL.Class))
    declared_properties = set(ontology.subjects(RDF.type, OWL.ObjectProperty)) | set(
        ontology.subjects(RDF.type, OWL.DatatypeProperty)
    )

    assert set(graph.predicates()) <= declared_properties | {RDF.type, RDFS.label}
    assert set(graph.objects(None, RDF.type)) <= declared_classes


def test_no_duration_or_derived_reporting_terms_are_stored(graph):
    predicates = {str(predicate) for predicate in graph.predicates()}

    assert not any("duration" in predicate or "months" in predicate for predicate in predicates)


def test_serialization_parses_and_is_byte_identical(records):
    first = serialize_graph(build_graph(records))
    second = serialize_graph(build_graph(records))

    assert first == second
    assert first.startswith("@prefix hr: <https://example.org/hr#> .")

    parsed = Graph().parse(data=first, format="turtle")
    assert (HR["employee-Q1001"], RDF.type, HR.Employee) in parsed


def test_literals_containing_double_caret_round_trip():
    graph = Graph()
    employee = HR["employee-Q1"]
    employment = HR["employment-Q1"]
    graph.add((employee, RDFS.label, Literal("A^^B")))
    graph.add((employment, HR.jobTitle, Literal("C^^O")))

    parsed = Graph().parse(data=serialize_graph(graph), format="turtle")

    assert parsed.value(employee, RDFS.label) == Literal("A^^B")
    assert parsed.value(employment, HR.jobTitle) == Literal("C^^O")


def test_turtle_blocks_start_with_a_bare_subject(records):
    # A subject line must not end with ';'; rdflib tolerates it, strict parsers do not.
    text = serialize_graph(build_graph(records))

    body = text.split("\n\n", 1)[1]
    for block in body.split("\n\n"):
        assert not block.splitlines()[0].rstrip().endswith(";")


def test_seed_is_deterministic(records):
    assert serialize_graph(build_graph(records, seed=7)) == serialize_graph(
        build_graph(records, seed=7)
    )


def test_build_fails_without_three_employees_at_a_company(tmp_path):
    rows = [
        one_row(endDate=""),
        one_row(
            person=f"{ENTITY}Q1002",
            personLabel="Bob Example",
            company=f"{ENTITY}Q2002",
            companyLabel="Beta Works",
            endDate="",
        ),
    ]

    with pytest.raises(ValueError, match="three Employees"):
        build_graph(run_normalize(tmp_path, rows))


def test_build_fails_without_any_ongoing_employment(tmp_path):
    rows = [
        one_row(person=f"{ENTITY}Q100{index}", personLabel=f"Person {index}", roleLabel="")
        for index in (1, 2, 3)
    ]

    with pytest.raises(ValueError, match="ongoing Employment"):
        build_graph(run_normalize(tmp_path, rows))


def test_build_synthesizes_positions_when_role_labels_are_empty(tmp_path):
    rows = [
        one_row(
            person=f"{ENTITY}Q100{index}",
            personLabel=f"Person {index}",
            company=f"{ENTITY}Q2001",
            companyLabel="Acme Analytics",
            endDate="",
            roleLabel="",
        )
        for index in (1, 2, 3)
    ]

    graph = build_graph(run_normalize(tmp_path, rows))

    positions = set(graph.subjects(RDF.type, HR.Position))
    assert positions
    for position in positions:
        assert len(list(graph.objects(position, RDFS.label))) == 1
    assert list(graph.triples((None, HR.jobTitle, None))) == []

    for employee in graph.subjects(RDF.type, HR.Employee):
        ongoing = [
            employment
            for employment in graph.objects(employee, HR.hasEmployment)
            if graph.value(employment, HR.endDate) is None
        ]
        assert len(ongoing) == 1
        assert len(list(graph.objects(ongoing[0], HR.hasPosition))) == 1

    key = next(graph.subjects(HR.isKeyPosition, Literal(True)))
    assert list(graph.query(bind_query("cq5_succession_candidates", position=key)))


def test_cli_writes_turtle_and_creates_directories(tmp_path):
    output = tmp_path / "data" / "generated" / "hr.ttl"

    assert main(["--input", str(FIXTURE), "--output", str(output)]) == 0

    text = output.read_text(encoding="utf-8")
    assert (HR["employee-Q1004"], RDF.type, HR.Employee) in Graph().parse(
        data=text, format="turtle"
    )


def test_cli_writes_lf_line_endings_on_every_platform(tmp_path):
    # write_text without newline= would turn "\n" into "\r\n" on Windows.
    output = tmp_path / "hr.ttl"

    assert main(["--input", str(FIXTURE), "--output", str(output)]) == 0

    data = output.read_bytes()
    assert b"\r" not in data
    assert data.endswith(b"\n")


def test_cli_writes_nothing_on_failure(tmp_path):
    invalid = write_csv(tmp_path, [one_row(person="not-a-uri")])
    output = tmp_path / "hr.ttl"

    with pytest.raises(SystemExit) as excinfo:
        main(["--input", str(invalid), "--output", str(output)])

    assert excinfo.value.code != 0
    assert not output.exists()


# --- CQ structural patterns ------------------------------------------------


def _rows(graph, name, **params):
    return list(graph.query(bind_query(name, **params)))


def test_cq1_reaches_the_whole_chain(graph):
    rows = _rows(graph, "cq1_reports_to", manager=HR["employee-Q1001"])

    people = {str(row["employee"]) for row in rows}
    assert people == {str(HR["employee-Q1002"]), str(HR["employee-Q1003"])}


def test_cq2_reports_experience_at_a_company(graph):
    rows = _rows(graph, "cq2_company_experience", company=HR["company-Q2001"])

    assert {str(row["employee"]) for row in rows} >= {str(HR["employee-Q1001"])}


def test_cq3_finds_a_shared_project(graph):
    rows = _rows(
        graph,
        "cq3_shared_projects",
        employeeX=HR["employee-Q1001"],
        employeeY=HR["employee-Q1002"],
    )

    assert rows
    for row in rows:
        project = row["project"]
        assert (HR["employee-Q1001"], HR.collaboratedOn, project) in graph
        assert (HR["employee-Q1002"], HR.collaboratedOn, project) in graph


def test_cq4_finds_overlapping_employment(graph):
    rows = _rows(
        graph,
        "cq4_overlapping_employment",
        employee=HR["employee-Q1001"],
        other=HR["employee-Q1002"],
    )

    assert rows
    assert all(str(row["company"]) == str(HR["company-Q2001"]) for row in rows)


def test_cq5_finds_a_candidate_for_the_key_position(graph):
    key_position = next(graph.subjects(HR.isKeyPosition, Literal(True)))
    rows = _rows(graph, "cq5_succession_candidates", position=key_position)

    assert rows
    for row in rows:
        assert int(row["matchedSkills"]) >= 1
        assert str(row["candidate"]) != str(HR["employee-Q1004"])
