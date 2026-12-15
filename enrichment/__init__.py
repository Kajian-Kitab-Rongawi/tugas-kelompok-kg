"""Skill-to-Wikidata enrichment: cache loading and triple building.

Spec: specs/SPEC-enrichment.md.
"""

from __future__ import annotations

import csv
import re
from dataclasses import dataclass
from pathlib import Path

from rdflib import Graph, Literal, Namespace, RDF, RDFS, URIRef
from rdflib.namespace import OWL

HR = Namespace("https://example.org/hr#")
WIKIDATA_ENTITY = "http://www.wikidata.org/entity/"
CACHE_COLUMNS = (
    "skill_label",
    "qid",
    "wikidata_label",
    "description",
    "revision",
    "retrieved",
)
_QID = re.compile(r"Q[1-9][0-9]*")


@dataclass(frozen=True)
class CacheRow:
    skill_label: str
    qid: str
    wikidata_label: str = ""
    description: str = ""
    revision: str = ""
    retrieved: str = ""

    @property
    def item(self) -> URIRef:
        return URIRef(WIKIDATA_ENTITY + self.qid)


def _invalid(row: int, column: str, message: str) -> ValueError:
    return ValueError(f"row {row}, column '{column}': {message}")


def load_cache(path: Path) -> dict[str, CacheRow]:
    """Read and validate the tracked skill cache."""
    rows: dict[str, CacheRow] = {}
    with path.open(newline="", encoding="utf-8") as handle:
        reader = csv.DictReader(handle)
        headers = tuple(reader.fieldnames or ())
        for column in CACHE_COLUMNS:
            if column not in headers:
                raise _invalid(1, column, "missing required column")
        extra = next((column for column in headers if column not in CACHE_COLUMNS), None)
        if extra is not None:
            raise _invalid(1, extra, "unknown column")
        if len(headers) != len(CACHE_COLUMNS):
            raise _invalid(1, "skill_label", "duplicate column")
        for row_number, row in enumerate(reader, start=2):
            if None in row:
                raise ValueError(f"row {row_number}: too many columns")
            label = row["skill_label"]
            if not label:
                raise _invalid(row_number, "skill_label", "skill_label is required")
            if label in rows:
                raise _invalid(row_number, "skill_label", f"duplicate skill_label {label!r}")
            qid = row["qid"]
            if not qid:
                raise _invalid(row_number, "qid", "qid is required")
            if not _QID.fullmatch(qid):
                raise _invalid(row_number, "qid", f"qid must match Q[1-9][0-9]*, not {qid!r}")
            rows[label] = CacheRow(
                skill_label=label,
                qid=qid,
                wikidata_label=row.get("wikidata_label") or "",
                description=row.get("description") or "",
                revision=row.get("revision") or "",
                retrieved=row.get("retrieved") or "",
            )
    return rows


def enrich_graph(graph: Graph, cache: dict[str, CacheRow]) -> tuple[Graph, list[str], list[str]]:
    """Return a copy of ``graph`` with matched skills linked to Wikidata.

    Also returns the sorted matched and unmatched skill labels.
    """
    enriched = Graph()
    enriched += graph
    matched: set[str] = set()
    unmatched: list[str] = []
    for skill in sorted(graph.subjects(RDF.type, HR.Skill), key=str):
        label = graph.value(skill, RDFS.label)
        if label is None:
            unmatched.append(str(skill))
            continue
        text = str(label)
        row = cache.get(text)
        if row is None:
            unmatched.append(text)
            continue
        enriched.add((skill, OWL.sameAs, row.item))
        if row.description:
            enriched.add((skill, RDFS.comment, Literal(row.description)))
        matched.add(text)
    return enriched, sorted(matched), sorted(unmatched)
