"""Console endpoints: catalogue metadata, bound saved queries, and the read-only proxy."""

from fastapi.testclient import TestClient

import pytest

import queries
from webapp.app import create_app

MANAGER = "https://example.org/hr#employee-Q900000002"
TOP = "https://example.org/hr#employee-Q900000003"
COMPANY = "https://example.org/hr#company-Q900000010"


def test_the_catalogue_lists_six_queries_with_typed_parameters(client):
    body = client.get("/api/queries").json()

    assert len(body["queries"]) == 6
    cq1 = next(row for row in body["queries"] if row["name"] == "cq1_reports_to")
    assert cq1["label"].startswith("CQ1")
    assert cq1["params"] == [
        {
            "name": "manager",
            "label": "Manager IRI",
            "type": "iri",
            "required": True,
            "example": "https://example.org/hr#employee-Q67217808",
        }
    ]


def test_the_catalogue_carries_each_queries_raw_template(client):
    body = client.get("/api/queries").json()

    for row in body["queries"]:
        assert row["sparql"] == queries.load_query(row["name"])
        assert "# @params" in row["sparql"]


def test_a_saved_query_returns_bindings(client):
    body = client.get("/api/cq/cq1_reports_to", params={"manager": MANAGER}).json()

    assert body["kind"] == "bindings"
    assert body["columns"] == ["employee", "employeeLabel", "directManager", "isDirect"]
    assert [(row[1], row[3]) for row in body["rows"]] == [("Liam Novak", "true")]


def test_an_indirect_report_is_included(client):
    rows = client.get("/api/cq/cq1_reports_to", params={"manager": TOP}).json()["rows"]

    assert {row[1] for row in rows} == {"Liam Novak", "Priya Raman"}


def test_an_optional_parameter_can_be_omitted(client):
    body = client.get("/api/cq/cq2_company_experience", params={"company": COMPANY}).json()

    assert body["kind"] == "bindings"
    assert "employeeLabel" in body["columns"]


@pytest.mark.parametrize(
    ("name", "params", "message"),
    [
        ("nope", {}, "unknown query"),
        ("cq1_reports_to", {"manager": MANAGER, "limit": "3"}, "unknown parameter"),
        ("cq1_reports_to", {}, "manager"),
        ("cq1_reports_to", {"manager": "https://example.org/other#e"}, "not an HR IRI"),
        ("cq2_company_experience", {"company": COMPANY, "minYears": "three"}, "integer"),
        ("cq2_company_experience", {"company": COMPANY, "asOf": "01-01-2024"}, "ISO date"),
        ("cq2_company_experience", {"company": COMPANY, "asOf": "20240101"}, "ISO date"),
    ],
)
def test_bad_requests_are_400(client, name, params, message):
    response = client.get(f"/api/cq/{name}", params=params)

    assert response.status_code == 400
    assert message in response.json()["detail"]


def test_an_ad_hoc_select_returns_bindings(client):
    body = client.post(
        "/api/query",
        json={"query": "SELECT ?s WHERE { ?s a <https://example.org/hr#Employee> } LIMIT 2"},
    ).json()

    assert body["kind"] == "bindings"
    assert body["columns"] == ["s"]
    assert len(body["rows"]) == 2


def test_a_query_with_a_comment_is_accepted(client):
    body = client.post(
        "/api/query",
        json={
            "query": (
                "SELECT ?s WHERE { ?s a <https://example.org/hr#Employee> } "
                "LIMIT 1 # employees with skills"
            )
        },
    ).json()

    assert body["kind"] == "bindings"
    assert len(body["rows"]) == 1


def test_an_ask_returns_a_boolean(client):
    body = client.post(
        "/api/query", json={"query": "ASK { ?s a <https://example.org/hr#Employee> }"}
    ).json()

    assert body == {"kind": "boolean", "value": True}


def test_a_construct_returns_turtle(client):
    body = client.post(
        "/api/query",
        json={"query": "CONSTRUCT { ?s ?p ?o } WHERE { ?s a <https://example.org/hr#Employee> . ?s ?p ?o }"},
    ).json()

    assert body["kind"] == "graph"
    assert body["contentType"] == "text/turtle"
    assert "Employee" in body["data"]


def test_an_update_is_refused(client):
    response = client.post(
        "/api/query",
        json={"query": "INSERT DATA { <https://example.org/hr#a> <https://example.org/hr#b> <https://example.org/hr#c> }"},
    )

    assert response.status_code == 400
    assert "read-only" in response.json()["detail"]


def test_an_empty_query_is_400(client):
    assert client.post("/api/query", json={"query": "   "}).status_code == 400


def test_a_missing_query_field_is_400(client):
    assert client.post("/api/query", json={}).status_code == 400


def test_an_unexpected_store_content_type_is_502():
    class Odd:
        def raw(self, query: str, accept: str) -> tuple[str, bytes]:
            return "text/html", b"<html>nope</html>"

    with TestClient(create_app(Odd()), raise_server_exceptions=False) as client:
        response = client.post("/api/query", json={"query": "SELECT * WHERE { ?s ?p ?o }"})

    assert response.status_code == 502
    assert "text/html" in response.json()["detail"]


def test_a_malformed_store_json_body_is_502():
    class BadJson:
        def raw(self, query: str, accept: str) -> tuple[str, bytes]:
            return "application/sparql-results+json", b"{not json"

    with TestClient(create_app(BadJson()), raise_server_exceptions=False) as client:
        response = client.post("/api/query", json={"query": "SELECT * WHERE { ?s ?p ?o }"})

    assert response.status_code == 502
    assert "SPARQL JSON" in response.json()["detail"]
