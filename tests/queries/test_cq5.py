"""CQ5: who are the internal succession candidates for a key position?"""

from datetime import date, datetime, timezone

from rdflib import Literal, Namespace

HR = Namespace("https://example.org/hr#")
AS_OF = Literal(date(2026, 1, 1))
COLUMNS = ("matchedSkills", "requiredSkills", "managerialMonths", "ledProjects", "projects", "inHolderChain")


def _cq5(run, position, **params):
    params.setdefault("asOf", AS_OF)
    return run("cq5_succession_candidates", position=position, **params)


def _scores(rows):
    return {row["candidate"]: tuple(row[c] for c in COLUMNS) for row in rows}


def test_candidates_and_scores_for_head_of_engineering(run):
    # Requires Data Engineering + Leadership; Erin holds it.
    assert _scores(_cq5(run, HR.headOfEngineering)) == {
        # Both skills; Engineering Lead since 2019-05-15 (79 months); leads Phoenix; on 2 projects.
        HR.frank: (2, 2, 79, 1, 2, True),
        # Leadership only; managerial at Example Organization (103) and Globex (64).
        HR.jade: (1, 2, 167, 0, 0, False),
        HR.gina: (1, 2, 0, 0, 1, True),
        HR.ivan: (1, 2, 0, 0, 1, True),
    }


def test_candidates_are_ranked_by_skills_then_managerial_months_then_leads_then_chain(run):
    labels = [row["candidateLabel"] for row in _cq5(run, HR.headOfEngineering)]
    # Gina and Ivan tie on every score, so the label decides.
    assert labels == ["Frank Osei", "Jade Okafor", "Gina Larsen", "Ivan Petrov"]


def test_holder_former_staff_and_employees_without_required_skills_are_excluded(run):
    candidates = set(_scores(_cq5(run, HR.headOfEngineering)))
    assert HR.erin not in candidates  # current holder
    assert HR.mona not in candidates  # has both skills but no current position
    assert not candidates & {HR.kai, HR.hugo, HR.liam, HR.dana}  # no required skill


def test_managerial_months_rank_ties_on_skills(run):
    rows = _cq5(run, HR.chiefExecutive)
    assert [(row["candidate"], row["managerialMonths"]) for row in rows] == [
        (HR.jade, 167),
        (HR.erin, 94),
        (HR.frank, 79),
    ]
    assert all(row["inHolderChain"] for row in rows)  # everyone reports up to Dana


def test_non_key_position_has_no_candidates(run):
    assert _cq5(run, HR.softwareEngineer) == []


def test_unbound_as_of_measures_ongoing_managerial_employment_to_today(run):
    rows = run("cq5_succession_candidates", position=HR.headOfEngineering)
    frank = next(row for row in rows if row["candidate"] == HR.frank)
    today = datetime.now(timezone.utc).date()
    expected = (today.year - 2019) * 12 + today.month - 5 - (today.day < 15)
    assert frank["managerialMonths"] == expected
