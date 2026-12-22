"""Typed response shapes for the web API (spec: specs/SPEC-web-app.md)."""

from typing import Literal, Union
from typing_extensions import TypedDict


class HealthResponse(TypedDict):
    status: Literal["ok"]
    store: Literal["ok", "unreachable"]


class EntityRef(TypedDict):
    iri: str
    label: str | None


class SearchResult(TypedDict):
    iri: str
    label: str
    type: str


class SearchResponse(TypedDict):
    results: list[SearchResult]
    truncated: bool


class Position(TypedDict):
    iri: str
    label: str | None
    isKeyPosition: bool


class Employment(TypedDict):
    iri: str
    company: EntityRef | None
    jobTitle: str | None
    startDate: str | None
    endDate: str | None
    isManagerial: bool | None
    position: Position | None


class Project(TypedDict):
    iri: str
    label: str | None
    isLead: bool


class EntityResponse(TypedDict):
    iri: str
    label: str | None
    types: list[str]
    wikidataId: str | None
    belongsTo: EntityRef | None
    employments: list[Employment]
    skills: list[EntityRef]
    projects: list[Project]
    manager: EntityRef | None
    reports: list[EntityRef]
    reportingChain: list[EntityRef]


class NeighbourhoodNode(TypedDict):
    id: str
    label: str | None
    type: str | None


class NeighbourhoodEdge(TypedDict):
    source: str
    target: str
    predicate: str


class NeighbourhoodResponse(TypedDict):
    nodes: list[NeighbourhoodNode]
    edges: list[NeighbourhoodEdge]
    truncated: bool


class ParamInfo(TypedDict):
    name: str
    label: str
    type: Literal["iri", "string", "int", "date"]
    required: bool
    example: str


class QueryInfo(TypedDict):
    name: str
    label: str
    params: list[ParamInfo]
    sparql: str


class QueriesResponse(TypedDict):
    queries: list[QueryInfo]


class BindingsResult(TypedDict):
    kind: Literal["bindings"]
    columns: list[str]
    rows: list[list[str | None]]


class BooleanResult(TypedDict):
    kind: Literal["boolean"]
    value: bool


class GraphResult(TypedDict):
    kind: Literal["graph"]
    contentType: str
    data: str


QueryResult = Union[BindingsResult, BooleanResult, GraphResult]


class QualityResult(TypedDict):
    shape: str
    severity: Literal["Violation", "Warning", "Info"]
    focusNode: str | None
    focusLabel: str | None
    path: str | None
    value: str | None
    message: str | None


class QualityReport(TypedDict):
    conforms: bool
    violationCount: int
    warningCount: int
    results: list[QualityResult]
