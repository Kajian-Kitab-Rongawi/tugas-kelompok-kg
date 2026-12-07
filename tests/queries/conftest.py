from pathlib import Path

import pytest
from rdflib import Graph, Literal, Namespace

from queries import bind_query

ROOT = Path(__file__).resolve().parents[2]
HR = Namespace("https://example.org/hr#")


def _value(term):
    """Literals become Python values; IRIs stay URIRef so they compare with HR terms."""
    return term.toPython() if isinstance(term, Literal) else term


@pytest.fixture(scope="session")
def ontology():
    return Graph().parse(ROOT / "ontology" / "hr.ttl", format="turtle")


@pytest.fixture(scope="session")
def people():
    return Graph().parse(ROOT / "tests" / "queries" / "fixtures" / "people.ttl", format="turtle")


@pytest.fixture(scope="session")
def run(people):
    """Run a named query with bound parameters; return rows as dicts of Python values."""

    def _run(name, **params):
        result = people.query(bind_query(name, **params))
        return [
            {var: _value(row[var]) for var in map(str, result.vars)}
            for row in result
        ]

    return _run
