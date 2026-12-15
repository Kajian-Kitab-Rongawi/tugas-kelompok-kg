"""The HTTP boundary to the local Oxigraph store (spec: specs/SPEC-web-app.md).

Everything that talks SPARQL over HTTP goes through ``StoreClient``; no other module
opens a socket to the store. Only the read-only ``/query`` endpoint is ever called.
"""

import json
import os
import urllib.error
import urllib.parse
import urllib.request
from urllib.parse import urlsplit, urlunsplit

from rdflib import Graph

DEFAULT_ENDPOINT = "http://127.0.0.1:7878/query"
TIMEOUT_SECONDS = 30.0
SPARQL_JSON = "application/sparql-results+json"


class StoreUnreachable(Exception):
    """The store refused the connection or could not be resolved."""


class StoreTimeout(Exception):
    """The store did not answer within the timeout."""


class StoreHTTPError(Exception):
    """The store answered with a non-2xx status; keep its message for the console."""

    def __init__(self, status: int, body: str):
        super().__init__(f"Oxigraph returned HTTP {status}: {body}")
        self.status = status
        self.body = body


class StoreResponseError(Exception):
    """The store answered 2xx with a body we cannot use."""


def parse_sparql_json(content_type: str, body: bytes) -> dict:
    """Validate a SPARQL JSON response and return a shared result shape.

    Returns ``{"kind": "boolean", "value": bool}`` or
    ``{"kind": "bindings", "columns": [...], "rows": [[str | None, ...]]}``.
    """
    media = content_type.split(";")[0].strip().lower()
    if media != SPARQL_JSON:
        raise StoreResponseError(f"the store answered {content_type!r}; expected {SPARQL_JSON}")
    try:
        payload = json.loads(body)
    except (TypeError, ValueError) as exc:
        raise StoreResponseError(f"the store did not return valid SPARQL JSON: {exc}") from exc
    if not isinstance(payload, dict):
        raise StoreResponseError("the store returned a non-object SPARQL JSON body")
    if "boolean" in payload:
        if not isinstance(payload["boolean"], bool):
            raise StoreResponseError("the store returned a non-boolean ASK answer")
        return {"kind": "boolean", "value": payload["boolean"]}
    try:
        columns = payload["head"]["vars"]
        bindings = payload["results"]["bindings"]
    except (KeyError, TypeError) as exc:
        raise StoreResponseError("the store returned malformed SPARQL bindings JSON") from exc
    if not isinstance(columns, list) or not all(isinstance(name, str) for name in columns):
        raise StoreResponseError("the store returned invalid SPARQL result columns")
    if not isinstance(bindings, list):
        raise StoreResponseError("the store returned invalid SPARQL result bindings")
    rows = []
    for row in bindings:
        if not isinstance(row, dict):
            raise StoreResponseError("the store returned a non-object SPARQL result row")
        values: list[str | None] = []
        for name in columns:
            binding = row.get(name)
            if binding is None:
                values.append(None)
            elif isinstance(binding, dict) and isinstance(binding.get("value"), str):
                values.append(binding["value"])
            else:
                raise StoreResponseError(f"the store returned an invalid binding for {name!r}")
        rows.append(values)
    return {"kind": "bindings", "columns": columns, "rows": rows}


def store_url(endpoint: str) -> str:
    """Return the Graph Store Protocol URL for the store behind ``endpoint``."""
    parts = urlsplit(endpoint)
    return urlunsplit((parts.scheme, parts.netloc, "/store", "default", ""))


class StoreClient:
    """Send SPARQL queries and fetch graphs from Oxigraph over HTTP."""

    def __init__(self, endpoint: str | None = None, timeout: float = TIMEOUT_SECONDS):
        self.endpoint = endpoint or os.environ.get("HR_OXIGRAPH_ENDPOINT") or DEFAULT_ENDPOINT
        self.timeout = timeout

    def select(self, query: str) -> dict:
        """Run a SELECT or ASK and return ``{"columns", "rows"}`` or ``{"boolean"}``.

        Row values are strings, or ``None`` for an unbound variable, so the result
        can pass straight to JSON.
        """
        content_type, body = self.raw(query, SPARQL_JSON)
        parsed = parse_sparql_json(content_type, body)
        if parsed["kind"] == "boolean":
            return {"columns": [], "rows": [], "boolean": parsed["value"]}
        return {"columns": parsed["columns"], "rows": parsed["rows"]}

    def raw(self, query: str, accept: str) -> tuple[str, bytes]:
        """Return the store's ``Content-Type`` and body for ``query``."""
        request = urllib.request.Request(
            self.endpoint,
            data=urllib.parse.urlencode({"query": query}).encode("utf-8"),
            headers={"Accept": accept, "Content-Type": "application/x-www-form-urlencoded"},
            method="POST",
        )
        return self._request(request)

    def fetch_graph(self) -> Graph:
        """Return the default graph as Turtle, parsed with rdflib."""
        request = urllib.request.Request(store_url(self.endpoint), headers={"Accept": "text/turtle"})
        _, body = self._request(request)
        try:
            return Graph().parse(data=body, format="turtle")
        except Exception as exc:  # rdflib raises several parser-specific types
            raise StoreResponseError(f"the store did not return Turtle: {exc}") from exc

    def _request(self, request: urllib.request.Request) -> tuple[str, bytes]:
        try:
            with urllib.request.urlopen(request, timeout=self.timeout) as response:
                return response.headers.get("Content-Type", ""), response.read()
        except urllib.error.HTTPError as exc:
            raise StoreHTTPError(exc.code, exc.read().decode("utf-8", "replace")) from exc
        except urllib.error.URLError as exc:
            if isinstance(exc.reason, TimeoutError):
                raise StoreTimeout(f"Oxigraph at {self.endpoint} timed out after {self.timeout}s") from exc
            raise StoreUnreachable(f"Oxigraph is not reachable at {self.endpoint}: {exc.reason}") from exc
        except TimeoutError as exc:
            raise StoreTimeout(f"Oxigraph at {self.endpoint} timed out after {self.timeout}s") from exc
