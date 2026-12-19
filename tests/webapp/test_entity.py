"""Entity view: one response per entity, with explicit nulls for missing relations."""

from pathlib import Path

from rdflib import Graph, URIRef
from rdflib.namespace import OWL

EMPLOYEE = "https://example.org/hr#employee-Q900000001"
SILENT = "https://example.org/hr#employee-Q900000004"
COMPANY = "https://example.org/hr#company-internal"
ENRICHED_SKILL = "https://example.org/hr#skill-sparql"
PLAIN_SKILL = "https://example.org/hr#skill-data-modelling"
WIKIDATA = "http://www.wikidata.org/entity/"
FIXTURE = Path(__file__).resolve().parent / "fixtures" / "graph.ttl"


def get(client, iri):
    return client.get("/api/entity", params={"iri": iri})


def test_an_employee_returns_the_full_shape(client):
    body = get(client, EMPLOYEE).json()

    assert body["iri"] == EMPLOYEE
    assert body["label"] == "Liam Novak"
    assert body["types"] == ["Employee"]
    assert body["wikidataId"] == "Q900000001"
    assert body["belongsTo"] == {"iri": "https://example.org/hr#org-unit-engineering", "label": "Engineering"}


def test_employments_are_newest_first_and_ongoing_first(client):
    employments = get(client, EMPLOYEE).json()["employments"]

    assert [row["iri"].rsplit("#", 1)[-1] for row in employments] == ["employment-001-b", "employment-001-a"]
    current, past = employments
    assert current["company"] == {"iri": "https://example.org/hr#company-internal", "label": "Northwind Labs"}
    assert current["jobTitle"] == "Lead"
    assert current["startDate"] == "2021-02-01"
    assert current["endDate"] is None
    assert current["isManagerial"] is True
    assert current["position"] == {
        "iri": "https://example.org/hr#position-head-of-data",
        "label": "Head of Data",
        "isKeyPosition": True,
    }
    assert past["jobTitle"] == "Analyst"
    assert past["endDate"] == "2020-06-30"
    assert past["isManagerial"] is None
    assert past["position"] is None


def test_skills_are_sorted_by_label(client):
    assert get(client, EMPLOYEE).json()["skills"] == [
        {"iri": "https://example.org/hr#skill-data-modelling", "label": "Data modelling"},
        {"iri": "https://example.org/hr#skill-sparql", "label": "SPARQL"},
    ]


def test_projects_mark_the_lead(client):
    assert get(client, EMPLOYEE).json()["projects"] == [
        {"iri": "https://example.org/hr#project-atlas", "label": "Project Atlas", "isLead": True}
    ]


def test_reporting_is_nearnest_first(client):
    body = get(client, EMPLOYEE).json()

    assert body["manager"] == {"iri": "https://example.org/hr#employee-Q900000002", "label": "Priya Raman"}
    assert body["reportingChain"] == [
        {"iri": "https://example.org/hr#employee-Q900000002", "label": "Priya Raman"},
        {"iri": "https://example.org/hr#employee-Q900000003", "label": "Tomas Berg"},
    ]
    assert body["reports"] == []


def test_a_direct_report_appears_under_the_manager(client):
    body = get(client, "https://example.org/hr#employee-Q900000002").json()

    assert body["reports"] == [{"iri": "https://example.org/hr#employee-Q900000001", "label": "Liam Novak"}]
    assert body["reportingChain"] == [{"iri": "https://example.org/hr#employee-Q900000003", "label": "Tomas Berg"}]


def test_missing_relations_are_null_or_empty_never_absent(client):
    body = get(client, SILENT).json()

    for key in ("belongsTo", "manager"):
        assert key in body and body[key] is None
    for key in ("skills", "projects", "reports", "reportingChain"):
        assert key in body and body[key] == []
    assert body["wikidataId"] == "Q900000004"


def test_an_employment_without_a_title_reports_null(client):
    (employment,) = get(client, SILENT).json()["employments"]

    assert employment["jobTitle"] is None
    assert employment["position"] is None


def test_a_company_without_a_qid_has_no_wikidata_id(client):
    body = get(client, COMPANY).json()

    assert body["types"] == ["Company"]
    assert body["wikidataId"] is None
    assert body["employments"] == []


def test_an_enriched_skill_has_the_wikidata_id_from_same_as(client):
    body = get(client, ENRICHED_SKILL).json()

    assert body["types"] == ["Skill"]
    assert body["wikidataId"] == "Q900000020"


def test_a_skill_without_same_as_has_no_wikidata_id(client):
    assert get(client, PLAIN_SKILL).json()["wikidataId"] is None


def test_a_non_wikidata_same_as_is_ignored(client_for):
    graph = Graph().parse(FIXTURE, format="turtle")
    graph.add((URIRef(PLAIN_SKILL), OWL.sameAs, URIRef("http://example.com/skills/data-modelling")))
    graph.add((URIRef(PLAIN_SKILL), OWL.sameAs, URIRef("https://www.wikidata.org/wiki/Q42")))

    assert get(client_for(graph), PLAIN_SKILL).json()["wikidataId"] is None


def test_the_lowest_qid_wins_when_a_skill_has_two(client_for):
    graph = Graph().parse(FIXTURE, format="turtle")
    # Q99 < Q900000020 by number, but not as a string: proves numeric ordering.
    graph.add((URIRef(ENRICHED_SKILL), OWL.sameAs, URIRef(WIKIDATA + "Q99")))

    assert get(client_for(graph), ENRICHED_SKILL).json()["wikidataId"] == "Q99"


def test_an_employee_ignores_same_as_and_keeps_the_iri_qid(client_for):
    graph = Graph().parse(FIXTURE, format="turtle")
    graph.add((URIRef(EMPLOYEE), OWL.sameAs, URIRef(WIKIDATA + "Q1")))

    assert get(client_for(graph), EMPLOYEE).json()["wikidataId"] == "Q900000001"


def test_an_unknown_entity_is_404(client):
    assert get(client, "https://example.org/hr#employee-Q000000000").status_code == 404


def test_an_iri_outside_the_namespace_is_400(client):
    assert get(client, "https://example.org/other#employee").status_code == 400


def test_a_crafted_iri_cannot_reach_the_query(client):
    assert get(client, 'https://example.org/hr#a } UNION { ?s ?p ?o').status_code == 400
