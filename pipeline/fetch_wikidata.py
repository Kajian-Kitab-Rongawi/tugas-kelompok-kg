"""Fetch the Wikidata employment snapshot on demand.

This module is the only part of the pipeline that touches the network. It is a
manual command; tests patch ``urllib.request.urlopen`` and never call WDQS.

    python -m pipeline.fetch_wikidata --limit 2000 --output data/raw/wikidata_linkedin.csv
"""

import argparse
import csv
import io
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ENDPOINT = "https://query.wikidata.org/sparql"
DEFAULT_LIMIT = 2000
DEFAULT_OUTPUT = Path("data/raw/wikidata_linkedin.csv")
TIMEOUT_SECONDS = 60
USER_AGENT = (
    "TK-KG-data-pipeline/1.0 "
    "(educational HR knowledge graph; "
    "+https://github.com/Kajian-Kitab-Rongawi/tugas-kelompok-kg)"
)

QUERY_TEMPLATE = """SELECT ?person ?personLabel ?personLinkedIn ?company ?companyLabel ?companyLinkedIn ?startDate ?endDate ?roleLabel WHERE {
  ?person wdt:P6634 ?personLinkedIn ;
          p:P108 ?statement .
  ?statement ps:P108 ?company ;
             pq:P580 ?startDate .
  FILTER(isLiteral(?startDate))
  ?company wdt:P4264 ?companyLinkedIn .
  OPTIONAL { ?statement pq:P582 ?endDate }
  FILTER(!BOUND(?endDate) || isLiteral(?endDate))
  OPTIONAL {
    ?statement pq:P39 ?position .
    ?position rdfs:label ?roleLabel .
    FILTER(LANG(?roleLabel) = "en")
  }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
}
LIMIT __LIMIT__"""


def build_query(limit: int) -> str:
    """Return the WDQS query with a validated positive row limit."""
    if limit <= 0:
        raise ValueError(f"limit must be a positive integer, got {limit}")
    return QUERY_TEMPLATE.replace("__LIMIT__", str(limit))


def _sorted_csv(text: str) -> str:
    """Return the CSV text with data rows sorted by person, company, and dates."""
    rows = list(csv.reader(io.StringIO(text)))
    if not rows:
        return text

    header, *data = rows
    data.sort(
        key=lambda row: tuple(
            row[index] if index < len(row) else "" for index in (0, 3, 6, 7)
        )
    )

    buffer = io.StringIO(newline="")
    writer = csv.writer(buffer, lineterminator="\r\n")
    writer.writerow(header)
    writer.writerows(data)
    return buffer.getvalue()


def fetch_wikidata(limit: int, output: Path) -> None:
    """Query WDQS once and write the UTF-8 CSV snapshot to ``output``."""
    query = build_query(limit)
    url = f"{ENDPOINT}?{urllib.parse.urlencode({'query': query})}"
    request = urllib.request.Request(
        url,
        headers={"User-Agent": USER_AGENT, "Accept": "text/csv"},
    )

    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:
            status = getattr(response, "status", 200)
            if not 200 <= status < 300:
                raise RuntimeError(
                    f"WDQS returned HTTP {status}; nothing was written. "
                    "Retry later or lower --limit."
                )
            payload = response.read()
    except urllib.error.HTTPError as exc:
        raise RuntimeError(
            f"WDQS returned HTTP {exc.code} ({exc.reason}); nothing was written. "
            "Retry later or lower --limit."
        ) from exc
    except urllib.error.URLError as exc:
        raise RuntimeError(
            f"could not reach WDQS at {ENDPOINT}: {exc.reason}; nothing was written. "
            "Check your network connection."
        ) from exc
    except TimeoutError as exc:
        raise RuntimeError(
            f"WDQS request to {ENDPOINT} timed out after {TIMEOUT_SECONDS}s; "
            "nothing was written. Retry later or lower --limit."
        ) from exc

    try:
        text = _sorted_csv(payload.decode("utf-8"))
    except UnicodeDecodeError as exc:
        raise RuntimeError("WDQS response is not valid UTF-8; nothing was written.") from exc

    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("w", encoding="utf-8", newline="") as destination:
        destination.write(text)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Fetch the Wikidata employment snapshot into a local CSV."
    )
    parser.add_argument(
        "--limit",
        type=int,
        default=DEFAULT_LIMIT,
        help=f"maximum rows to request (default: {DEFAULT_LIMIT})",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=DEFAULT_OUTPUT,
        help=f"snapshot path (default: {DEFAULT_OUTPUT})",
    )
    args = parser.parse_args(argv)

    try:
        fetch_wikidata(args.limit, args.output)
    except (ValueError, RuntimeError) as exc:
        parser.exit(1, f"error: {exc}\n")

    print(f"Wrote {args.output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
