from rdflib import Namespace
from rdflib.namespace import OWL, RDF, RDFS

HR = Namespace("https://example.org/hr#")

EXPECTED_CLASSES = {
    HR.Employee,
    HR.OrgUnit,
    HR.Company,
    HR.Employment,
    HR.Position,
    HR.Project,
    HR.Skill,
}
EXPECTED_OBJECT_PROPERTIES = {
    HR.reportsTo,
    HR.belongsTo,
    HR.hasEmployment,
    HR.atCompany,
    HR.hasPosition,
    HR.collaboratedOn,
    HR.hasLead,
    HR.hasSkill,
    HR.requiresSkill,
}
EXPECTED_DATATYPE_PROPERTIES = {
    HR.jobTitle,
    HR.startDate,
    HR.endDate,
    HR.isManagerial,
    HR.isKeyPosition,
}


def _names(terms):
    return sorted(str(term).rsplit("#", 1)[-1] for term in terms)


def test_ontology_and_sample_parse(ontology, sample):
    assert len(ontology) > 0
    assert len(sample) > 0


def test_schema_defines_exactly_the_inventoried_terms(ontology):
    classes = set(ontology.subjects(RDF.type, OWL.Class))
    object_properties = set(ontology.subjects(RDF.type, OWL.ObjectProperty))
    datatype_properties = set(ontology.subjects(RDF.type, OWL.DatatypeProperty))

    assert classes == EXPECTED_CLASSES, (
        f"Class mismatch; missing={_names(EXPECTED_CLASSES - classes)}, "
        f"extra={_names(classes - EXPECTED_CLASSES)}"
    )
    assert object_properties == EXPECTED_OBJECT_PROPERTIES, (
        f"Object property mismatch; "
        f"missing={_names(EXPECTED_OBJECT_PROPERTIES - object_properties)}, "
        f"extra={_names(object_properties - EXPECTED_OBJECT_PROPERTIES)}"
    )
    assert datatype_properties == EXPECTED_DATATYPE_PROPERTIES, (
        f"Datatype property mismatch; "
        f"missing={_names(EXPECTED_DATATYPE_PROPERTIES - datatype_properties)}, "
        f"extra={_names(datatype_properties - EXPECTED_DATATYPE_PROPERTIES)}"
    )


def test_every_schema_term_has_a_label_and_comment(ontology):
    terms = EXPECTED_CLASSES | EXPECTED_OBJECT_PROPERTIES | EXPECTED_DATATYPE_PROPERTIES
    missing = [
        term
        for term in terms
        if (term, RDFS.label, None) not in ontology
        or (term, RDFS.comment, None) not in ontology
    ]
    assert not missing, f"Terms missing rdfs:label or rdfs:comment: {_names(missing)}"


def test_every_property_has_domain_and_range(ontology):
    properties = EXPECTED_OBJECT_PROPERTIES | EXPECTED_DATATYPE_PROPERTIES
    missing = [
        prop
        for prop in properties
        if (prop, RDFS.domain, None) not in ontology
        or (prop, RDFS.range, None) not in ontology
    ]
    assert not missing, f"Properties missing domain or range: {_names(missing)}"


def test_reports_to_is_functional(ontology):
    assert (HR.reportsTo, RDF.type, OWL.FunctionalProperty) in ontology
