"""Offline pySHACL conformance gate for the graph built from the fixture."""

from pathlib import Path

import pytest
from rdflib import Graph

from pipeline.build_graph import (
    build_graph,
    normalize_rows,
    read_wikidata_csv,
    serialize_graph,
)
from validation import validate_graph

FIXTURE = Path(__file__).parent / "fixtures" / "wikidata_employment.csv"


@pytest.fixture(scope="module")
def graph():
    return build_graph(normalize_rows(read_wikidata_csv(FIXTURE)))


def test_built_graph_conforms_with_zero_violations_and_warnings(graph):
    report = validate_graph(graph)

    assert report["violationCount"] == 0, report["results"]
    assert report["warningCount"] == 0, report["results"]
    assert report["conforms"] is True


def test_serialized_turtle_also_conforms(graph):
    reparsed = Graph().parse(data=serialize_graph(graph), format="turtle")

    report = validate_graph(reparsed)

    assert report["violationCount"] == 0, report["results"]
    assert report["warningCount"] == 0, report["results"]
