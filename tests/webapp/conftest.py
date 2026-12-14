"""Shared fixtures: a fake store that answers SPARQL with rdflib over a local graph.

The backend is written against ``StoreClient``'s interface, so the fake only has to
implement ``select`` and ``raw``. Running real SPARQL through rdflib means the queries
are exercised, not stubbed, and the whole suite stays offline.
"""

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from rdflib import Graph

from webapp.app import create_app

FIXTURE = Path(__file__).resolve().parent / "fixtures" / "graph.ttl"
SPARQL_JSON = "application/sparql-results+json"


class FakeStore:
    """Stand-in for ``StoreClient`` backed by an in-memory rdflib graph."""

    def __init__(self, graph: Graph):
        self.graph = graph

    def select(self, query: str) -> dict:
        _, body = self.raw(query, SPARQL_JSON)
        payload = json.loads(body)
        if "boolean" in payload:
            return {"columns": [], "rows": [], "boolean": payload["boolean"]}
        columns = payload["head"]["vars"]
        return {
            "columns": columns,
            "rows": [
                [binding["value"] if (binding := row.get(name)) else None for name in columns]
                for row in payload["results"]["bindings"]
            ],
        }

    def raw(self, query: str, accept: str) -> tuple[str, bytes]:
        result = self.graph.query(query)
        if result.type == "ASK":
            return SPARQL_JSON, json.dumps({"boolean": result.askAnswer}).encode("utf-8")
        if result.type in {"CONSTRUCT", "DESCRIBE"}:
            return "text/turtle", result.graph.serialize(format="turtle").encode("utf-8")
        columns = [str(var) for var in (result.vars or ())]
        payload = {
            "head": {"vars": columns},
            "results": {
                "bindings": [
                    {
                        name: {"type": "literal", "value": str(row[var])}
                        for name, var in zip(columns, result.vars)
                        if row[var] is not None
                    }
                    for row in result
                ]
            },
        }
        return SPARQL_JSON, json.dumps(payload).encode("utf-8")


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
