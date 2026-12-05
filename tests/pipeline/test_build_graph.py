import csv
from pathlib import Path

import pytest

from pipeline.build_graph import read_employee_csv

FIXTURE = Path(__file__).parent / "fixtures" / "employees.csv"
HEADERS = (
    "employee_id",
    "full_name",
    "department",
    "job_title",
    "salary",
    "hire_date",
    "manager_id",
    "city",
    "is_acActiveive",
)
ALLOWED_FIELDS = {
    "employee_id",
    "full_name",
    "department",
    "job_title",
    "hire_date",
    "manager_id",
    "is_acActiveive",
}


def fixture_rows():
    with FIXTURE.open(encoding="ascii", newline="") as source:
        return list(csv.DictReader(source, delimiter=";"))


def write_csv(tmp_path, rows, headers=HEADERS):
    path = tmp_path / "employees.csv"
    with path.open("w", encoding="ascii", newline="") as destination:
        writer = csv.DictWriter(
            destination, fieldnames=headers, delimiter=";", extrasaction="ignore"
        )
        writer.writeheader()
        writer.writerows(rows)
    return path


def test_reads_fictional_fixture_and_three_level_reporting_chain():
    rows = read_employee_csv(FIXTURE)

    assert [row["employee_id"] for row in rows] == ["E001", "E002", "E003"]
    assert [row["manager_id"] for row in rows] == ["", "E001", "E002"]
    assert rows[2]["is_acActiveive"] == "Not_Active"
    assert set(rows[0]) == ALLOWED_FIELDS


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("employee_id", "  "),
        ("full_name", "  "),
        ("department", "  "),
        ("job_title", "  "),
    ],
)
def test_rejects_empty_required_values_with_row_and_field(tmp_path, field, value):
    rows = fixture_rows()
    rows[1][field] = value
    path = write_csv(tmp_path, rows)

    with pytest.raises(ValueError, match=rf"row 3.*field '{field}'"):
        read_employee_csv(path)


def test_rejects_missing_required_header(tmp_path):
    rows = fixture_rows()
    path = write_csv(tmp_path, rows, headers=tuple(h for h in HEADERS if h != "department"))

    with pytest.raises(ValueError, match="header.*department"):
        read_employee_csv(path)


def test_rejects_duplicate_employee_id_with_row_and_field(tmp_path):
    rows = fixture_rows()
    rows[1]["employee_id"] = "E001"
    path = write_csv(tmp_path, rows)

    with pytest.raises(ValueError, match=r"row 3.*field 'employee_id'.*duplicate"):
        read_employee_csv(path)


def test_rejects_invalid_date_with_row_and_field(tmp_path):
    rows = fixture_rows()
    rows[1]["hire_date"] = "31/02/2021"
    path = write_csv(tmp_path, rows)

    with pytest.raises(ValueError, match=r"row 3.*field 'hire_date'"):
        read_employee_csv(path)


def test_rejects_invalid_status_with_row_and_field(tmp_path):
    rows = fixture_rows()
    rows[1]["is_acActiveive"] = "On leave"
    path = write_csv(tmp_path, rows)

    with pytest.raises(ValueError, match=r"row 3.*field 'is_acActiveive'"):
        read_employee_csv(path)


def test_rejects_unresolved_manager_with_row_and_field(tmp_path):
    rows = fixture_rows()
    rows[1]["manager_id"] = "E999"
    path = write_csv(tmp_path, rows)

    with pytest.raises(ValueError, match=r"row 3.*field 'manager_id'.*unresolved"):
        read_employee_csv(path)


def test_rejects_reporting_cycle_with_row_and_field(tmp_path):
    rows = fixture_rows()
    rows[0]["manager_id"] = "E003"
    path = write_csv(tmp_path, rows)

    with pytest.raises(ValueError, match=r"row 2.*field 'manager_id'.*cycle"):
        read_employee_csv(path)
