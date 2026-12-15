"""On-demand Wikidata refresh for the tracked skill cache.

This is the only enrichment code that touches the network. It is a manual
command; tests patch ``urllib.request.urlopen`` and never call Wikidata.

    python -m enrichment.refresh --cache enrichment/cache/wikidata_skills.csv
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Callable
from datetime import date
from pathlib import Path

from enrichment import CACHE_COLUMNS, CacheRow, load_cache

ENDPOINT = "https://www.wikidata.org/w/api.php"
DEFAULT_CACHE = Path("enrichment/cache/wikidata_skills.csv")
TIMEOUT_SECONDS = 30
USER_AGENT = (
    "TK-KG-enrichment/1.0 "
    "(educational HR knowledge graph; "
    "+https://github.com/Kajian-Kitab-Rongawi/tugas-kelompok-kg)"
)


def _english_value(entity: dict, field: str) -> str:
    localized = entity.get(field)
    if not isinstance(localized, dict):
        return ""
    english = localized.get("en")
    if not isinstance(english, dict):
        return ""
    value = english.get("value", "")
    if not isinstance(value, str):
        raise RuntimeError(f"Wikidata returned a non-string {field} value.")
    return value


def _parse_item(payload: bytes, qid: str) -> tuple[str, str, str]:
    try:
        data = json.loads(payload.decode("utf-8"))
    except (UnicodeDecodeError, ValueError) as exc:
        raise RuntimeError(f"Wikidata returned invalid JSON for {qid}; cache unchanged.") from exc
    if not isinstance(data, dict) or not isinstance(data.get("entities"), dict):
        raise RuntimeError(f"Wikidata returned an unexpected response for {qid}; cache unchanged.")
    entity = data["entities"].get(qid)
    if not isinstance(entity, dict) or "missing" in entity:
        raise RuntimeError(f"Wikidata item {qid} was not found; cache unchanged.")
    revision = entity.get("lastrevid")
    return (
        _english_value(entity, "labels"),
        _english_value(entity, "descriptions"),
        "" if revision is None else str(revision),
    )


def fetch_item(qid: str) -> tuple[str, str, str]:
    """Return ``(label, description, revision)`` for one confirmed Wikidata item."""
    query = urllib.parse.urlencode(
        {
            "action": "wbgetentities",
            "ids": qid,
            "props": "labels|descriptions|info",
            "languages": "en",
            "format": "json",
        }
    )
    request = urllib.request.Request(
        f"{ENDPOINT}?{query}",
        headers={"User-Agent": USER_AGENT, "Accept": "application/json"},
    )
    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:
            status = getattr(response, "status", 200)
            if not 200 <= status < 300:
                raise RuntimeError(
                    f"Wikidata returned HTTP {status} for {qid}; cache unchanged."
                )
            payload = response.read()
    except urllib.error.HTTPError as exc:
        raise RuntimeError(
            f"Wikidata returned HTTP {exc.code} ({exc.reason}) for {qid}; cache unchanged."
        ) from exc
    except urllib.error.URLError as exc:
        raise RuntimeError(
            f"could not reach Wikidata at {ENDPOINT}: {exc.reason}; cache unchanged."
        ) from exc
    except TimeoutError as exc:
        raise RuntimeError(
            f"Wikidata request for {qid} timed out after {TIMEOUT_SECONDS}s; cache unchanged."
        ) from exc
    return _parse_item(payload, qid)


def _write_cache(path: Path, rows: list[CacheRow]) -> None:
    temp = path.with_name(path.name + ".tmp")
    try:
        with temp.open("w", encoding="utf-8", newline="") as handle:
            writer = csv.writer(handle, lineterminator="\n")
            writer.writerow(CACHE_COLUMNS)
            for row in rows:
                writer.writerow(
                    (
                        row.skill_label,
                        row.qid,
                        row.wikidata_label,
                        row.description,
                        row.revision,
                        row.retrieved,
                    )
                )
        os.replace(temp, path)
    finally:
        if temp.exists():
            temp.unlink()


def refresh_cache(path: Path, today: Callable[[], date] = date.today) -> None:
    """Refresh every row in ``path`` from Wikidata and rewrite it only on success."""
    cache = load_cache(path)
    retrieved = today().isoformat()
    updated: list[CacheRow] = []
    for row in cache.values():
        label, description, revision = fetch_item(row.qid)
        updated.append(
            CacheRow(
                skill_label=row.skill_label,
                qid=row.qid,
                wikidata_label=label,
                description=description,
                revision=revision,
                retrieved=retrieved,
            )
        )
    _write_cache(path, updated)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Refresh cached labels, descriptions, and revisions from Wikidata."
    )
    parser.add_argument(
        "--cache",
        type=Path,
        default=DEFAULT_CACHE,
        help=f"cache CSV path (default: {DEFAULT_CACHE})",
    )
    args = parser.parse_args(argv)
    try:
        refresh_cache(args.cache)
    except (OSError, ValueError, RuntimeError) as exc:
        parser.exit(1, f"error: {exc}\n")
    print(f"Refreshed {args.cache}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
