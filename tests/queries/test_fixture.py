"""The query fixture must obey the same schema rules as the ontology sample."""

from rdflib import Literal, Namespace, URIRef
from rdflib.namespace import OWL, RDF, RDFS

HR = Namespace("https://example.org/hr#")

XSD_STRING = URIRef("http://www.w3.org/2001/XMLSchema#string")


def test_fixture_uses_only_declared_terms(ontology, people):
    classes = set(ontology.subjects(RDF.type, OWL.Class))
    properties = set(ontology.subjects(RDF.type, OWL.ObjectProperty)) | set(
        ontology.subjects(RDF.type, OWL.DatatypeProperty)
    )
    assert set(people.objects(None, RDF.type)) <= classes
    assert set(people.predicates()) - {RDF.type, RDFS.label} <= properties


def test_every_fixture_entity_has_a_label(people):
    missing = [s for s in set(people.subjects(RDF.type, None)) if (s, RDFS.label, None) not in people]
    assert not missing, f"Entities missing rdfs:label: {sorted(missing)}"


def test_fixture_satisfies_domains_and_ranges(ontology, people):
    object_properties = set(ontology.subjects(RDF.type, OWL.ObjectProperty))
    datatype_properties = set(ontology.subjects(RDF.type, OWL.DatatypeProperty))
    for subject, predicate, value in people:
        if predicate not in object_properties | datatype_properties:
            continue
        domain = ontology.value(predicate, RDFS.domain)
        range_ = ontology.value(predicate, RDFS.range)
        assert (subject, RDF.type, domain) in people, f"Domain violation: {(subject, predicate)}"
        if predicate in object_properties:
            assert (value, RDF.type, range_) in people, f"Range violation: {(subject, predicate, value)}"
        else:
            plain_string = range_ == XSD_STRING and isinstance(value, Literal) and value.datatype is None
            assert isinstance(value, Literal) and (value.datatype == range_ or plain_string), (
                f"Range violation: {(subject, predicate, value)}"
            )


def test_reports_to_is_functional_and_acyclic(people):
    manager_of = {}
    for employee in people.subjects(RDF.type, HR.Employee):
        managers = set(people.objects(employee, HR.reportsTo))
        assert len(managers) <= 1, f"{employee} has several managers"
        if managers:
            manager_of[employee] = managers.pop()
    for employee in manager_of:
        seen, current = set(), employee
        while current in manager_of:
            assert current not in seen, f"reportsTo cycle includes {current}"
            seen.add(current)
            current = manager_of[current]


def test_project_leads_collaborate(people):
    for project, lead in people.subject_objects(HR.hasLead):
        assert (lead, HR.collaboratedOn, project) in people


def test_employment_periods_are_well_formed(people):
    for employment in people.subjects(RDF.type, HR.Employment):
        start = people.value(employment, HR.startDate)
        end = people.value(employment, HR.endDate)
        assert people.value(employment, HR.atCompany) is not None, employment
        assert start is not None, employment
        if end is not None:
            assert start.toPython() <= end.toPython(), employment
