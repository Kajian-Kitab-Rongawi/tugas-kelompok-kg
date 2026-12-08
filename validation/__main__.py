"""Command line: python -m validation <data.ttl> [--demo] [--json <report.json>]

Exit codes: 0 conforms, 1 has Violations, 2 input error.
"""

import argparse
import json
import sys
from collections import Counter
from pathlib import Path

from rdflib import Graph

from validation import validate_graph


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m validation", description=__doc__.splitlines()[0])
    parser.add_argument("data", type=Path, help="Turtle file to validate")
    parser.add_argument("--demo", action="store_true", help="add the demo violations in memory")
    parser.add_argument("--json", type=Path, metavar="REPORT", help="write the JSON report here")
    args = parser.parse_args(argv)

    if not args.data.is_file():
        print(f"error: file not found: {args.data}", file=sys.stderr)
        return 2
    try:
        graph = Graph().parse(args.data, format="turtle")
    except Exception as exc:  # rdflib raises several parser-specific types
        print(f"error: cannot parse {args.data}: {exc}", file=sys.stderr)
        return 2

    report = validate_graph(graph, demo=args.demo)

    status = "conforms" if report["conforms"] else "does not conform"
    print(
        f"{args.data}: {status} "
        f"({report['violationCount']} violations, {report['warningCount']} warnings)"
    )
    counts = Counter((r["severity"], r["shape"].rsplit("#", 1)[-1]) for r in report["results"])
    for (severity, shape), count in sorted(counts.items()):
        print(f"  {severity:<9} {shape}: {count}")

    if args.json:
        args.json.parent.mkdir(parents=True, exist_ok=True)
        args.json.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
        print(f"Report written to {args.json}")

    return 0 if report["conforms"] else 1


if __name__ == "__main__":
    sys.exit(main())
