"""CQ1: who reports directly or indirectly to a given manager?"""

from rdflib import Namespace

HR = Namespace("https://example.org/hr#")


def _by_employee(rows):
    return {row["employee"]: row for row in rows}


def test_top_manager_sees_whole_tree_with_direct_flags(run):
    rows = _by_employee(run("cq1_reports_to", manager=HR.dana))
    assert set(rows) == {HR.erin, HR.frank, HR.gina, HR.hugo, HR.ivan, HR.jade, HR.kai}
    direct = {employee for employee, row in rows.items() if row["isDirect"]}
    assert direct == {HR.erin, HR.jade}


def test_middle_manager_sees_only_their_subtree(run):
    rows = _by_employee(run("cq1_reports_to", manager=HR.frank))
    assert set(rows) == {HR.gina, HR.hugo, HR.ivan}
    assert rows[HR.hugo]["directManager"] == HR.gina
    assert rows[HR.hugo]["isDirect"] is False
    assert rows[HR.gina]["isDirect"] is True


def test_other_branch_and_disconnected_employees_are_excluded(run):
    employees = set(_by_employee(run("cq1_reports_to", manager=HR.erin)))
    assert employees == {HR.frank, HR.gina, HR.hugo, HR.ivan}
    assert HR.kai not in employees and HR.liam not in employees


def test_employee_without_reports_returns_no_rows(run):
    assert run("cq1_reports_to", manager=HR.hugo) == []


def test_rows_carry_labels_and_are_ordered_by_label(run):
    rows = run("cq1_reports_to", manager=HR.frank)
    labels = [row["employeeLabel"] for row in rows]
    assert labels == ["Gina Larsen", "Hugo Brandt", "Ivan Petrov"]
