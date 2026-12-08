from collections import Counter

from rdflib.namespace import RDF, SH

from validation import validate_graph


def test_demo_adds_exactly_one_result_per_shape(people, shapes):
    report = validate_graph(people, demo=True)

    per_shape = Counter(r["shape"] for r in report["results"])
    catalogue = {str(s) for s in shapes.subjects(RDF.type, SH.NodeShape)}
    assert set(per_shape) == catalogue
    assert set(per_shape.values()) == {1}
    assert not report["conforms"]
    assert (report["violationCount"], report["warningCount"]) == (len(catalogue) - 1, 1)


def test_demo_results_only_concern_demo_nodes(people):
    report = validate_graph(people, demo=True)
    assert all(r["focusNode"].startswith("https://example.org/hr#demo") for r in report["results"])


def test_demo_does_not_modify_the_input_graph(people):
    before = set(people)
    validate_graph(people, demo=True)
    assert set(people) == before
    assert validate_graph(people)["results"] == []
