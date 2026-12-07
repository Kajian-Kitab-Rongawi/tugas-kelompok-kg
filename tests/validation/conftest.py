from pathlib import Path

import pytest
from rdflib import Graph, URIRef
from rdflib.namespace import SH

from validation import SHAPES_PATH, validate_graph

ROOT = Path(__file__).resolve().parents[2]


@pytest.fixture(scope="session")
def shapes():
    return Graph().parse(SHAPES_PATH, format="turtle")


@pytest.fixture(scope="session")
def ontology():
    return Graph().parse(ROOT / "ontology" / "hr.ttl", format="turtle")


@pytest.fixture
def people():
    return Graph().parse(ROOT / "tests" / "queries" / "fixtures" / "people.ttl", format="turtle")


@pytest.fixture(scope="session")
def check():
    """Validate a data graph; return (conforms, sorted unique [(shape, severity, focusNode)])."""

    def _check(data):
        report = validate_graph(data)
        rows = sorted(
            {
                (URIRef(r["shape"]), SH[r["severity"]], URIRef(r["focusNode"]))
                for r in report["results"]
            }
        )
        return report["conforms"], rows

    return _check
