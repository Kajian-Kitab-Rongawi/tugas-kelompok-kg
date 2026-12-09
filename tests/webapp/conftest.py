"""Shared fixtures: a fake store that answers SPARQL with rdflib over a local graph.

The backend is written against ``StoreClient``'s interface, so the fake only has to
implement ``select``. Running real SPARQL through rdflib means the queries are
exercised, not stubbed, and the whole suite stays offline.
"""

from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from rdflib import Graph

from webapp.app import create_app

FIXTURE = Path(__file__).resolve().parent / "fixtures" / "graph.ttl"


class FakeStore:
    """Stand-in for ``StoreClient`` backed by an in-memory rdflib graph."""

    def __init__(self, graph: Graph):
        self.graph = graph

    def select(self, query: str) -> dict:
        result = self.graph.query(query)
        if isinstance(result, bool):
            return {"columns": [], "rows": [], "boolean": result}
        columns = [str(var) for var in (result.vars or ())]
        rows = [
            [None if (term := row[var]) is None else str(term) for var in result.vars]
            for row in result
        ]
        return {"columns": columns, "rows": rows}


@pytest.fixture(scope="session")
def graph() -> Graph:
    return Graph().parse(FIXTURE, format="turtle")


@pytest.fixture
def store(graph: Graph) -> FakeStore:
    return FakeStore(graph)


@pytest.fixture
def client(store: FakeStore) -> TestClient:
    return TestClient(create_app(store))


@pytest.fixture
def client_for():
    """Build a client over any graph, for tests that need a modified copy."""

    def _make(graph: Graph) -> TestClient:
        return TestClient(create_app(FakeStore(graph)))

    return _make
