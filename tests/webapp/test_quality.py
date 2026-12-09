"""The quality endpoint passes the SHACL report through unchanged."""

import pytest
from fastapi.testclient import TestClient
from rdflib import Graph

import validation
from validation import validate_graph
from webapp.app import create_app
from webapp.graph import StoreResponseError, StoreUnreachable

FIXTURE = "tests/queries/fixtures/people.ttl"
FIELDS = {"shape", "severity", "focusNode", "focusLabel", "path", "value", "message"}


class GraphStore:
    """Stand-in for ``StoreClient`` that serves a local Turtle file over the store API."""

    def __init__(self, graph: Graph | None = None, error: Exception | None = None):
        self.graph = graph
        self.error = error
        self.fetches = 0

    def fetch_graph(self) -> Graph:
        self.fetches += 1
        if self.error is not None:
            raise self.error
        assert self.graph is not None
        return self.graph


@pytest.fixture(scope="module")
def people() -> Graph:
    return Graph().parse(FIXTURE, format="turtle")


def test_the_report_shape_matches_the_documented_format(people):
    client = TestClient(create_app(GraphStore(people)))

    body = client.get("/api/quality").json()

    assert set(body) == {"conforms", "violationCount", "warningCount", "results"}
    assert body["conforms"] is True
    assert body["violationCount"] == 0


def test_the_report_is_passed_through_unchanged(people):
    client = TestClient(create_app(GraphStore(people)))

    body = client.get("/api/quality", params={"demo": "true"}).json()

    assert body == validate_graph(people, demo=True)
    assert body["conforms"] is False
    assert body["violationCount"] > 0
    assert all(set(row) == FIELDS for row in body["results"])


def test_demo_never_writes_to_the_store(people):
    store = GraphStore(people)
    client = TestClient(create_app(store))
    before = len(people)

    client.get("/api/quality", params={"demo": "true"})

    assert len(people) == before
    assert store.fetches == 1


def test_the_graph_is_refetched_every_request(people):
    store = GraphStore(people)
    client = TestClient(create_app(store))

    client.get("/api/quality")
    client.get("/api/quality")

    assert store.fetches == 2


def test_an_unreachable_store_is_503():
    client = TestClient(
        create_app(GraphStore(error=StoreUnreachable("Oxigraph is not reachable at http://x"))),
        raise_server_exceptions=False,
    )

    response = client.get("/api/quality")

    assert response.status_code == 503
    assert "docker compose up -d" in response.json()["detail"]


def test_a_body_that_is_not_turtle_is_502():
    client = TestClient(
        create_app(GraphStore(error=StoreResponseError("the store did not return Turtle: boom"))),
        raise_server_exceptions=False,
    )

    response = client.get("/api/quality")

    assert response.status_code == 502
    assert "did not return Turtle" in response.json()["detail"]


def test_violations_are_listed_before_warnings(people):
    body = TestClient(create_app(GraphStore(people))).get(
        "/api/quality", params={"demo": "true"}
    ).json()

    severities = [row["severity"] for row in body["results"]]
    assert severities == sorted(severities, key=lambda s: validation._SEVERITY_ORDER[s])
