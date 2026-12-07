"""Named SPARQL queries for CQ1-CQ5 and their parameter binding.

Each ``queries/<name>.rq`` file declares its parameters in one ``VALUES`` line that
directly follows a ``# @params`` comment inside the outer ``WHERE``. The line holds
example values so the file runs as-is in a SPARQL console; ``UNDEF`` marks an
optional parameter. ``bind_query`` rewrites that line with caller-supplied values.
"""

import re
from pathlib import Path

from rdflib.term import Literal, Node

QUERY_DIR = Path(__file__).resolve().parent

# An rdflib term, or a plain str/int that is wrapped in a Literal. Pass IRIs as URIRef.
ParamValue = Node | str | int

_NAME = re.compile(r"[a-z0-9_]+")
_PARAMS_MARKER = "# @params"
_VALUES = re.compile(
    r"^(?P<indent>\s*)VALUES\s+(?:\((?P<vars>[^)]*)\)|(?P<var>\?\w+))\s*"
    r"\{\s*(?:\((?P<row>[^)]*)\)|(?P<value>[^}]*?))\s*\}\s*$"
)
# A literal with optional datatype or language tag, or any other non-space token.
_TOKEN = re.compile(r'"(?:[^"\\]|\\.)*"(?:\^\^\S+|@[\w-]+)?|\S+')


def load_query(name: str) -> str:
    """Return the text of ``queries/<name>.rq``."""
    if not _NAME.fullmatch(name):
        raise ValueError(f"invalid query name {name!r}")
    path = QUERY_DIR / f"{name}.rq"
    if not path.is_file():
        raise ValueError(f"unknown query {name!r}")
    return path.read_text(encoding="utf-8")


def bind_query(name: str, **params: ParamValue) -> str:
    """Return the named query with its parameter block bound to ``params``."""
    return bind_text(load_query(name), **params)


def _term(name: str, value: ParamValue) -> Node:
    # Check Node first: URIRef and Literal are str subclasses and must pass through as-is.
    if isinstance(value, Node):
        return value
    if isinstance(value, (str, int)):
        return Literal(value)
    raise TypeError(f"parameter {name!r} must be an rdflib term, str, or int, not {type(value).__name__}")


def bind_text(text: str, **params: ParamValue) -> str:
    """Bind the ``# @params`` block of a query text.

    Parameters whose example value is ``UNDEF`` are optional and stay ``UNDEF`` when
    omitted; all others are required. Unknown or missing required names raise
    ``ValueError``. A plain ``str`` or ``int`` is wrapped in a ``Literal``; pass an IRI
    as a ``URIRef`` and a typed value such as a date as a ``Literal``.
    """
    lines = text.splitlines()
    markers = [i for i, line in enumerate(lines) if line.strip() == _PARAMS_MARKER]
    if len(markers) != 1 or markers[0] + 1 >= len(lines):
        raise ValueError("query must contain exactly one '# @params' line followed by VALUES")
    index = markers[0] + 1
    match = _VALUES.match(lines[index])
    if not match:
        raise ValueError("the line after '# @params' must be a single-row VALUES clause")

    names = (match["vars"] or match["var"]).split()
    defaults = _TOKEN.findall(match["row"] if match["row"] is not None else match["value"])
    if len(names) != len(defaults) or not all(n.startswith("?") for n in names):
        raise ValueError("VALUES parameter names and example values do not line up")
    names = [n[1:] for n in names]

    unknown = sorted(set(params) - set(names))
    if unknown:
        raise ValueError(f"unknown parameter(s): {', '.join(unknown)}")
    missing = [n for n, d in zip(names, defaults) if d != "UNDEF" and n not in params]
    if missing:
        raise ValueError(f"missing required parameter(s): {', '.join(missing)}")

    values = [_term(n, params[n]).n3() if n in params else "UNDEF" for n in names]
    variables = " ".join(f"?{n}" for n in names)
    lines[index] = f"{match['indent']}VALUES ({variables}) {{ ({' '.join(values)}) }}"
    return "\n".join(lines) + ("\n" if text.endswith("\n") else "")
