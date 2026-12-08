from rdflib import Namespace, URIRef
from rdflib.namespace import OWL, RDF, SH

HRSH = Namespace("https://example.org/hr/shapes#")
HR_NS = "https://example.org/hr#"

CATALOGUE = {
    HRSH[name]
    for name in [
        "EmploymentDatesShape",
        "EmploymentCompanyShape",
        "EmploymentOwnerShape",
        "EmploymentFlagsShape",
        "ReportsToShape",
        "NoReportingCycleShape",
        "ProjectLeadShape",
        "KeyPositionShape",
        "LabelShape",
        "SingleCurrentPositionShape",
    ]
}


def test_node_shapes_match_the_catalogue(shapes):
    assert set(shapes.subjects(RDF.type, SH.NodeShape)) == CATALOGUE


def test_every_shape_has_a_name_and_message(shapes):
    for shape in CATALOGUE:
        assert shapes.value(shape, SH.name) is not None, shape
        assert shapes.value(shape, SH.message) is not None, shape


def test_only_single_current_position_is_a_warning(shapes):
    warnings = set(shapes.subjects(SH.severity, SH.Warning))
    assert warnings == {HRSH.SingleCurrentPositionShape}


def test_shapes_use_only_declared_ontology_terms(shapes, ontology):
    declared = {s for s in ontology.subjects() if str(s).startswith(HR_NS)}
    used = {
        term
        for triple in shapes
        for term in triple
        if isinstance(term, URIRef) and str(term).startswith(HR_NS)
    }
    assert used, "shapes should reference ontology terms"
    assert used <= declared, used - declared


def test_shapes_have_no_imports(shapes):
    assert not list(shapes.triples((None, OWL.imports, None)))
