"""Wait for local Oxigraph readiness and auto-load the generated graph if empty.

Used by ``pnpm dev`` so spinning up the whole stack populates an empty store
without overwriting an already loaded one.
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
) -> str:
    """Wait for Oxigraph and load ``turtle_path`` if the default graph is empty."""
    store = client or StoreClient(timeout=2.0)
    has_triples = _wait_until_ready(store, timeout_seconds, poll_interval, sleep, monotonic)
    if has_triples:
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
        description="Wait for local Oxigraph and auto-load the HR graph if empty."
    )
    parser.add_argument(
        "--input",
        type=Path,
        default=DEFAULT_GRAPH_PATH,
        help=f"Turtle graph path (default: {DEFAULT_GRAPH_PATH})",
    )
    parser.add_argument(
        "--timeout",
        type=float,
        default=WAIT_TIMEOUT_SECONDS,
        help=f"Seconds to wait for Oxigraph (default: {WAIT_TIMEOUT_SECONDS})",
    )
    args = parser.parse_args(argv)

    try:
        status = ensure_store(
            client=client,
            turtle_path=args.input,
            loader=loader,
            timeout_seconds=args.timeout,
            sleep=sleep,
            monotonic=monotonic,
        )
    except (OSError, RuntimeError, *STORE_RETRY_ERRORS) as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1

    if status == "populated":
        print("Oxigraph already has data; skipping load.")
    elif status == "loaded":
        print(f"Oxigraph was empty; loaded {args.input}.")
    else:
        print(
            f"Oxigraph is empty and {args.input} was not found. "
            "Build it with 'uv run python -m pipeline.build_graph "
            "--input data/raw/wikidata_linkedin.csv --output data/generated/hr.ttl --seed 42' "
            "then run 'pnpm store:load'."
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
