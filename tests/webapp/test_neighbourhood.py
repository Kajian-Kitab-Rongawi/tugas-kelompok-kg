"""Neighbourhood: the depth-1 nodes and edges around one entity."""

from pathlib import Path

from rdflib import Graph, Namespace, URIRef
from rdflib.namespace import OWL

from webapp.entity import neighbourhood

EMPLOYEE = "https://example.org/hr#employee-Q900000001"
SKILL = "https://example.org/hr#skill-sparql"
HR_NS = "https://example.org/hr#"
HR = Namespace(HR_NS)
FIXTURE = Path(__file__).resolve().parent / "fixtures" / "graph.ttl"


def get(client, iri):
    return client.get("/api/neighbourhood", params={"iri": iri})


def test_the_focused_node_is_first_and_typed(client):
    body = get(client, EMPLOYEE).json()

    assert body["nodes"][0] == {"id": EMPLOYEE, "label": "Liam Novak", "type": "Employee"}


def test_both_directions_are_included(client):
    body = get(client, EMPLOYEE).json()
    edges = {(edge["source"], edge["predicate"], edge["target"]) for edge in body["edges"]}

    assert (
        EMPLOYEE,
        "https://example.org/hr#reportsTo",
        "https://example.org/hr#employee-Q900000002",
    ) in edges
    assert (
        "https://example.org/hr#project-atlas",
        "https://example.org/hr#hasLead",
        EMPLOYEE,
    ) in edges


def test_every_neighbour_becomes_a_node(client):
    body = get(client, EMPLOYEE).json()

    assert {node["id"] for node in body["nodes"]} == {
        EMPLOYEE,
        "https://example.org/hr#employee-Q900000002",
        "https://example.org/hr#org-unit-engineering",
        "https://example.org/hr#project-atlas",
        "https://example.org/hr#employment-001-a",
        "https://example.org/hr#employment-001-b",
        "https://example.org/hr#skill-data-modelling",
        "https://example.org/hr#skill-sparql",
    }
    assert body["truncated"] is False


def test_every_node_has_a_label_and_a_type(client):
    for node in get(client, EMPLOYEE).json()["nodes"]:
        assert set(node) == {"id", "label", "type"}
        assert node["id"]


def test_a_self_loop_is_not_drawn(client_for):
    graph = Graph().parse(FIXTURE, format="turtle")
    graph.add((HR["employee-Q900000003"], HR.reportsTo, HR["employee-Q900000003"]))

    body = client_for(graph).get("/api/neighbourhood", params={"iri": "https://example.org/hr#employee-Q900000003"}).json()

    assert all(
        not (edge["source"] == edge["target"] == "https://example.org/hr#employee-Q900000003")
        for edge in body["edges"]
    )


def test_truncation_drops_nodes_and_their_dangling_edges(store):
    body = neighbourhood(store, EMPLOYEE, max_nodes=3)

    assert len(body["nodes"]) == 3
    assert body["truncated"] is True
    kept = {node["id"] for node in body["nodes"]}
    assert body["edges"]
    assert all(edge["source"] in kept and edge["target"] in kept for edge in body["edges"])


def test_a_wikidata_same_as_is_not_a_node_or_an_edge(client):
    body = get(client, SKILL).json()

    assert {node["id"] for node in body["nodes"]} == {
        SKILL,
        EMPLOYEE,
        "https://example.org/hr#position-head-of-data",
    }
    assert all(
        edge["source"].startswith(HR_NS) and edge["target"].startswith(HR_NS)
        for edge in body["edges"]
    )
    assert body["truncated"] is False


def test_an_incoming_external_iri_is_not_a_node(client_for):
    graph = Graph().parse(FIXTURE, format="turtle")
    graph.add((URIRef("http://example.com/other"), OWL.sameAs, URIRef(SKILL)))

    body = client_for(graph).get("/api/neighbourhood", params={"iri": SKILL}).json()

    assert "http://example.com/other" not in {node["id"] for node in body["nodes"]}
    assert all(
        edge["source"].startswith(HR_NS) and edge["target"].startswith(HR_NS)
        for edge in body["edges"]
    )


def test_an_unknown_entity_is_404(client):
    assert get(client, "https://example.org/hr#employee-Q000000000").status_code == 404


def test_an_iri_outside_the_namespace_is_400(client):
    assert get(client, "https://example.org/other#employee").status_code == 400
