from pathlib import Path

import pytest
from rdflib import Graph

ROOT = Path(__file__).resolve().parents[2]


@pytest.fixture
def ontology():
    return Graph().parse(ROOT / "ontology" / "hr.ttl", format="turtle")


@pytest.fixture
def sample():
    return Graph().parse(ROOT / "ontology" / "examples" / "sample.ttl", format="turtle")
