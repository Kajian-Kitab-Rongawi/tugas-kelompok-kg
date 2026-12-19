"""Alignment to FOAF and W3C ORG (SPEC-ontology.md, Decision 7).

The alignments are documentation and interoperability links: subclass and
subproperty triples only, referenced by IRI, with no import and no reasoner.
"""

from rdflib import Namespace, URIRef
from rdflib.namespace import FOAF, OWL, RDF, RDFS

HR = Namespace("https://example.org/hr#")
ORG = Namespace("http://www.w3.org/ns/org#")

EXPECTED_ALIGNMENTS = {
    (HR.Employee, RDFS.subClassOf, FOAF.Person),
    (HR.Company, RDFS.subClassOf, ORG.Organization),
    (HR.OrgUnit, RDFS.subClassOf, ORG.OrganizationalUnit),
    (HR.Position, RDFS.subClassOf, ORG.Post),
    (HR.Project, RDFS.subClassOf, FOAF.Project),
    (HR.reportsTo, RDFS.subPropertyOf, ORG.reportsTo),
    (HR.belongsTo, RDFS.subPropertyOf, ORG.memberOf),
}
EXTERNAL_NAMESPACES = (str(FOAF), str(ORG))


def _alignments(ontology):
    return set(ontology.triples((None, RDFS.subClassOf, None))) | set(
        ontology.triples((None, RDFS.subPropertyOf, None))
    )


def test_ontology_holds_exactly_the_approved_alignments(ontology):
    assert _alignments(ontology) == EXPECTED_ALIGNMENTS


def test_every_alignment_targets_foaf_or_org(ontology):
    for _, _, target in _alignments(ontology):
        assert isinstance(target, URIRef) and str(target).startswith(EXTERNAL_NAMESPACES), target


def test_aligned_classes_and_properties_are_declared_hr_terms(ontology):
    for subject, relation, _ in _alignments(ontology):
        expected_type = OWL.Class if relation == RDFS.subClassOf else OWL.ObjectProperty
        assert (subject, RDF.type, expected_type) in ontology, subject


def test_external_terms_are_referenced_not_declared(ontology):
    external_subjects = {
        subject for subject in ontology.subjects() if str(subject).startswith(EXTERNAL_NAMESPACES)
    }
    assert external_subjects == set()


def test_no_import_or_equivalence_is_stated(ontology):
    for predicate in (OWL.imports, OWL.equivalentClass, OWL.equivalentProperty, OWL.sameAs):
        assert not list(ontology.triples((None, predicate, None))), predicate
