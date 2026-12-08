"""Validate and normalize the Wikidata employment snapshot.

Step 2 of the pipeline: offline only. `read_wikidata_csv` enforces the
nine-column source contract and `normalize_rows` derives stable Q-ID fields,
normalized dates, deduplicated Employments, and the position election.
"""

import csv
import re
from datetime import date, datetime
from pathlib import Path

COLUMNS = (
    "person",
    "personLabel",
    "personLinkedIn",
    "company",
    "companyLabel",
    "companyLinkedIn",
    "startDate",
    "endDate",
    "roleLabel",
)
REQUIRED_NON_EMPTY = COLUMNS[:7]

QID_PATTERN = re.compile(r"Q[1-9][0-9]*")
ISO_DATE_PATTERN = re.compile(r"\d{4}-\d{2}-\d{2}(?:T.*)?")


def _invalid(row_number: int, field: str, message: str) -> ValueError:
    return ValueError(f"row {row_number}, field '{field}': {message}")


def _qid_from_uri(uri: str) -> str:
    segment = uri.rsplit("/", 1)[-1]
    if not QID_PATTERN.fullmatch(segment):
        raise ValueError(f"not a Wikidata entity URI ending in a Q-ID: {uri!r}")
    return segment


def _parse_date(value: str) -> date:
    if not ISO_DATE_PATTERN.fullmatch(value):
        raise ValueError(f"not an ISO 8601 date or date-time: {value!r}")
    try:
        return datetime.fromisoformat(value).date()
    except ValueError as exc:
        raise ValueError(f"not a valid ISO 8601 date or date-time: {value!r}") from exc


def read_wikidata_csv(path: Path) -> list[dict[str, str]]:
    """Read and validate the snapshot, returning the nine contract columns."""
    with path.open(encoding="utf-8", newline="") as source:
        reader = csv.DictReader(source)
        headers = reader.fieldnames
        if not headers:
            raise _invalid(1, "header", "missing CSV header")
        if len(headers) != len(set(headers)):
            raise _invalid(1, "header", "duplicate CSV column name")
        missing = [column for column in COLUMNS if column not in headers]
        if missing:
            raise _invalid(
                1, "header", f"missing required field(s): {', '.join(missing)}"
            )

        rows = []
        for row_number, row in enumerate(reader, start=2):
            if None in row:
                raise _invalid(row_number, "CSV row", "contains more values than headers")

            record = {column: (row.get(column) or "").strip() for column in COLUMNS}
            for field in REQUIRED_NON_EMPTY:
                if not record[field]:
                    raise _invalid(row_number, field, "must not be empty")

            _require_qid(record["person"], row_number, "person")
            _require_qid(record["company"], row_number, "company")

            start = _require_date(record["startDate"], row_number, "startDate")
            if record["endDate"]:
                end = _require_date(record["endDate"], row_number, "endDate")
                if start > end:
                    raise _invalid(row_number, "endDate", "must not be before startDate")

            rows.append(record)

    return rows


def _require_qid(uri: str, row_number: int, field: str) -> str:
    try:
        return _qid_from_uri(uri)
    except ValueError as exc:
        raise _invalid(
            row_number, field, f"must be a Wikidata entity URI ending in a Q-ID, got {uri!r}"
        ) from exc


def _require_date(value: str, row_number: int, field: str) -> date:
    try:
        return _parse_date(value)
    except ValueError as exc:
        raise _invalid(
            row_number, field, f"must be an ISO 8601 date or date-time, got {value!r}"
        ) from exc


def _employment_key(
    person_qid: str, company_qid: str, start: date, end: date | None
) -> str:
    end_part = f"{end:%Y%m%d}" if end else "ongoing"
    return f"employment-{person_qid}-{company_qid}-{start:%Y%m%d}-{end_part}"


def normalize_rows(rows: list[dict[str, str]]) -> list[dict[str, str]]:
    """Normalize dates, deduplicate Employments, and elect current Positions."""
    records: list[dict[str, str]] = []
    seen: dict[tuple[str, str, str, str], dict] = {}

    for row in rows:
        start = _parse_date(row["startDate"])
        end = _parse_date(row["endDate"]) if row["endDate"] else None
        key = (
            row["person"],
            row["company"],
            start.isoformat(),
            end.isoformat() if end else "",
        )

        if key in seen:
            existing = seen[key]
            role = row["roleLabel"].strip()
            if not existing["roleLabel"] and role:
                existing["roleLabel"] = role
            continue

        person_qid = _qid_from_uri(row["person"])
        company_qid = _qid_from_uri(row["company"])
        record = {
            "person": row["person"],
            "personLabel": row["personLabel"].strip(),
            "personLinkedIn": row["personLinkedIn"].strip(),
            "company": row["company"],
            "companyLabel": row["companyLabel"].strip(),
            "companyLinkedIn": row["companyLinkedIn"].strip(),
            "startDate": start.isoformat(),
            "endDate": end.isoformat() if end else "",
            "roleLabel": row["roleLabel"].strip(),
            "personQID": person_qid,
            "companyQID": company_qid,
            "employmentKey": _employment_key(person_qid, company_qid, start, end),
            "hasPosition": False,
        }
        seen[key] = record
        records.append(record)

    _elect_positions(records)
    return records


def _elect_positions(records: list[dict]) -> None:
    """Mark at most one ongoing Employment per Employee with ``hasPosition``.

    The elected Employment has the latest ``startDate``; equal start dates break
    the tie by the ascending Employment key. Closed Employments are never elected.
    """
    elected: dict[str, dict] = {}
    for record in records:
        if record["endDate"] or not record["roleLabel"]:
            continue
        current = elected.get(record["personQID"])
        if current is None or (
            record["startDate"] > current["startDate"]
            or (
                record["startDate"] == current["startDate"]
                and record["employmentKey"] < current["employmentKey"]
            )
        ):
            elected[record["personQID"]] = record

    for record in elected.values():
        record["hasPosition"] = True
