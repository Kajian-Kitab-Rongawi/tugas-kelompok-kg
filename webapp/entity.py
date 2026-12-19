"""SPARQL for the entity-facing reads (spec: specs/SPEC-web-app.md).

Every value that reaches a query is either a validated ``URIRef`` or a ``Literal``
serialised by rdflib, never raw user text.
"""

import re
from string import Template

from rdflib import Literal, URIRef

IRI_PATTERN = re.compile(r"^https://example\.org/hr#[A-Za-z0-9_.-]+$")
WIKIDATA_ID = re.compile(r"-(Q\d+)$")
WIKIDATA_TYPES = {"Employee", "Company"}
WIKIDATA_ITEM = re.compile(r"^http://www\.wikidata\.org/entity/(Q[1-9][0-9]*)$")
HR_NAMESPACE = "https://example.org/hr#"
DEFAULT_LIMIT = 20
MAX_LIMIT = 100
MAX_NEIGHBOURS = 100
LABELLED_TYPES = ("Employee", "Company", "Project", "Skill", "Position", "OrgUnit")

_PREFIXES = """PREFIX hr:   <https://example.org/hr#>
PREFIX owl:  <http://www.w3.org/2002/07/owl#>
PREFIX rdf:  <http://www.w3.org/1999/02/22-rdf-syntax-ns#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
"""


class EntityNotFound(Exception):
    """The IRI is well-formed but no such node exists."""


_SEARCH = Template("""
PREFIX hr:   <https://example.org/hr#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>

SELECT ?entity ?label ?type
WHERE {
  VALUES ?type { $types }
  ?entity a ?type ;
          rdfs:label ?label .
  FILTER (CONTAINS(LCASE(STR(?label)), LCASE($q)))
  BIND (IF(STRSTARTS(LCASE(STR(?label)), LCASE($q)), 0, 1) AS ?rank)
}
ORDER BY ?rank LCASE(?label) ?entity
LIMIT $limit
""")

_NODE = Template(
    _PREFIXES
    + """
SELECT ?type ?label
WHERE {
  VALUES ?entity { $iri }
  ?entity a ?type .
  OPTIONAL { ?entity rdfs:label ?label }
}
"""
)

_BELONGS_TO = Template(
    _PREFIXES
    + """
SELECT ?unit ?unitLabel
WHERE {
  VALUES ?entity { $iri }
  ?entity hr:belongsTo ?unit .
  OPTIONAL { ?unit rdfs:label ?unitLabel }
}
ORDER BY ?unit
"""
)

_EMPLOYMENTS = Template(
    _PREFIXES
    + """
SELECT ?employment ?company ?companyLabel ?jobTitle ?startDate ?endDate ?isManagerial
       ?position ?positionLabel ?isKeyPosition
WHERE {
  VALUES ?entity { $iri }
  ?entity hr:hasEmployment ?employment .
  OPTIONAL { ?employment hr:atCompany ?company . OPTIONAL { ?company rdfs:label ?companyLabel } }
  OPTIONAL { ?employment hr:jobTitle ?jobTitle }
  OPTIONAL { ?employment hr:startDate ?startDate }
  OPTIONAL { ?employment hr:endDate ?endDate }
  OPTIONAL { ?employment hr:isManagerial ?isManagerial }
  OPTIONAL {
    ?employment hr:hasPosition ?position .
    OPTIONAL { ?position rdfs:label ?positionLabel }
    OPTIONAL { ?position hr:isKeyPosition ?isKeyPosition }
  }
}
"""
)

_SKILLS = Template(
    _PREFIXES
    + """
SELECT ?skill ?label
WHERE {
  VALUES ?entity { $iri }
  ?entity hr:hasSkill ?skill .
  OPTIONAL { ?skill rdfs:label ?label }
}
ORDER BY LCASE(?label) ?skill
"""
)

_PROJECTS = Template(
    _PREFIXES
    + """
SELECT ?project ?label ?lead
WHERE {
  VALUES ?entity { $iri }
  ?entity hr:collaboratedOn ?project .
  OPTIONAL { ?project rdfs:label ?label }
  OPTIONAL { ?project hr:hasLead ?lead }
}
ORDER BY LCASE(?label) ?project
"""
)

_SAME_AS = Template(
    _PREFIXES
    + """
SELECT ?item
WHERE {
  VALUES ?entity { $iri }
  ?entity owl:sameAs ?item .
  FILTER (isIRI(?item))
}
"""
)

_REPORTING = Template(
    _PREFIXES
    + """
SELECT ?person ?personLabel ?manager ?managerLabel
WHERE {
  ?person hr:reportsTo ?manager .
  OPTIONAL { ?person rdfs:label ?personLabel }
  OPTIONAL { ?manager rdfs:label ?managerLabel }
}
"""
)

_NEIGHBOURS = Template(
    _PREFIXES
    + """
SELECT ?predicate ?other ?direction ?otherLabel ?otherType
WHERE {
  VALUES ?entity { $iri }
  { ?entity ?predicate ?other . BIND("out" AS ?direction) }
  UNION
  { ?other ?predicate ?entity . BIND("in" AS ?direction) }
  FILTER (isIRI(?other) && STRSTARTS(STR(?other), "$namespace"))
  FILTER (?predicate != rdf:type)
  OPTIONAL { ?other rdfs:label ?otherLabel }
  OPTIONAL { ?other a ?otherType }
}
"""
)



def validate_iri(iri: str) -> URIRef:
    """Accept only an IRI in the HR namespace, so it cannot alter a query."""
    if not IRI_PATTERN.fullmatch(iri):
        raise ValueError(f"not an HR IRI: {iri!r}")
    return URIRef(iri)


def search(client, q: str, limit: int = DEFAULT_LIMIT) -> dict:
    """Return labelled entities whose label contains ``q``; prefix matches rank first."""
    text = q.strip()
    if not text:
        return {"results": [], "truncated": False}
    limit = max(1, min(limit, MAX_LIMIT))
    query = _SEARCH.substitute(
        types=" ".join(f"hr:{name}" for name in LABELLED_TYPES),
        q=Literal(text).n3(),
        limit=limit + 1,
    )
    rows = client.select(query)["rows"]
    return {
        "results": [
            {"iri": iri, "label": label, "type": type_iri.rsplit("#", 1)[-1]}
            for iri, label, type_iri in rows[:limit]
        ],
        "truncated": len(rows) > limit,
    }


def _ref(iri: str | None, label: str | None) -> dict | None:
    return {"iri": iri, "label": label} if iri else None


def _wikidata_id(client, iri: str, subject: str, types: list[str]) -> str | None:
    """Employee and Company: the QID in the IRI. Skill: the QID of its Wikidata ``owl:sameAs``."""
    if WIKIDATA_TYPES.intersection(types):
        match = WIKIDATA_ID.search(iri)
        return match.group(1) if match else None
    if "Skill" in types:
        qids = [
            match.group(1)
            for (item,) in client.select(_SAME_AS.substitute(iri=subject))["rows"]
            if (match := WIKIDATA_ITEM.fullmatch(item))
        ]
        # Several links are not expected; the lowest number keeps the answer deterministic.
        return min(qids, key=lambda qid: int(qid[1:]), default=None)
    return None


def _employments(rows: list[list[str | None]]) -> list[dict]:
    employments = []
    for (
        employment,
        company,
        company_label,
        title,
        start,
        end,
        managerial,
        position,
        position_label,
        is_key,
    ) in rows:
        employments.append(
            {
                "iri": employment,
                "company": _ref(company, company_label),
                "jobTitle": title,
                "startDate": start,
                "endDate": end,
                "isManagerial": None if managerial is None else managerial == "true",
                "position": None
                if position is None
                else {
                    "iri": position,
                    "label": position_label,
                    "isKeyPosition": is_key == "true",
                },
            }
        )
    # Ongoing first, then newest start first; two stable sorts keep both rules explicit.
    employments.sort(key=lambda row: row["startDate"] or "", reverse=True)
    employments.sort(key=lambda row: row["endDate"] is not None)
    return employments


def _projects(rows: list[list[str | None]], iri: str) -> list[dict]:
    leads: dict[str, set[str]] = {}
    labels: dict[str, str | None] = {}
    for project, label, lead in rows:
        labels[project] = label
        leads.setdefault(project, set())
        if lead:
            leads[project].add(lead)
    return [
        {"iri": project, "label": labels[project], "isLead": iri in leads[project]}
        for project in labels
    ]


def _reporting(rows: list[list[str | None]], iri: str) -> tuple[dict | None, list[dict], list[dict]]:
    """Walk the reporting forest around ``iri``.

    shortcut: the whole ``hr:reportsTo`` relation is fetched, not just one path.
    It is 12 triples in the snapshot; if the forest passes ~10k edges, replace this
    with a per-hop query or a bounded property-path ladder.
    """
    manager_of: dict[str, str] = {}
    person_labels: dict[str, str | None] = {}
    manager_labels: dict[str, str | None] = {}
    for person, person_label, manager, manager_label in rows:
        manager_of[person] = manager
        person_labels[person] = person_label
        manager_labels[manager] = manager_label

    chain: list[dict] = []
    seen = {iri}
    current = iri
    while (manager := manager_of.get(current)) is not None and manager not in seen:
        seen.add(manager)
        chain.append({"iri": manager, "label": manager_labels.get(manager)})
        current = manager

    reports = sorted(
        (
            {"iri": person, "label": person_labels.get(person)}
            for person, manager in manager_of.items()
            if manager == iri
        ),
        key=lambda ref: ((ref["label"] or "").lower(), ref["iri"]),
    )
    return (chain[0] if chain else None), reports, chain


def entity_detail(client, iri: str) -> dict:
    """Return everything the entity page renders for ``iri``."""
    subject = validate_iri(iri).n3()
    node_rows = client.select(_NODE.substitute(iri=subject))["rows"]
    if not node_rows:
        raise EntityNotFound(iri)

    types = sorted({type_iri.rsplit("#", 1)[-1] for type_iri, _ in node_rows})
    label = next((row_label for _, row_label in node_rows if row_label), None)
    unit = client.select(_BELONGS_TO.substitute(iri=subject))["rows"]
    manager, reports, chain = _reporting(
        client.select(_REPORTING.substitute(iri=subject))["rows"], iri
    )

    return {
        "iri": iri,
        "label": label,
        "types": types,
        "wikidataId": _wikidata_id(client, iri, subject, types),
        "belongsTo": _ref(*unit[0]) if unit else None,
        "employments": _employments(client.select(_EMPLOYMENTS.substitute(iri=subject))["rows"]),
        "skills": [
            {"iri": skill, "label": skill_label}
            for skill, skill_label in client.select(_SKILLS.substitute(iri=subject))["rows"]
        ],
        "projects": _projects(
            client.select(_PROJECTS.substitute(iri=subject))["rows"], iri
        ),
        "manager": manager,
        "reports": reports,
        "reportingChain": chain,
    }


def neighbourhood(client, iri: str, max_nodes: int = MAX_NEIGHBOURS) -> dict:
    """Return the depth-1 nodes and edges around ``iri``, capped at ``max_nodes``.

    Literal neighbours are not drawn, and neither are IRIs outside the HR namespace
    (such as a skill's ``owl:sameAs`` Wikidata item): the entity page cannot open them.
    """
    subject = validate_iri(iri).n3()
    node_rows = client.select(_NODE.substitute(iri=subject))["rows"]
    if not node_rows:
        raise EntityNotFound(iri)

    centre = {
        "id": iri,
        "label": next((label for _, label in node_rows if label), None),
        "type": min(row_type for row_type, _ in node_rows).rsplit("#", 1)[-1],
    }

    labels: dict[str, str | None] = {}
    types: dict[str, set[str]] = {}
    edges: set[tuple[str, str, str]] = set()
    for predicate, other, direction, other_label, other_type in client.select(
        _NEIGHBOURS.substitute(iri=subject, namespace=HR_NAMESPACE)
    )["rows"]:
        if other == iri:
            continue
        labels[other] = labels.get(other) or other_label
        types.setdefault(other, set())
        if other_type:
            types[other].add(other_type)
        source, target = (iri, other) if direction == "out" else (other, iri)
        edges.add((source, predicate, target))

    neighbours = sorted(
        (
            {
                "id": node,
                "label": labels[node],
                "type": min((t.rsplit("#", 1)[-1] for t in types[node]), default=None),
            }
            for node in labels
        ),
        key=lambda node: ((node["label"] or "").lower(), node["id"]),
    )
    kept = neighbours[: max(0, max_nodes - 1)]
    kept_ids = {iri} | {node["id"] for node in kept}

    return {
        "nodes": [centre, *kept],
        "edges": [
            {"source": source, "target": target, "predicate": predicate}
            for source, predicate, target in sorted(edges)
            if source in kept_ids and target in kept_ids
        ],
        "truncated": len(neighbours) > len(kept),
    }
