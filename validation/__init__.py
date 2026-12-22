"""Offline SHACL validation of the HR graph (specs/SPEC-shacl-validation.md)."""

import threading
from functools import cache
from pathlib import Path

from pyshacl import validate
from rdflib import BNode, Graph, Literal, URIRef
from rdflib.namespace import RDF, RDFS, SH

ROOT = Path(__file__).resolve().parents[1]
SHAPES_PATH = ROOT / "shapes" / "hr-shapes.ttl"
DEMO_PATH = ROOT / "shapes" / "demo-violations.ttl"

_SEVERITY_ORDER = {"Violation": 0, "Warning": 1, "Info": 2}
_LOCK = threading.Lock()


@cache
def _shapes() -> Graph:
    return Graph().parse(SHAPES_PATH, format="turtle")


@cache
def _demo() -> Graph:
    return Graph().parse(DEMO_PATH, format="turtle")


def _top_level_shape(source) -> URIRef:
    """Map a result's source shape (possibly a nested property shape) to its catalogue node shape."""
    shapes = _shapes()
    if (source, RDF.type, SH.NodeShape) in shapes:
        return source
    parent = shapes.value(predicate=SH.property, object=source)
    if parent is None:
        raise ValueError(f"Validation result has an unknown source shape: {source!r}")
    return parent


def _path(results: Graph, node) -> str | None:
    if node is None:
        return None
    if isinstance(node, BNode):
        inverse = results.value(node, SH.inversePath)
        return f"^{inverse}" if inverse is not None else None
    return str(node)


def _text(term) -> str | None:
    if term is None:
        return None
    return str(term) if isinstance(term, (Literal, URIRef)) else term.n3()


def validate_graph(data_graph: Graph, demo: bool = False) -> dict:
    """Validate ``data_graph`` against the committed shapes and return the JSON report.

    With ``demo=True`` the demo violations are added to an in-memory copy;
    ``data_graph`` itself is never modified. No inference and no network access.
    Calls are serialized because rdflib's SPARQL parser is not thread-safe.
    """
    with _LOCK:
        data = data_graph
        if demo:
            data = Graph()
            data += data_graph
            data += _demo()

        conforms, results, _ = validate(
            data,
            shacl_graph=_shapes(),
            inference="none",
            allow_warnings=True,
            advanced=False,
        )

        rows = []
        for result in results.subjects(RDF.type, SH.ValidationResult):
            focus = results.value(result, SH.focusNode)
            label = data.value(focus, RDFS.label)
            rows.append(
                {
                    "shape": str(_top_level_shape(results.value(result, SH.sourceShape))),
                    "severity": results.value(result, SH.resultSeverity).fragment,
                    "focusNode": _text(focus),
                    "focusLabel": str(label) if label is not None else None,
                    "path": _path(results, results.value(result, SH.resultPath)),
                    "value": _text(results.value(result, SH.value)),
                    "message": _text(results.value(result, SH.resultMessage)),
                }
            )

    rows.sort(
        key=lambda r: (
            _SEVERITY_ORDER.get(r["severity"], 9),
            r["shape"],
            r["focusNode"],
            r["path"] or "",
            r["value"] or "",
        )
    )
    return {
        "conforms": bool(conforms),
        "violationCount": sum(r["severity"] == "Violation" for r in rows),
        "warningCount": sum(r["severity"] == "Warning" for r in rows),
        "results": rows,
    }
