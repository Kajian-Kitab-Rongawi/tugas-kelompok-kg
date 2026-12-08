from pathlib import Path

import pytest
from rdflib import Graph

ROOT = Path(__file__).resolve().parents[2]


@pytest.mark.parametrize(
    "path",
    [
        "ontology/examples/sample.ttl",
        "tests/queries/fixtures/people.ttl",
    ],
)
def test_valid_fixture_has_no_results(check, path):
    conforms, rows = check(Graph().parse(ROOT / path, format="turtle"))
    assert conforms
    assert rows == []
