"""Offline enrichment CLI: link hr:Skill resources to Wikidata.

Spec: specs/SPEC-enrichment.md.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from rdflib import Graph

from enrichment import enrich_graph, load_cache
from pipeline.build_graph import serialize_graph

DEFAULT_INPUT = Path("data/generated/hr.ttl")
DEFAULT_CACHE = Path("enrichment/cache/wikidata_skills.csv")
DEFAULT_OUTPUT = Path("data/generated/hr-enriched.ttl")


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="python -m enrichment.enrich",
        description="Add Wikidata links and descriptions to hr:Skill resources.",
    )
    parser.add_argument("--input", type=Path, default=DEFAULT_INPUT, help="input Turtle graph")
    parser.add_argument("--cache", type=Path, default=DEFAULT_CACHE, help="tracked skill cache CSV")
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT, help="output Turtle graph")
    return parser


def _format_skills(skills: list[str]) -> str:
    return ", ".join(skills) if skills else "(none)"


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    if args.output.resolve() == args.input.resolve():
        print("error: --output must not overwrite --input", file=sys.stderr)
        return 2
    try:
        graph = Graph().parse(args.input, format="turtle")
        cache = load_cache(args.cache)
        enriched, matched, unmatched = enrich_graph(graph, cache)
        text = serialize_graph(enriched)
    except Exception as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1
    try:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(text, encoding="utf-8", newline="\n")
    except OSError as exc:
        print(f"error: cannot write {args.output}: {exc}", file=sys.stderr)
        return 1
    print(f"matched: {_format_skills(matched)}")
    print(f"unmatched: {_format_skills(unmatched)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
