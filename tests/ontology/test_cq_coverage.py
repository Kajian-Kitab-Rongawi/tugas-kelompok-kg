import pytest
from rdflib import Namespace
from rdflib.namespace import OWL, RDF

HR = Namespace("https://example.org/hr#")

CQ_TERMS = {
    "CQ1": {HR.Employee, HR.reportsTo},
    "CQ2": {
        HR.Employee,
        HR.Employment,
        HR.Company,
        HR.hasEmployment,
        HR.atCompany,
        HR.jobTitle,
        HR.startDate,
        HR.endDate,
    },
    "CQ3": {
        HR.Employee,
        HR.Employment,
        HR.Company,
        HR.Project,
        HR.reportsTo,
        HR.hasEmployment,
        HR.atCompany,
        HR.collaboratedOn,
        HR.startDate,
        HR.endDate,
    },
    "CQ4": {
        HR.Employee,
        HR.Employment,
        HR.Company,
        HR.hasEmployment,
        HR.atCompany,
        HR.startDate,
        HR.endDate,
    },
    "CQ5": {
        HR.Employee,
        HR.Employment,
        HR.Position,
        HR.Project,
        HR.Skill,
        HR.reportsTo,
        HR.hasEmployment,
        HR.hasPosition,
        HR.collaboratedOn,
        HR.hasLead,
        HR.hasSkill,
        HR.requiresSkill,
        HR.isManagerial,
        HR.isKeyPosition,
    },
}

ASK_PATTERNS = {
    "CQ1": """PREFIX hr: <https://example.org/hr#>
        ASK { ?employee hr:reportsTo ?manager1 . ?manager1 hr:reportsTo ?manager2 }
    """,
    "CQ2": """PREFIX hr: <https://example.org/hr#>
        ASK {
            hr:blake hr:hasEmployment ?employment .
            ?employment hr:atCompany hr:acmeSystems ;
                hr:jobTitle ?title ; hr:startDate ?start ; hr:endDate ?end .
        }
    """,
    "CQ3": """PREFIX hr: <https://example.org/hr#>
        ASK {
            ?employee1 hr:collaboratedOn ?project .
            ?employee2 hr:collaboratedOn ?project .
            FILTER (?employee1 != ?employee2)
        }
    """,
    "CQ4": """PREFIX hr: <https://example.org/hr#>
        ASK {
            ?employee1 hr:hasEmployment ?employment1 .
            ?employment1 hr:atCompany ?company ; hr:startDate ?start1 ; hr:endDate ?end1 .
            ?employee2 hr:hasEmployment ?employment2 .
            ?employment2 hr:atCompany ?company ; hr:startDate ?start2 ; hr:endDate ?end2 .
            FILTER (?employee1 != ?employee2 && ?start1 <= ?end2 && ?start2 <= ?end1)
            ?currentEmployee hr:hasEmployment ?currentEmployment .
            ?currentEmployment hr:startDate ?currentStart .
            FILTER NOT EXISTS { ?currentEmployment hr:endDate ?currentEnd }
        }
    """,
    "CQ5": """PREFIX hr: <https://example.org/hr#>
        ASK {
            ?position a hr:Position ; hr:isKeyPosition true ; hr:requiresSkill ?skill .
            ?candidate a hr:Employee ; hr:hasSkill ?skill ; hr:hasEmployment ?employment .
            ?employment hr:isManagerial true .
            ?project hr:hasLead ?candidate .
            ?candidate hr:collaboratedOn ?project .
        }
    """,
}


def _names(terms):
    return sorted(str(term).rsplit("#", 1)[-1] for term in terms)


def test_each_cq_term_is_declared_in_the_schema(ontology):
    classes = set(ontology.subjects(RDF.type, OWL.Class))
    properties = set(ontology.subjects(RDF.type, OWL.ObjectProperty)) | set(
        ontology.subjects(RDF.type, OWL.DatatypeProperty)
    )
    declared = classes | properties

    for cq, required_terms in CQ_TERMS.items():
        missing = required_terms - declared
        assert not missing, f"{cq} has undeclared terms: {_names(missing)}"


def test_every_schema_term_is_used_in_sample(ontology, sample):
    classes = set(ontology.subjects(RDF.type, OWL.Class))
    properties = set(ontology.subjects(RDF.type, OWL.ObjectProperty)) | set(
        ontology.subjects(RDF.type, OWL.DatatypeProperty)
    )
    used_classes = set(sample.objects(None, RDF.type))
    used_properties = set(sample.predicates())
    missing = (classes - used_classes) | (properties - used_properties)
    assert not missing, f"Schema terms unused in sample: {_names(missing)}"


@pytest.mark.parametrize(("cq", "query"), ASK_PATTERNS.items())
def test_sample_contains_each_cq_pattern(cq, query, sample):
    assert sample.query(query).askAnswer, f"Sample is missing the {cq} pattern"
