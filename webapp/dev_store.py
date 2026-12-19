"""Wait for local Oxigraph readiness and load the HR graph.

Used by ``pnpm dev`` so spinning up the whole stack populates an empty store
without overwriting an already loaded one, and by ``pnpm store:load``
(``--replace``) to replace the store's default graph.

Without ``--input``, the enriched graph written by ``python -m enrichment.enrich``
is preferred over the pipeline graph when it is at least as new (spec:
SPEC-pnpm-workspace.md, delta 2026-12-19).
"""

import argparse
import http.client
import sys
import time
from collections.abc import Callable
from pathlib import Path

from pipeline.load_graph import replace_graph
from webapp.graph import (
    StoreClient,
    StoreHTTPError,
    StoreResponseError,
    StoreTimeout,
    StoreUnreachable,
    store_url,
)

DEFAULT_GRAPH_PATH = Path("data/generated/hr.ttl")
ENRICHED_GRAPH_PATH = Path("data/generated/hr-enriched.ttl")
WAIT_TIMEOUT_SECONDS = 15.0
POLL_INTERVAL_SECONDS = 0.25
STORE_RETRY_ERRORS = (
    StoreUnreachable,
    StoreTimeout,
    StoreHTTPError,
    StoreResponseError,
    http.client.HTTPException,
    OSError,
    ValueError,
)


def select_graph(
    base: Path = DEFAULT_GRAPH_PATH, enriched: Path = ENRICHED_GRAPH_PATH
) -> tuple[Path, str | None]:
    """Choose the graph to load: the enriched one unless it is older than the base one.

    Returns the path and an optional warning. The path may not exist; the caller
    reports that case.
    """
    if not enriched.is_file():
        return base, None
    if base.is_file() and enriched.stat().st_mtime < base.stat().st_mtime:
        return base, (
            f"{enriched} is older than {base}, so {base} is loaded instead; "
            "re-run 'uv run python -m enrichment.enrich' to refresh the enriched graph."
        )
    return enriched, None


def _wait_until_ready(
    client: StoreClient,
    timeout_seconds: float,
    poll_interval: float,
    sleep: Callable[[float], None],
    monotonic: Callable[[], float],
) -> bool:
    """Poll ``ASK { ?s ?p ?o }`` until Oxigraph responds or ``timeout_seconds`` elapses."""
    deadline = monotonic() + timeout_seconds
    while True:
        try:
            result = client.select("ASK { ?s ?p ?o }")
            return bool(result.get("boolean"))
        except StoreHTTPError as exc:
            if 400 <= exc.status < 500:
                raise
            if monotonic() >= deadline:
                raise
            sleep(poll_interval)
        except STORE_RETRY_ERRORS:
            if monotonic() >= deadline:
                raise
            sleep(poll_interval)


def ensure_store(
    client: StoreClient | None = None,
    turtle_path: Path = DEFAULT_GRAPH_PATH,
    loader: Callable[[Path, str], None] = replace_graph,
    timeout_seconds: float = WAIT_TIMEOUT_SECONDS,
    poll_interval: float = POLL_INTERVAL_SECONDS,
    sleep: Callable[[float], None] = time.sleep,
    monotonic: Callable[[], float] = time.monotonic,
    replace: bool = False,
) -> str:
    """Wait for Oxigraph and load ``turtle_path`` if the default graph is empty.

    With ``replace=True`` the graph is loaded even when the store already has data.
    """
    store = client or StoreClient(timeout=2.0)
    has_triples = _wait_until_ready(store, timeout_seconds, poll_interval, sleep, monotonic)
    if has_triples and not replace:
        return "populated"
    if not turtle_path.is_file():
        return "missing_graph"
    loader(turtle_path, store_url(store.endpoint))
    return "loaded"


def main(
    argv: list[str] | None = None,
    client: StoreClient | None = None,
    loader: Callable[[Path, str], None] = replace_graph,
    sleep: Callable[[float], None] = time.sleep,
    monotonic: Callable[[], float] = time.monotonic,
) -> int:
    """CLI entrypoint for ``python -m webapp.dev_store``."""
    parser = argparse.ArgumentParser(
        description="Wait for local Oxigraph and load the HR graph (only if empty, unless --replace)."
    )
    parser.add_argument(
        "--input",
        type=Path,
        default=None,
        help=(
            f"Turtle graph path (default: {ENRICHED_GRAPH_PATH} when it is at least as new as "
            f"{DEFAULT_GRAPH_PATH}, else {DEFAULT_GRAPH_PATH})"
        ),
    )
    parser.add_argument(
        "--replace",
        action="store_true",
        help="Replace the default graph even when the store already has data",
    )
    parser.add_argument(
        "--timeout",
        type=float,
        default=WAIT_TIMEOUT_SECONDS,
        help=f"Seconds to wait for Oxigraph (default: {WAIT_TIMEOUT_SECONDS})",
    )
    args = parser.parse_args(argv)

    turtle_path, warning = (args.input, None) if args.input else select_graph()

    try:
        status = ensure_store(
            client=client,
            turtle_path=turtle_path,
            loader=loader,
            timeout_seconds=args.timeout,
            sleep=sleep,
            monotonic=monotonic,
            replace=args.replace,
        )
    except (OSError, RuntimeError, *STORE_RETRY_ERRORS) as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1

    if status == "populated":
        print("Oxigraph already has data; skipping load.")
        return 0
    if status == "loaded":
        if warning:
            print(f"warning: {warning}", file=sys.stderr)
        if args.replace:
            print(f"Replaced the Oxigraph default graph with {turtle_path}.")
        else:
            print(f"Oxigraph was empty; loaded {turtle_path}.")
        return 0

    hint = (
        f"{turtle_path} was not found. "
        "Build it with 'uv run python -m pipeline.build_graph "
        "--input data/raw/wikidata_linkedin.csv --output data/generated/hr.ttl --seed 42', "
        "optionally enrich it with 'uv run python -m enrichment.enrich', "
        "then run 'pnpm store:load'."
    )
    if args.replace:
        # A load command must not succeed without loading anything.
        print(f"error: {hint}", file=sys.stderr)
        return 1
    # pnpm dev continues so the dev servers start and the UI shows the empty state.
    print(f"Oxigraph is empty and {hint}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
