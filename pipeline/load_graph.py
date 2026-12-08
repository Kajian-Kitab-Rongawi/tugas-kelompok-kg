"""Replace the local Oxigraph default graph with a Turtle graph.

This is the final step of the pipeline and the only part that writes to Oxigraph.
It uses the Graph Store Protocol: an HTTP ``PUT`` to ``/store?default`` replaces
the default graph, so rerunning never duplicates triples or leaves stale ones.

    python -m pipeline.load_graph --input data/generated/hr.ttl \
        --endpoint 'http://localhost:7878/store?default'
"""

import argparse
import urllib.error
import urllib.request
from pathlib import Path

DEFAULT_ENDPOINT = "http://localhost:7878/store?default"
CONTENT_TYPE = "text/turtle"
TIMEOUT_SECONDS = 60


def replace_graph(turtle_path: Path, endpoint: str = DEFAULT_ENDPOINT) -> None:
    """Replace the default graph at ``endpoint`` with the file at ``turtle_path``."""
    payload = turtle_path.read_bytes()
    request = urllib.request.Request(
        endpoint,
        data=payload,
        method="PUT",
        headers={"Content-Type": CONTENT_TYPE},
    )

    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:
            status = getattr(response, "status", 200)
            if not 200 <= status < 300:
                raise RuntimeError(
                    f"Oxigraph returned HTTP {status} for {endpoint}; the graph was not "
                    "replaced. Is the service running?"
                )
            response.read()
    except urllib.error.HTTPError as exc:
        raise RuntimeError(
            f"Oxigraph returned HTTP {exc.code} ({exc.reason}) for {endpoint}; the graph "
            "was not replaced. Check the endpoint and that the service is running."
        ) from exc
    except urllib.error.URLError as exc:
        raise RuntimeError(
            f"could not reach Oxigraph at {endpoint}: {exc.reason}. "
            "Start it with 'docker compose up -d'."
        ) from exc
    except TimeoutError as exc:
        raise RuntimeError(
            f"Oxigraph at {endpoint} timed out after {TIMEOUT_SECONDS}s; the graph was not "
            "replaced."
        ) from exc


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Replace the local Oxigraph default graph with a Turtle graph."
    )
    parser.add_argument("--input", type=Path, required=True, help="Turtle graph path")
    parser.add_argument(
        "--endpoint",
        default=DEFAULT_ENDPOINT,
        help=f"Graph Store Protocol endpoint (default: {DEFAULT_ENDPOINT})",
    )
    args = parser.parse_args(argv)

    if not args.input.is_file():
        parser.exit(2, f"error: input file not found: {args.input}\n")

    try:
        replace_graph(args.input, args.endpoint)
    except (OSError, RuntimeError) as exc:
        parser.exit(1, f"error: {exc}\n")

    print(f"Loaded {args.input} into {args.endpoint}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
