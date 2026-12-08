"""CQ2: who has worked at company Y with at least N years of experience, or in a given role?"""

from datetime import date, datetime, timezone

from rdflib import Graph, Literal, Namespace, URIRef
from rdflib.namespace import RDFS, XSD

from queries import bind_query

HR = Namespace("https://example.org/hr#")
AS_OF = Literal(date(2026, 1, 1))


def _months(rows):
    return {row["employee"]: row["totalMonths"] for row in rows}


def _cq2(run, company, **params):
    params.setdefault("asOf", AS_OF)
    return run("cq2_company_experience", company=company, **params)


def test_without_filters_sums_whole_months_per_employee(run):
    # Frank exactly 48; Gina 47 (ends on the 31st); Ivan 23 + 29 over two periods;
    # Kai 12; Liam ongoing since 2022-01-01, measured to asOf.
    assert _months(_cq2(run, HR.acmeSystems)) == {
        HR.frank: 48,
        HR.gina: 47,
        HR.ivan: 52,
        HR.kai: 12,
        HR.liam: 48,
    }


def test_min_years_keeps_totals_at_or_above_the_threshold(run):
    rows = _cq2(run, HR.acmeSystems, minYears=Literal(4))
    assert set(_months(rows)) == {HR.frank, HR.ivan, HR.liam}


def test_ongoing_employment_is_measured_to_as_of(run):
    rows = _cq2(run, HR.acmeSystems, minYears=Literal(4), asOf=Literal(date(2025, 12, 31)))
    assert set(_months(rows)) == {HR.frank, HR.ivan}


def test_role_matches_job_title_case_insensitively_as_substring(run):
    rows = _cq2(run, HR.acmeSystems, role=Literal("SOFTWARE engineer"))
    assert _months(rows) == {HR.frank: 48, HR.gina: 47}


def test_role_filters_employees_but_months_still_cover_all_periods(run):
    rows = _cq2(run, HR.acmeSystems, role=Literal("analyst"))
    assert _months(rows) == {HR.ivan: 52}
    assert set(rows[0]["jobTitles"].split("; ")) == {"Data Analyst", "Data Engineer"}


def test_min_years_and_role_must_both_hold(run):
    rows = _cq2(run, HR.acmeSystems, minYears=Literal(4), role=Literal("software engineer"))
    assert set(_months(rows)) == {HR.frank}


def test_only_the_requested_company_counts(run):
    assert _months(_cq2(run, HR.globexLabs)) == {HR.hugo: 59, HR.jade: 64}


def test_current_employment_at_own_company_counts(run):
    # Dana: 2015-01-01 to asOf = 132 months. Mona's ended period (59) is too short.
    rows = _cq2(run, HR.exampleOrg, minYears=Literal(10))
    assert _months(rows) == {HR.dana: 132}


def test_rows_carry_labels_and_are_ordered_by_total_then_label(run):
    rows = _cq2(run, HR.acmeSystems)
    assert [row["employeeLabel"] for row in rows] == [
        "Ivan Petrov",
        "Frank Osei",
        "Liam Novak",
        "Gina Larsen",
        "Kai Moreno",
    ]
    assert {row["companyLabel"] for row in rows} == {"Acme Systems"}
    assert {row["company"] for row in rows} == {HR.acmeSystems}


def test_unbound_as_of_measures_ongoing_employment_to_today(run):
    # Guards against a silent 0: rdflib cannot cast NOW() to xsd:date.
    today = datetime.now(timezone.utc).date()
    start = date(2022, 1, 1)
    expected = (today.year - start.year) * 12 + today.month - start.month - (today.day < start.day)
    rows = run("cq2_company_experience", company=HR.acmeSystems)
    assert _months(rows)[HR.liam] == expected


def test_missing_job_titles_do_not_break_the_aggregate():
    # A graph with no hr:jobTitle must not raise NotBoundError in rdflib.
    graph = Graph()
    employee = URIRef("https://example.org/hr#noTitle")
    company = URIRef("https://example.org/hr#noTitleCompany")
    employment = URIRef("https://example.org/hr#noTitleEmployment")
    graph.add((employee, HR.hasEmployment, employment))
    graph.add((employee, RDFS.label, Literal("No Title")))
    graph.add((employment, HR.atCompany, company))
    graph.add((employment, HR.startDate, Literal("2020-01-01", datatype=XSD.date)))
    graph.add((company, RDFS.label, Literal("No Title Company")))

    rows = list(
        graph.query(bind_query("cq2_company_experience", company=company, asOf=AS_OF))
    )

    assert len(rows) == 1
    assert rows[0]["jobTitles"] == Literal("")
