from rdflib import Literal, Namespace, URIRef
from rdflib.namespace import OWL, RDF, RDFS

HR = Namespace("https://example.org/hr#")
XSD_STRING = URIRef("http://www.w3.org/2001/XMLSchema#string")


def test_sample_uses_only_declared_types_and_properties(ontology, sample):
    classes = set(ontology.subjects(RDF.type, OWL.Class))
    properties = set(ontology.subjects(RDF.type, OWL.ObjectProperty)) | set(
        ontology.subjects(RDF.type, OWL.DatatypeProperty)
    )
    sample_types = set(sample.objects(None, RDF.type))
    sample_properties = set(sample.predicates()) - {RDF.type, RDFS.label}

    undeclared_types = sample_types - classes
    undeclared_properties = sample_properties - properties
    assert not undeclared_types, f"Undeclared sample types: {sorted(undeclared_types)}"
    assert not undeclared_properties, (
        f"Undeclared sample predicates: {sorted(undeclared_properties)}"
    )


def test_every_sample_entity_has_a_label(sample):
    entities = set(sample.subjects(RDF.type, None))
    missing = [entity for entity in entities if (entity, RDFS.label, None) not in sample]
    assert not missing, f"Entities missing rdfs:label: {sorted(missing)}"


def test_sample_satisfies_property_domains_and_ranges(ontology, sample):
    object_properties = set(ontology.subjects(RDF.type, OWL.ObjectProperty))
    datatype_properties = set(ontology.subjects(RDF.type, OWL.DatatypeProperty))

    for subject, predicate, value in sample:
        if predicate not in object_properties | datatype_properties:
            continue

        domain = ontology.value(predicate, RDFS.domain)
        range_ = ontology.value(predicate, RDFS.range)
        assert (subject, RDF.type, domain) in sample, (
            f"Domain violation: {(subject, predicate, value)} requires {domain}"
        )
        if predicate in object_properties:
            assert (value, RDF.type, range_) in sample, (
                f"Range violation: {(subject, predicate, value)} requires {range_}"
            )
        else:
            rdf11_string = (
                isinstance(value, Literal)
                and range_ == XSD_STRING
                and value.datatype is None
                and value.language is None
            )
            assert isinstance(value, Literal) and (
                value.datatype == range_ or rdf11_string
            ), f"Range violation: {(subject, predicate, value)} requires {range_}"


def test_reports_to_is_functional_in_sample(sample):
    employees = set(sample.subjects(RDF.type, HR.Employee))
    violations = {
        employee: list(sample.objects(employee, HR.reportsTo))
        for employee in employees
        if len(set(sample.objects(employee, HR.reportsTo))) > 1
    }
    assert not violations, f"Employees with multiple managers: {violations}"


def test_reports_to_has_no_cycles(sample):
    manager_of = {
        employee: next(iter(sample.objects(employee, HR.reportsTo)))
        for employee in sample.subjects(RDF.type, HR.Employee)
        if any(sample.objects(employee, HR.reportsTo))
    }

    for employee in manager_of:
        visited = set()
        current = employee
        while current in manager_of:
            assert current not in visited, f"reportsTo cycle includes {current}"
            visited.add(current)
            current = manager_of[current]


def test_every_project_lead_is_a_project_collaborator(sample):
    for project, lead in sample.subject_objects(HR.hasLead):
        assert (lead, HR.collaboratedOn, project) in sample, (
            f"Project lead {lead} is not a collaborator on {project}"
        )
