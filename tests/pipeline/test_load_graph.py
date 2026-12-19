"""Offline tests for the Oxigraph loader.

``urllib.request.urlopen`` is always patched, so no test needs a live service.
"""

import urllib.error
import urllib.request

import pytest

from pipeline.load_graph import DEFAULT_ENDPOINT, main, replace_graph

TURTLE = (
    "@prefix hr: <https://example.org/hr#> .\n"
    "hr:employee-Q1 a hr:Employee .\n"
)


class FakeResponse:
    def __init__(self, status=200):
        self.status = status

    def read(self):
        return b""

    def __enter__(self):
        return self

    def __exit__(self, *exc_info):
        return False


def patch_urlopen(monkeypatch, result):
    calls = []

    def fake_urlopen(request, *args, **kwargs):
        calls.append(request)
        if isinstance(result, BaseException):
            raise result
        return result

    monkeypatch.setattr(urllib.request, "urlopen", fake_urlopen)
    return calls


def write_turtle(tmp_path):
    path = tmp_path / "hr.ttl"
    path.write_text(TURTLE, encoding="utf-8", newline="\n")
    return path


def test_replaces_the_default_graph_with_put(monkeypatch, tmp_path):
    calls = patch_urlopen(monkeypatch, FakeResponse())

    replace_graph(write_turtle(tmp_path))

    assert len(calls) == 1
    request = calls[0]
    assert request.get_method() == "PUT"
    assert request.full_url == DEFAULT_ENDPOINT
    assert request.data == TURTLE.encode("utf-8")

    headers = {key.lower(): value for key, value in request.header_items()}
    assert headers["content-type"] == "text/turtle"


def test_uses_the_given_endpoint(monkeypatch, tmp_path):
    calls = patch_urlopen(monkeypatch, FakeResponse())
    endpoint = "http://127.0.0.1:7878/store?default"

    replace_graph(write_turtle(tmp_path), endpoint)

    assert calls[0].full_url == endpoint


def test_sends_the_turtle_bytes_verbatim(monkeypatch, tmp_path):
    calls = patch_urlopen(monkeypatch, FakeResponse())
    path = tmp_path / "hr.ttl"
    payload = 'hr:x a hr:Employee ;\n    rdfs:label "Zoë" .\n'
    path.write_text(payload, encoding="utf-8", newline="\n")

    replace_graph(path)

    assert calls[0].data == payload.encode("utf-8")


def test_raises_on_http_error(monkeypatch, tmp_path):
    error = urllib.error.HTTPError(DEFAULT_ENDPOINT, 400, "Bad Request", {}, None)
    patch_urlopen(monkeypatch, error)

    with pytest.raises(RuntimeError, match="400"):
        replace_graph(write_turtle(tmp_path))


def test_raises_on_network_error(monkeypatch, tmp_path):
    patch_urlopen(monkeypatch, urllib.error.URLError("connection refused"))

    with pytest.raises(RuntimeError, match="connection refused"):
        replace_graph(write_turtle(tmp_path))


def test_raises_on_non_2xx_status(monkeypatch, tmp_path):
    patch_urlopen(monkeypatch, FakeResponse(status=500))

    with pytest.raises(RuntimeError, match="500"):
        replace_graph(write_turtle(tmp_path))


def test_cli_loads_the_input(monkeypatch, tmp_path):
    calls = patch_urlopen(monkeypatch, FakeResponse())

    assert main(["--input", str(write_turtle(tmp_path))]) == 0
    assert calls[0].get_method() == "PUT"


def test_cli_reads_the_endpoint_from_the_environment(monkeypatch, tmp_path):
    monkeypatch.setenv("HR_OXIGRAPH_ENDPOINT", "http://127.0.0.1:7878/query")
    calls = patch_urlopen(monkeypatch, FakeResponse())

    assert main(["--input", str(write_turtle(tmp_path))]) == 0

    assert calls[0].full_url == "http://127.0.0.1:7878/store?default"


def test_cli_flag_wins_over_the_environment(monkeypatch, tmp_path):
    monkeypatch.setenv("HR_OXIGRAPH_ENDPOINT", "http://127.0.0.1:7878/query")
    calls = patch_urlopen(monkeypatch, FakeResponse())
    endpoint = "http://127.0.0.1:9999/store?default"

    assert main(["--input", str(write_turtle(tmp_path)), "--endpoint", endpoint]) == 0

    assert calls[0].full_url == endpoint


def test_cli_uses_the_default_when_the_environment_is_unset(monkeypatch, tmp_path):
    monkeypatch.delenv("HR_OXIGRAPH_ENDPOINT", raising=False)
    calls = patch_urlopen(monkeypatch, FakeResponse())

    assert main(["--input", str(write_turtle(tmp_path))]) == 0

    assert calls[0].full_url == DEFAULT_ENDPOINT


def test_cli_uses_the_default_when_the_environment_is_empty(monkeypatch, tmp_path):
    monkeypatch.setenv("HR_OXIGRAPH_ENDPOINT", "")
    calls = patch_urlopen(monkeypatch, FakeResponse())

    assert main(["--input", str(write_turtle(tmp_path))]) == 0

    assert calls[0].full_url == DEFAULT_ENDPOINT


def test_cli_keeps_the_environment_port(monkeypatch, tmp_path):
    monkeypatch.setenv("HR_OXIGRAPH_ENDPOINT", "http://127.0.0.1:9999/query")
    calls = patch_urlopen(monkeypatch, FakeResponse())

    assert main(["--input", str(write_turtle(tmp_path))]) == 0

    assert calls[0].full_url == "http://127.0.0.1:9999/store?default"


def test_cli_rejects_a_missing_input(monkeypatch, tmp_path):
    calls = patch_urlopen(monkeypatch, FakeResponse())

    with pytest.raises(SystemExit) as excinfo:
        main(["--input", str(tmp_path / "absent.ttl")])

    assert excinfo.value.code != 0
    assert calls == []


def test_cli_reports_a_failed_load(monkeypatch, tmp_path):
    patch_urlopen(monkeypatch, urllib.error.URLError("connection refused"))

    with pytest.raises(SystemExit) as excinfo:
        main(["--input", str(write_turtle(tmp_path))])

    assert excinfo.value.code != 0
