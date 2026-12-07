from pathlib import Path

import pytest
from pyshacl import validate
from rdflib import Graph, Namespace
from rdflib.namespace import RDF, SH

ROOT = Path(__file__).resolve().parents[2]
HRSH = Namespace("https://example.org/hr/shapes#")


@pytest.fixture(scope="session")
def shapes():
    return Graph().parse(ROOT / "shapes" / "hr-shapes.ttl", format="turtle")


@pytest.fixture(scope="session")
def ontology():
    return Graph().parse(ROOT / "ontology" / "hr.ttl", format="turtle")


def _top_level_shape(shapes, source):
    """Map a result's source shape (possibly a nested property shape) to its catalogue node shape."""
    if (source, RDF.type, SH.NodeShape) in shapes:
        return source
    parent = shapes.value(predicate=SH.property, object=source)
    if parent is None:
        raise AssertionError(f"Result has unknown source shape {source!r}")
    return parent


@pytest.fixture(scope="session")
def check(shapes):
    """Validate a data graph offline; return (conforms, sorted [(shape, severity, focusNode)])."""

    def _check(data):
        conforms, results, _ = validate(
            data,
            shacl_graph=shapes,
            inference="none",
            allow_warnings=True,
            advanced=False,
        )
        rows = sorted(
            {
                (
                    _top_level_shape(shapes, results.value(r, SH.sourceShape)),
                    results.value(r, SH.resultSeverity),
                    results.value(r, SH.focusNode),
                )
                for r in results.subjects(RDF.type, SH.ValidationResult)
            }
        )
        return conforms, rows

    return _check
