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


class FakeClock:
    def __init__(self) -> None:
        self.now = 0.0

    def __call__(self) -> float:
        return self.now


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


def test_the_report_is_cached_within_the_ttl(people):
    store = GraphStore(people)
    clock = FakeClock()
    client = TestClient(create_app(store, clock=clock))

    first = client.get("/api/quality").json()
    clock.now = 59.9
    second = client.get("/api/quality").json()

    assert first == second
    assert store.fetches == 1


def test_the_report_is_refetched_after_the_ttl(people):
    store = GraphStore(people)
    clock = FakeClock()
    client = TestClient(create_app(store, clock=clock))

    client.get("/api/quality")
    clock.now = 60.0
    client.get("/api/quality")

    assert store.fetches == 2


def test_the_ttl_can_be_overridden_for_tests(people):
    store = GraphStore(people)
    clock = FakeClock()
    client = TestClient(create_app(store, quality_ttl=5.0, clock=clock))

    client.get("/api/quality")
    clock.now = 4.9
    client.get("/api/quality")
    assert store.fetches == 1

    clock.now = 5.0
    client.get("/api/quality")
    assert store.fetches == 2


def test_demo_and_live_caches_are_independent(people):
    store = GraphStore(people)
    clock = FakeClock()
    client = TestClient(create_app(store, clock=clock))

    live = client.get("/api/quality").json()
    demo = client.get("/api/quality", params={"demo": "true"}).json()
    cached_live = client.get("/api/quality").json()
    cached_demo = client.get("/api/quality", params={"demo": "true"}).json()

    assert live["conforms"] is True
    assert demo["conforms"] is False
    assert cached_live == live
    assert cached_demo == demo
    assert store.fetches == 2


def test_errors_are_not_cached(people):
    store = GraphStore(error=StoreUnreachable("Oxigraph is not reachable at http://x"))
    clock = FakeClock()
    client = TestClient(create_app(store, clock=clock), raise_server_exceptions=False)

    first = client.get("/api/quality")
    store.error = None
    store.graph = people
    second = client.get("/api/quality")

    assert first.status_code == 503
    assert second.status_code == 200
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
