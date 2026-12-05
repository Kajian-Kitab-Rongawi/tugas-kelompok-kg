import csv
from datetime import datetime
from pathlib import Path

REQUIRED_FIELDS = (
    "employee_id",
    "full_name",
    "department",
    "job_title",
    "hire_date",
    "manager_id",
    "is_acActiveive",
)
VALID_STATUSES = {"Active", "Not_Active"}


def _invalid(row_number: int, field: str, message: str) -> ValueError:
    return ValueError(f"row {row_number}, field '{field}': {message}")


def read_employee_csv(path: Path) -> list[dict[str, str]]:
    with path.open(encoding="ascii", newline="") as source:
        reader = csv.DictReader(source, delimiter=";")
        headers = reader.fieldnames
        if not headers:
            raise _invalid(1, "header", "missing CSV header")
        if len(headers) != len(set(headers)):
            raise _invalid(1, "header", "duplicate CSV column name")

        missing_fields = [field for field in REQUIRED_FIELDS if field not in headers]
        if missing_fields:
            raise _invalid(
                1, "header", f"missing required field(s): {', '.join(missing_fields)}"
            )

        rows = []
        row_numbers = []
        employee_ids = set()
        for row_number, row in enumerate(reader, start=2):
            if None in row:
                raise _invalid(row_number, "CSV row", "contains more values than headers")

            employee: dict[str, str] = {}
            for field in REQUIRED_FIELDS:
                value = row.get(field)
                if value is None:
                    raise _invalid(row_number, field, "missing value")
                employee[field] = value

            employee_id = employee["employee_id"].strip()
            if not employee_id:
                raise _invalid(row_number, "employee_id", "must not be empty")
            if employee_id in employee_ids:
                raise _invalid(row_number, "employee_id", f"duplicate ID '{employee_id}'")
            employee_ids.add(employee_id)

            for field in ("full_name", "department", "job_title"):
                if not employee[field].strip():
                    raise _invalid(row_number, field, "must not be empty")

            hire_date = employee["hire_date"].strip()
            try:
                parsed_date = datetime.strptime(hire_date, "%d/%m/%Y")
            except ValueError:
                raise _invalid(row_number, "hire_date", "must be a valid DD/MM/YYYY date")
            if parsed_date.strftime("%d/%m/%Y") != hire_date:
                raise _invalid(row_number, "hire_date", "must use DD/MM/YYYY format")

            status = employee["is_acActiveive"].strip()
            if status not in VALID_STATUSES:
                raise _invalid(
                    row_number,
                    "is_acActiveive",
                    "must be 'Active' or 'Not_Active'",
                )

            rows.append(employee)
            row_numbers.append(row_number)

    rows_by_id = {row["employee_id"].strip(): (number, row) for number, row in zip(row_numbers, rows)}
    manager_by_id = {}
    for employee_id, (row_number, row) in rows_by_id.items():
        manager_id = row["manager_id"].strip()
        if manager_id and manager_id not in rows_by_id:
            raise _invalid(row_number, "manager_id", f"manager ID '{manager_id}' is unresolved")
        if manager_id:
            manager_by_id[employee_id] = manager_id

    checked = set()
    for employee_id in manager_by_id:
        path_ids = set()
        current_id = employee_id
        while current_id in manager_by_id and current_id not in checked:
            if current_id in path_ids:
                row_number, _ = rows_by_id[current_id]
                raise _invalid(
                    row_number,
                    "manager_id",
                    f"reporting cycle includes employee '{current_id}'",
                )
            path_ids.add(current_id)
            current_id = manager_by_id[current_id]
        checked.update(path_ids)

    return rows
