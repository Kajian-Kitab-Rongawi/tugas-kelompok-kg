"""Tests for the Oxigraph HTTP boundary.

A stdlib stub server stands in for Oxigraph, so these tests use real HTTP and
need no Docker, no network, and no extra dependency.
"""

import json
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from types import SimpleNamespace

import pytest

from webapp.graph import (
    DEFAULT_ENDPOINT,
    StoreClient,
    StoreHTTPError,
    StoreResponseError,
    StoreTimeout,
    StoreUnreachable,
    store_url,
)

TURTLE = b"@prefix hr: <https://example.org/hr#> .\nhr:a a hr:Employee .\n"

BINDINGS = {
    "head": {"vars": ["employee", "employeeLabel"]},
    "results": {
        "bindings": [
            {
                "employee": {"type": "uri", "value": "https://example.org/hr#a"},
                "employeeLabel": {"type": "literal", "value": "Ada"},
            },
            {"employee": {"type": "uri", "value": "https://example.org/hr#b"}},
        ]
    },
}


class _Handler(BaseHTTPRequestHandler):
    def do_POST(self):
        self._handle("POST")

    def do_GET(self):
        self._handle("GET")

    def _handle(self, method):
        length = int(self.headers.get("Content-Length") or 0)
        body = self.rfile.read(length)
        self.server.calls.append(SimpleNamespace(method=method, path=self.path, headers=self.headers, body=body))
        status, content_type, payload = self.server.responder(self.path, self.headers)
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def log_message(self, *args):
        pass


@pytest.fixture
def stub():
    server = ThreadingHTTPServer(("127.0.0.1", 0), _Handler)
    server.calls = []
    server.responder = lambda path, headers: (200, "application/sparql-results+json", b"{}")
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    yield server
    server.shutdown()
    server.server_close()


def _client(stub, **kwargs):
    return StoreClient(f"http://127.0.0.1:{stub.server_address[1]}/query", **kwargs)


def test_store_url_replaces_the_query_path():
    assert store_url("http://127.0.0.1:7878/query") == "http://127.0.0.1:7878/store?default"
    assert store_url("https://store.internal:9999/sparql") == "https://store.internal:9999/store?default"


def test_default_endpoint_is_the_local_store():
    assert DEFAULT_ENDPOINT == "http://127.0.0.1:7878/query"


def test_select_posts_the_query_and_parses_bindings(stub):
    stub.responder = lambda path, headers: (200, "application/sparql-results+json", json.dumps(BINDINGS).encode())

    result = _client(stub).select("SELECT ?employee WHERE { ?employee a hr:Employee }")

    assert result == {
        "columns": ["employee", "employeeLabel"],
        "rows": [
            ["https://example.org/hr#a", "Ada"],
            ["https://example.org/hr#b", None],
        ],
    }
    (call,) = stub.calls
    assert call.method == "POST"
    assert call.path == "/query"
    assert call.headers["Accept"] == "application/sparql-results+json"
    assert call.body == b"query=SELECT+%3Femployee+WHERE+%7B+%3Femployee+a+hr%3AEmployee+%7D"


def test_select_returns_a_boolean_for_ask(stub):
    stub.responder = lambda path, headers: (200, "application/sparql-results+json", b'{"head":{},"boolean":true}')

    assert _client(stub).select("ASK { ?s ?p ?o }") == {"columns": [], "rows": [], "boolean": True}


@pytest.mark.parametrize(
    ("content_type", "payload"),
    [
        ("text/html", b"<html>nope</html>"),
        ("application/sparql-results+json", b"not json"),
        ("application/sparql-results+json", b'{"head": {}, "results": {"bindings": []}}'),
        (
            "application/sparql-results+json",
            b'{"head": {"vars": ["x"]}, "results": {"bindings": [{"x": 1}]}}',
        ),
        ("application/sparql-results+json", b"[1, 2]"),
        (
            "application/sparql-results+json",
            b'{"head": {"vars": ["x"]}, "boolean": "yes"}',
        ),
    ],
)
def test_select_rejects_bad_store_bodies(stub, content_type, payload):
    stub.responder = lambda path, headers: (200, content_type, payload)

    with pytest.raises(StoreResponseError):
        _client(stub).select("SELECT ?x WHERE { ?x ?p ?o }")


def test_raw_returns_the_content_type_and_body(stub):
    stub.responder = lambda path, headers: (200, "text/turtle", TURTLE)

    assert _client(stub).raw("CONSTRUCT WHERE { ?s ?p ?o }", "text/turtle") == ("text/turtle", TURTLE)


def test_fetch_graph_reads_the_store_url(stub):
    stub.responder = lambda path, headers: (200, "text/turtle", TURTLE)

    graph = _client(stub).fetch_graph()

    assert len(graph) == 1
    (call,) = stub.calls
    assert call.method == "GET"
    assert call.path == "/store?default"
    assert call.headers["Accept"] == "text/turtle"


def test_a_bad_query_keeps_the_store_status_and_message(stub):
    stub.responder = lambda path, headers: (400, "text/plain", b"Parse error at line 1")

    with pytest.raises(StoreHTTPError) as excinfo:
        _client(stub).select("SELECT")

    assert excinfo.value.status == 400
    assert excinfo.value.body == "Parse error at line 1"


def test_an_unreachable_store_raises_store_unreachable():
    # Bind a port, then close it: nothing listens there any more.
    probe = ThreadingHTTPServer(("127.0.0.1", 0), _Handler)
    endpoint = f"http://127.0.0.1:{probe.server_address[1]}/query"
    probe.server_close()

    # Windows retries a refused localhost connection for about 2 s before failing,
    # so the timeout must exceed that or the refusal is reported as a timeout.
    with pytest.raises(StoreUnreachable):
        StoreClient(endpoint, timeout=5).select("SELECT * WHERE { ?s ?p ?o }")


def test_a_slow_store_raises_store_timeout(stub):
    def slow(path, headers):
        time.sleep(0.5)
        return (200, "application/sparql-results+json", b"{}")

    stub.responder = slow

    with pytest.raises(StoreTimeout):
        _client(stub, timeout=0.1).select("SELECT * WHERE { ?s ?p ?o }")


def test_no_request_ever_targets_the_update_endpoint(stub):
    stub.responder = lambda path, headers: (200, "text/turtle", TURTLE)
    client = _client(stub)

    client.raw("DELETE WHERE { ?s ?p ?o }", "text/turtle")

    assert stub.calls
    assert all("/update" not in call.path for call in stub.calls)
