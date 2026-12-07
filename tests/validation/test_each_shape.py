"""Each case breaks a small valid graph in one way and expects exactly one shape to report it."""

import pytest
from rdflib import Graph, Namespace
from rdflib.namespace import RDF, SH

HRSH = Namespace("https://example.org/hr/shapes#")

PREFIXES = """
PREFIX hr:   <https://example.org/hr#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX xsd:  <http://www.w3.org/2001/XMLSchema#>
"""

# Fictional, minimal, and valid: every case below starts from this graph.
BASE = """
@prefix hr:   <https://example.org/hr#> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix xsd:  <http://www.w3.org/2001/XMLSchema#> .

hr:acme a hr:Company ; rdfs:label "Acme" .
hr:eng a hr:OrgUnit ; rdfs:label "Engineering" .
hr:sql a hr:Skill ; rdfs:label "SQL" .
hr:ceo a hr:Position ; rdfs:label "CEO" ; hr:isKeyPosition true ; hr:requiresSkill hr:sql .

hr:boss a hr:Employee ; rdfs:label "Boss" ; hr:hasEmployment hr:bossJob .
hr:bossJob a hr:Employment ; hr:atCompany hr:acme ; hr:startDate "2020-01-01"^^xsd:date ;
    hr:jobTitle "Chief Executive" ; hr:isManagerial true ; hr:hasPosition hr:ceo .

hr:ann a hr:Employee ; rdfs:label "Ann" ; hr:reportsTo hr:boss ; hr:belongsTo hr:eng ;
    hr:hasEmployment hr:annJob ; hr:hasSkill hr:sql ; hr:collaboratedOn hr:apollo .
hr:annJob a hr:Employment ; hr:atCompany hr:acme ;
    hr:startDate "2021-01-01"^^xsd:date ; hr:endDate "2022-01-01"^^xsd:date .

hr:apollo a hr:Project ; rdfs:label "Apollo" ; hr:hasLead hr:ann .
"""

CARL = 'hr:carl a hr:Employee ; rdfs:label "Carl" .'

# (id, SPARQL Update applied to BASE, expected shape or None, expected severity)
CASES = [
    ("end_before_start",
     'DELETE DATA { hr:annJob hr:endDate "2022-01-01"^^xsd:date } ;'
     'INSERT DATA { hr:annJob hr:endDate "2020-06-01"^^xsd:date }',
     "EmploymentDatesShape", SH.Violation),
    ("end_equals_start_passes",
     'DELETE DATA { hr:annJob hr:endDate "2022-01-01"^^xsd:date } ;'
     'INSERT DATA { hr:annJob hr:endDate "2021-01-01"^^xsd:date }',
     None, None),
    ("missing_start",
     'DELETE DATA { hr:annJob hr:startDate "2021-01-01"^^xsd:date }',
     "EmploymentDatesShape", SH.Violation),
    ("string_typed_start",
     'DELETE DATA { hr:annJob hr:startDate "2021-01-01"^^xsd:date } ;'
     'INSERT DATA { hr:annJob hr:startDate "2021-01-01" }',
     "EmploymentDatesShape", SH.Violation),
    ("two_end_dates",
     'INSERT DATA { hr:annJob hr:endDate "2023-01-01"^^xsd:date }',
     "EmploymentDatesShape", SH.Violation),
    ("missing_company",
     "DELETE DATA { hr:annJob hr:atCompany hr:acme }",
     "EmploymentCompanyShape", SH.Violation),
    ("two_companies",
     'INSERT DATA { hr:annJob hr:atCompany hr:globex . hr:globex a hr:Company ; rdfs:label "Globex" }',
     "EmploymentCompanyShape", SH.Violation),
    ("untyped_company",
     "DELETE DATA { hr:annJob hr:atCompany hr:acme } ; INSERT DATA { hr:annJob hr:atCompany hr:nowhere }",
     "EmploymentCompanyShape", SH.Violation),
    ("orphan_employment",
     "DELETE DATA { hr:ann hr:hasEmployment hr:annJob }",
     "EmploymentOwnerShape", SH.Violation),
    ("employment_with_two_owners",
     "INSERT DATA { hr:boss hr:hasEmployment hr:annJob }",
     "EmploymentOwnerShape", SH.Violation),
    ("two_job_titles",
     'INSERT DATA { hr:bossJob hr:jobTitle "Founder" }',
     "EmploymentFlagsShape", SH.Violation),
    ("text_managerial_flag",
     'DELETE DATA { hr:bossJob hr:isManagerial true } ; INSERT DATA { hr:bossJob hr:isManagerial "yes" }',
     "EmploymentFlagsShape", SH.Violation),
    ("two_positions",
     'INSERT DATA { hr:bossJob hr:hasPosition hr:cto . hr:cto a hr:Position ; rdfs:label "CTO" }',
     "EmploymentFlagsShape", SH.Violation),
    ("two_direct_managers",
     f"INSERT DATA {{ hr:ann hr:reportsTo hr:carl . {CARL} }}",
     "ReportsToShape", SH.Violation),
    ("manager_is_not_an_employee",
     "DELETE DATA { hr:ann hr:reportsTo hr:boss } ; INSERT DATA { hr:ann hr:reportsTo hr:acme }",
     "ReportsToShape", SH.Violation),
    ("reports_to_self",
     "INSERT DATA { hr:boss hr:reportsTo hr:boss }",
     "NoReportingCycleShape", SH.Violation),
    ("three_step_cycle",
     f"INSERT DATA {{ hr:boss hr:reportsTo hr:carl . hr:carl hr:reportsTo hr:ann . {CARL} }}",
     "NoReportingCycleShape", SH.Violation),
    ("lead_does_not_collaborate",
     "DELETE DATA { hr:ann hr:collaboratedOn hr:apollo }",
     "ProjectLeadShape", SH.Violation),
    ("key_position_without_skill",
     "DELETE DATA { hr:ceo hr:requiresSkill hr:sql }",
     "KeyPositionShape", SH.Violation),
    ("non_key_position_without_skill_passes",
     "DELETE DATA { hr:ceo hr:requiresSkill hr:sql ; hr:isKeyPosition true } ;"
     "INSERT DATA { hr:ceo hr:isKeyPosition false }",
     None, None),
    ("text_key_flag",
     'DELETE DATA { hr:ceo hr:isKeyPosition true } ; INSERT DATA { hr:ceo hr:isKeyPosition "true" }',
     "KeyPositionShape", SH.Violation),
    ("missing_label",
     'DELETE DATA { hr:eng rdfs:label "Engineering" }',
     "LabelShape", SH.Violation),
    ("duplicate_label",
     'INSERT DATA { hr:sql rdfs:label "Structured Query Language" }',
     "LabelShape", SH.Violation),
    ("two_current_positions",
     'INSERT DATA { hr:boss hr:hasEmployment hr:bossJob2 .'
     ' hr:bossJob2 a hr:Employment ; hr:atCompany hr:acme ;'
     ' hr:startDate "2024-01-01"^^xsd:date ; hr:hasPosition hr:ceo }',
     "SingleCurrentPositionShape", SH.Warning),
    ("past_and_current_position_passes",
     'INSERT DATA { hr:boss hr:hasEmployment hr:bossJob2 .'
     ' hr:bossJob2 a hr:Employment ; hr:atCompany hr:acme ; hr:startDate "2018-01-01"^^xsd:date ;'
     ' hr:endDate "2019-12-31"^^xsd:date ; hr:hasPosition hr:ceo }',
     None, None),
]


def _graph(update=None):
    graph = Graph().parse(data=BASE, format="turtle")
    if update:
        graph.update(PREFIXES + update)
    return graph


def test_base_graph_conforms(check):
    assert check(_graph()) == (True, [])


@pytest.mark.parametrize(
    "update, shape, severity",
    [case[1:] for case in CASES],
    ids=[case[0] for case in CASES],
)
def test_case_triggers_only_its_shape(check, update, shape, severity):
    conforms, rows = check(_graph(update))
    if shape is None:
        assert (conforms, rows) == (True, [])
        return
    assert rows, "expected at least one result"
    assert {(row[0], row[1]) for row in rows} == {(HRSH[shape], severity)}
    assert conforms == (severity != SH.Violation)


def test_every_catalogue_shape_has_a_failing_case(shapes):
    tested = {HRSH[case[2]] for case in CASES if case[2]}
    assert tested == set(shapes.subjects(RDF.type, SH.NodeShape))
