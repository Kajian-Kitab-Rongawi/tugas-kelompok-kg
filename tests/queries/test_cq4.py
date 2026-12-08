"""CQ4: whose work history overlaps in time with employee X at the same company?

The pairwise tests (``other`` bound) also cover CQ3's overlapping-work-history part.
"""

from datetime import date, datetime, timezone

from rdflib import Literal, Namespace

HR = Namespace("https://example.org/hr#")
AS_OF = Literal(date(2026, 1, 1))


def _cq4(run, employee, **params):
    params.setdefault("asOf", AS_OF)
    return run("cq4_overlapping_employment", employee=employee, **params)


def _at(rows, company):
    return {
        row["other"]: (row["overlapStart"], row["overlapEnd"], row["overlapMonths"])
        for row in rows
        if row["company"] == company
    }


def test_overlaps_at_an_external_company_with_clipped_dates(run):
    # Gina at Acme: 2017-01-01 to 2020-12-31.
    assert _at(_cq4(run, HR.gina), HR.acmeSystems) == {
        HR.frank: (date(2017, 1, 1), date(2019, 5, 1), 28),
        HR.ivan: (date(2018, 1, 1), date(2020, 6, 30), 29),
        # Kai starts on Gina's last day: inclusive periods overlap for one day.
        HR.kai: (date(2020, 12, 31), date(2020, 12, 31), 0),
    }


def test_only_overlapping_periods_of_the_same_person_are_returned(run):
    # Ivan's first Acme period (2014-2016) ends before Gina starts; only the second overlaps.
    acme_rows = [row for row in _cq4(run, HR.gina) if row["company"] == HR.acmeSystems]
    assert [row["overlapStart"] for row in acme_rows if row["other"] == HR.ivan] == [date(2018, 1, 1)]


def test_non_overlapping_and_other_company_periods_are_excluded(run):
    rows = _cq4(run, HR.gina)
    assert HR.liam not in _at(rows, HR.acmeSystems)  # starts after Gina left Acme
    assert _at(rows, HR.globexLabs) == {}  # Hugo's Globex dates overlap, but Gina never worked there


def test_ongoing_periods_end_at_as_of_and_former_staff_are_excluded(run):
    org = _at(_cq4(run, HR.gina), HR.exampleOrg)
    assert HR.mona not in org  # left before Gina joined
    assert org[HR.hugo] == (date(2023, 7, 1), date(2026, 1, 1), 30)
    assert org[HR.kai] == (date(2022, 1, 10), date(2026, 1, 1), 47)
    assert org[HR.dana] == (date(2021, 2, 1), date(2026, 1, 1), 59)
    assert set(org) == {HR.dana, HR.erin, HR.frank, HR.hugo, HR.ivan, HR.jade, HR.kai, HR.liam}


def test_as_of_moves_the_end_of_ongoing_overlaps(run):
    org = _at(_cq4(run, HR.gina, asOf=Literal(date(2025, 1, 1))), HR.exampleOrg)
    assert org[HR.liam] == (date(2024, 1, 1), date(2025, 1, 1), 12)


def test_unbound_as_of_ends_ongoing_overlaps_today(run):
    org = _at(run("cq4_overlapping_employment", employee=HR.gina), HR.exampleOrg)
    start, end, months = org[HR.liam]
    today = datetime.now(timezone.utc).date()
    assert (start, end) == (date(2024, 1, 1), today)
    assert months == (today.year - 2024) * 12 + today.month - 1


def test_bound_other_returns_every_overlap_for_that_pair(run):
    rows = _cq4(run, HR.gina, other=HR.frank)
    assert [(row["companyLabel"], row["overlapMonths"]) for row in rows] == [
        ("Acme Systems", 28),
        ("Example Organization", 59),
    ]
    assert _cq4(run, HR.gina, other=HR.mona) == []


def test_overlap_is_symmetric(run):
    rows = _cq4(run, HR.kai, other=HR.gina)
    assert _at(rows, HR.acmeSystems) == {HR.gina: (date(2020, 12, 31), date(2020, 12, 31), 0)}


def test_employee_is_never_paired_with_themselves(run):
    assert all(row["other"] != HR.gina for row in _cq4(run, HR.gina))


def test_rows_are_ordered_by_company_then_start_then_name(run):
    rows = _cq4(run, HR.gina)
    keys = [(row["companyLabel"], row["overlapStart"], row["otherLabel"]) for row in rows]
    assert keys == sorted(keys)
    assert keys[0] == ("Acme Systems", date(2017, 1, 1), "Frank Osei")


def test_rows_identify_the_employment_pair(run):
    rows = _cq4(run, HR.gina, other=HR.ivan)
    assert [(row["employment"], row["otherEmployment"]) for row in rows] == [
        (HR.ginaAcme, HR.ivanAcmeSecond),
        (HR.ginaCurrent, HR.ivanCurrent),
    ]
