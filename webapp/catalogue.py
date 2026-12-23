"""Saved-query metadata and read-only execution for the console (spec: SPEC-web-app.md)."""

import datetime
import re
from dataclasses import dataclass

from rdflib import Literal, URIRef
from rdflib.namespace import XSD

import queries
from webapp.entity import validate_iri
from webapp.graph import SPARQL_JSON, StoreClient, StoreResponseError, parse_sparql_json

ACCEPT = "application/sparql-results+json, text/turtle;q=0.9"
TURTLE = "text/turtle"
_ISO_DATE = re.compile(r"\d{4}-\d{2}-\d{2}")


@dataclass(frozen=True)
class ParamInfo:
    name: str
    label: str
    type: str
    required: bool
    example: str

    def as_dict(self) -> dict:
        return {
            "name": self.name,
            "label": self.label,
            "type": self.type,
            "required": self.required,
            "example": self.example,
        }


@dataclass(frozen=True)
class QueryInfo:
    name: str
    label: str
    params: tuple[ParamInfo, ...]

    def as_dict(self) -> dict:
        return {"name": self.name, "label": self.label, "params": [p.as_dict() for p in self.params]}


EMPLOYEE_X = "https://example.org/hr#employee-Q100511081"
EMPLOYEE_Y = "https://example.org/hr#employee-Q100437360"
# CQ3's reporting path needs two employees inside the same reporting tree; these are.
REPORTING_X = "https://example.org/hr#employee-Q84948572"
REPORTING_Y = "https://example.org/hr#employee-Q102398887"

CATALOGUE: dict[str, QueryInfo] = {
    "cq1_reports_to": QueryInfo(
        "cq1_reports_to",
        "CQ1 — who reports to a manager",
        (
            ParamInfo("manager", "Manager IRI", "iri", True, "https://example.org/hr#employee-Q67217808"),
        ),
    ),
    "cq2_company_experience": QueryInfo(
        "cq2_company_experience",
        "CQ2 — experience at a company",
        (
            ParamInfo("company", "Company IRI", "iri", True, "https://example.org/hr#company-Q34433"),
            ParamInfo("minYears", "Minimum years", "int", False, "3"),
            ParamInfo("role", "Job title contains", "string", False, ""),
            ParamInfo("asOf", "As of date", "date", False, ""),
        ),
    ),
    "cq3_reporting_path": QueryInfo(
        "cq3_reporting_path",
        "CQ3 — reporting path between two employees",
        (
            ParamInfo("employeeX", "First employee IRI", "iri", True, REPORTING_X),
            ParamInfo("employeeY", "Second employee IRI", "iri", True, REPORTING_Y),
        ),
    ),
    "cq3_shared_projects": QueryInfo(
        "cq3_shared_projects",
        "CQ3 — projects two employees share",
        (
            ParamInfo("employeeX", "First employee IRI", "iri", True, EMPLOYEE_X),
            ParamInfo("employeeY", "Second employee IRI", "iri", True, EMPLOYEE_Y),
        ),
    ),
    "cq4_overlapping_employment": QueryInfo(
        "cq4_overlapping_employment",
        "CQ4 — overlapping employment",
        (
            ParamInfo("employee", "Employee IRI", "iri", True, EMPLOYEE_X),
            ParamInfo("other", "Other employee IRI", "iri", False, ""),
            ParamInfo("asOf", "As of date", "date", False, ""),
        ),
    ),
    "cq5_succession_candidates": QueryInfo(
        "cq5_succession_candidates",
        "CQ5 — succession candidates for a key position",
        (
            ParamInfo("position", "Key position IRI", "iri", True, "https://example.org/hr#position-analyst"),
            ParamInfo("asOf", "As of date", "date", False, ""),
        ),
    ),
}

# An update keyword outside a string literal, IRI, or comment. Residual false positives
# are possible (a variable named ?with); the real store rejects updates anyway, this
# only turns them into a 400.
_UPDATE = re.compile(r"\b(INSERT|DELETE|LOAD|CLEAR|DROP|CREATE|ADD|MOVE|COPY|WITH)\b", re.IGNORECASE)
_TOKEN = re.compile(
    r'(?P<string>"""(?:\\.|[^\\])*?"""'
    r"|'''(?:\\.|[^\\])*?'''"
    r'|"(?:[^"\\]|\\.)*"'
    r"|'(?:[^'\\]|\\.)*')"
    r"|(?P<iri><[^<>\s]*>)"
    r"|(?P<comment>#[^\n]*)",
    re.DOTALL,
)


def describe() -> dict:
    """Return the catalogue as JSON for the console's picker."""
    return {
        "queries": [
            {**info.as_dict(), "sparql": queries.load_query(info.name)}
            for info in CATALOGUE.values()
        ]
    }


def _coerce(param: ParamInfo, raw: str) -> URIRef | Literal | int:
    if param.type == "iri":
        return validate_iri(raw)
    if param.type == "int":
        try:
            return int(raw)
        except ValueError as exc:
            raise ValueError(f"{param.name} must be an integer, not {raw!r}") from exc
    if param.type == "date":
        if not _ISO_DATE.fullmatch(raw):
            raise ValueError(f"{param.name} must be an ISO date (YYYY-MM-DD), not {raw!r}")
        try:
            parsed = datetime.date.fromisoformat(raw)
        except ValueError as exc:
            raise ValueError(f"{param.name} must be an ISO date, not {raw!r}") from exc
        return Literal(parsed.isoformat(), datatype=XSD.date)
    return Literal(raw)


def bind(name: str, values: dict[str, str]) -> str:
    """Return the named query with ``values`` coerced by the catalogue's types."""
    info = CATALOGUE.get(name)
    if info is None:
        raise ValueError(f"unknown query {name!r}")
    known = {param.name for param in info.params}
    unknown = sorted(set(values) - known)
    if unknown:
        raise ValueError(f"unknown parameter(s) for {name}: {', '.join(unknown)}")

    bound = {}
    for param in info.params:
        raw = values.get(param.name, "").strip()
        if not raw:
            if param.required:
                raise ValueError(f"missing required parameter {param.name}")
            continue
        bound[param.name] = _coerce(param, raw)
    return queries.bind_query(name, **bound)


def looks_like_update(query: str) -> bool:
    """True if an update keyword appears outside a string literal, IRI, or comment."""
    return _UPDATE.search(_mask_tokens(query)) is not None


def _mask_tokens(query: str) -> str:
    def replace(match: re.Match[str]) -> str:
        if match.lastgroup == "string":
            return '""'
        if match.lastgroup == "iri":
            return "<>"
        return ""

    return _TOKEN.sub(replace, query)


def execute(client: StoreClient, query: str) -> dict:
    """Run ``query`` and classify the store's answer by its Content-Type."""
    content_type, body = client.raw(query, ACCEPT)
    media = content_type.split(";")[0].strip().lower()
    if media == SPARQL_JSON:
        return parse_sparql_json(content_type, body)
    if media == TURTLE:
        return {"kind": "graph", "contentType": TURTLE, "data": body.decode("utf-8", "replace")}
    raise StoreResponseError(f"the store answered {content_type!r}; expected SPARQL JSON or Turtle")


def run(client: StoreClient, name: str, values: dict[str, str]) -> dict:
    """Bind and execute a catalogue query."""
    return execute(client, bind(name, values))
