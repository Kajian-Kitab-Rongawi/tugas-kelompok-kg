"""Optional check: every endpoint answers against a live Oxigraph store.

Skipped unless ``HR_OXIGRAPH_ENDPOINT`` is set, for example:

    HR_OXIGRAPH_ENDPOINT=http://localhost:7878/query python -m pytest tests/webapp/test_live.py -v

The store must hold the pipeline graph. IRIs and labels are discovered from it, so the
same tests pass against any loaded snapshot. Uses only the standard library and the
existing test client, so no dependency is added.
"""

import os

import pytest
from fastapi.testclient import TestClient

from webapp.app import create_app

ENDPOINT = os.environ.get("HR_OXIGRAPH_ENDPOINT")

pytestmark = pytest.mark.skipif(not ENDPOINT, reason="HR_OXIGRAPH_ENDPOINT is not set")

PREFIX = """PREFIX hr:   <https://example.org/hr#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
"""


@pytest.fixture(scope="module")
def client() -> TestClient:
    return TestClient(create_app())


def _select(client: TestClient, query: str) -> list[list[str]]:
    body = client.post("/api/query", json={"query": PREFIX + query}).json()
    assert body["kind"] == "bindings", body
    return body["rows"]


def _employee_with_label(client: TestClient) -> tuple[str, str]:
    rows = _select(
        client, "SELECT ?e ?label WHERE { ?e a hr:Employee ; rdfs:label ?label } LIMIT 1"
    )
    assert rows, "No labelled Employee in the store; is the pipeline graph loaded?"
    return rows[0][0], rows[0][1]


def test_health_reports_a_live_store(client):
    assert client.get("/api/health").json() == {"status": "ok", "store": "ok"}


def test_search_finds_a_name_from_the_snapshot(client):
    iri, label = _employee_with_label(client)

    body = client.get("/api/search", params={"q": label.split()[0]}).json()

    assert any(row["iri"] == iri for row in body["results"]), (iri, body)


def test_the_entity_page_has_the_documented_shape(client):
    iri, _ = _employee_with_label(client)

    body = client.get("/api/entity", params={"iri": iri}).json()

    assert body["iri"] == iri
    assert "Employee" in body["types"]
    assert set(body) == {
        "iri",
        "label",
        "types",
        "wikidataId",
        "belongsTo",
        "employments",
        "skills",
        "projects",
        "manager",
        "reports",
        "reportingChain",
    }


def test_the_neighbourhood_is_one_hop(client):
    iri, _ = _employee_with_label(client)

    body = client.get("/api/neighbourhood", params={"iri": iri}).json()

    assert body["nodes"][0]["id"] == iri
    assert all(edge["source"] == iri or edge["target"] == iri for edge in body["edges"])


def test_the_catalogue_lists_the_six_queries(client):
    body = client.get("/api/queries").json()

    assert len(body["queries"]) == 6
    assert {row["name"] for row in body["queries"]} == {
        "cq1_reports_to",
        "cq2_company_experience",
        "cq3_reporting_path",
        "cq3_shared_projects",
        "cq4_overlapping_employment",
        "cq5_succession_candidates",
    }


def test_cq1_runs_for_a_manager_discovered_in_the_store(client):
    rows = _select(client, "SELECT ?manager WHERE { ?employee hr:reportsTo ?manager } LIMIT 1")
    assert rows, "No hr:reportsTo in the store; is the pipeline graph loaded?"

    body = client.get("/api/cq/cq1_reports_to", params={"manager": rows[0][0]}).json()

    assert body["kind"] == "bindings"
    assert body["rows"]


def test_an_ad_hoc_select_returns_rows(client):
    rows = _select(client, "SELECT ?s WHERE { ?s a hr:Employee } LIMIT 3")

    assert len(rows) == 3


def test_the_quality_report_is_returned(client):
    body = client.get("/api/quality").json()

    assert set(body) == {"conforms", "violationCount", "warningCount", "results"}
    assert body["violationCount"] == sum(
        row["severity"] == "Violation" for row in body["results"]
    )
