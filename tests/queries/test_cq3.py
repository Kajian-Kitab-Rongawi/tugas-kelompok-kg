"""CQ3: what is the professional relation between employee X and employee Y?

The reporting path and shared projects are tested here. Overlapping work history reuses
the CQ4 query with both employees bound and is tested in test_cq4.py.
"""

from rdflib import Namespace

HR = Namespace("https://example.org/hr#")


def _path(run, x, y):
    rows = run("cq3_reporting_path", employeeX=x, employeeY=y)
    managers = {row["commonManager"] for row in rows}
    chains = {
        side: [(row["member"], row["distance"]) for row in rows if row["side"] == side]
        for side in ("X", "Y")
    }
    return managers, chains


def test_different_branches_meet_at_the_lowest_common_manager(run):
    managers, chains = _path(run, HR.hugo, HR.kai)
    assert managers == {HR.dana}
    assert chains["X"] == [(HR.hugo, 0), (HR.gina, 1), (HR.frank, 2), (HR.erin, 3), (HR.dana, 4)]
    assert chains["Y"] == [(HR.kai, 0), (HR.jade, 1), (HR.dana, 2)]


def test_siblings_meet_at_their_shared_manager_not_higher(run):
    managers, chains = _path(run, HR.gina, HR.ivan)
    assert managers == {HR.frank}
    assert chains["X"] == [(HR.gina, 0), (HR.frank, 1)]
    assert chains["Y"] == [(HR.ivan, 0), (HR.frank, 1)]


def test_when_y_is_in_x_chain_y_is_the_common_manager(run):
    managers, chains = _path(run, HR.hugo, HR.frank)
    assert managers == {HR.frank}
    assert chains["X"] == [(HR.hugo, 0), (HR.gina, 1), (HR.frank, 2)]
    assert chains["Y"] == [(HR.frank, 0)]


def test_path_is_symmetric_when_x_and_y_swap(run):
    managers, chains = _path(run, HR.frank, HR.hugo)
    assert managers == {HR.frank}
    assert chains["X"] == [(HR.frank, 0)]
    assert chains["Y"] == [(HR.hugo, 0), (HR.gina, 1), (HR.frank, 2)]


def test_no_common_manager_returns_no_rows(run):
    assert run("cq3_reporting_path", employeeX=HR.hugo, employeeY=HR.liam) == []


def test_path_rows_carry_labels(run):
    rows = run("cq3_reporting_path", employeeX=HR.gina, employeeY=HR.ivan)
    assert {row["commonManagerLabel"] for row in rows} == {"Frank Osei"}
    assert {row["memberLabel"] for row in rows} == {"Gina Larsen", "Ivan Petrov", "Frank Osei"}


def _projects(run, x, y):
    return [
        (row["project"], row["projectLabel"], row["leadLabel"])
        for row in run("cq3_shared_projects", employeeX=x, employeeY=y)
    ]


def test_shared_project_across_departments(run):
    assert _projects(run, HR.hugo, HR.kai) == [(HR.projectPhoenix, "Project Phoenix", "Frank Osei")]


def test_lead_counts_as_a_collaborator(run):
    assert _projects(run, HR.erin, HR.frank) == [(HR.projectOrion, "Project Orion", "Erin Walsh")]


def test_only_projects_both_employees_joined_are_returned(run):
    # Frank is on both projects; Gina only on Phoenix, Ivan only on Orion.
    assert [p for p, _, _ in _projects(run, HR.frank, HR.gina)] == [HR.projectPhoenix]
    assert [p for p, _, _ in _projects(run, HR.frank, HR.ivan)] == [HR.projectOrion]


def test_no_shared_project_returns_no_rows(run):
    assert _projects(run, HR.hugo, HR.ivan) == []


def test_same_employee_is_their_own_common_manager_at_distance_zero(run):
    managers, chains = _path(run, HR.gina, HR.gina)
    assert managers == {HR.gina}
    assert chains == {"X": [(HR.gina, 0)], "Y": [(HR.gina, 0)]}
