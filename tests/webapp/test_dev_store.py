"""Offline tests for the dev-mode Oxigraph readiness and auto-load helper."""

import http.client
import json

import pytest

from webapp import dev_store
from webapp.graph import StoreHTTPError, StoreResponseError, StoreUnreachable


class FakeClock:
    def __init__(self, step: float = 0.5):
        self.now = 0.0
        self.step = step
        self.sleeps: list[float] = []

    def monotonic(self) -> float:
        return self.now

    def sleep(self, seconds: float) -> None:
        self.sleeps.append(seconds)
        self.now += self.step


class FakeStore:
    def __init__(self, outcomes: list[dict | Exception], endpoint: str = "http://127.0.0.1:7878/query"):
        self.outcomes = list(outcomes)
        self.endpoint = endpoint
        self.queries: list[str] = []

    def select(self, query: str) -> dict:
        self.queries.append(query)
        outcome = self.outcomes.pop(0) if len(self.outcomes) > 1 else self.outcomes[0]
        if isinstance(outcome, Exception):
            raise outcome
        return outcome


def test_skips_loading_when_store_already_has_triples(tmp_path):
    store = FakeStore([{"columns": [], "rows": [], "boolean": True}])
    loaded: list[tuple] = []
    turtle = tmp_path / "hr.ttl"
    turtle.write_text("@prefix hr: <https://example.org/hr#> .\n", encoding="utf-8")

    status = dev_store.ensure_store(
        client=store,
        turtle_path=turtle,
        loader=lambda path, url: loaded.append((path, url)),
    )

    assert status == "populated"
    assert store.queries == ["ASK { ?s ?p ?o }"]
    assert loaded == []


def test_loads_generated_graph_when_store_is_empty(tmp_path):
    store = FakeStore([{"columns": [], "rows": [], "boolean": False}])
    loaded: list[tuple] = []
    turtle = tmp_path / "hr.ttl"
    turtle.write_text("@prefix hr: <https://example.org/hr#> .\n", encoding="utf-8")

    status = dev_store.ensure_store(
        client=store,
        turtle_path=turtle,
        loader=lambda path, url: loaded.append((path, url)),
    )

    assert status == "loaded"
    assert loaded == [(turtle, "http://127.0.0.1:7878/store?default")]


def test_returns_missing_graph_when_empty_and_turtle_absent(tmp_path):
    store = FakeStore([{"columns": [], "rows": [], "boolean": False}])
    loaded: list[tuple] = []

    status = dev_store.ensure_store(
        client=store,
        turtle_path=tmp_path / "missing.ttl",
        loader=lambda path, url: loaded.append((path, url)),
    )

    assert status == "missing_graph"
    assert loaded == []


def test_waits_until_store_becomes_reachable(tmp_path):
    clock = FakeClock(step=0.25)
    store = FakeStore(
        [
            StoreUnreachable("starting"),
            StoreUnreachable("starting"),
            {"columns": [], "rows": [], "boolean": True},
        ]
    )

    status = dev_store.ensure_store(
        client=store,
        turtle_path=tmp_path / "missing.ttl",
        timeout_seconds=2.0,
        poll_interval=0.25,
        sleep=clock.sleep,
        monotonic=clock.monotonic,
    )

    assert status == "populated"
    assert clock.sleeps == [0.25, 0.25]


def test_waits_when_docker_proxy_drops_connection_during_startup(tmp_path):
    clock = FakeClock(step=0.25)
    store = FakeStore(
        [
            http.client.RemoteDisconnected("Remote end closed connection without response"),
            {"columns": [], "rows": [], "boolean": True},
        ]
    )

    status = dev_store.ensure_store(
        client=store,
        turtle_path=tmp_path / "missing.ttl",
        timeout_seconds=2.0,
        poll_interval=0.25,
        sleep=clock.sleep,
        monotonic=clock.monotonic,
    )

    assert status == "populated"
    assert clock.sleeps == [0.25]


def test_raises_when_store_never_answers_within_timeout(tmp_path):
    clock = FakeClock(step=0.6)
    store = FakeStore([StoreUnreachable("refused")])

    with pytest.raises(StoreUnreachable, match="refused"):
        dev_store.ensure_store(
            client=store,
            turtle_path=tmp_path / "missing.ttl",
            timeout_seconds=1.0,
            poll_interval=0.25,
            sleep=clock.sleep,
            monotonic=clock.monotonic,
        )


def test_main_prints_hint_and_returns_zero_when_graph_missing(capsys, tmp_path):
    store = FakeStore([{"columns": [], "rows": [], "boolean": False}])

    exit_code = dev_store.main(
        ["--input", str(tmp_path / "missing.ttl")],
        client=store,
    )

    captured = capsys.readouterr()
    assert exit_code == 0
    assert "pnpm store:load" in captured.out


def test_main_returns_nonzero_when_store_unreachable(capsys, tmp_path):
    clock = FakeClock(step=1.0)
    store = FakeStore([StoreUnreachable("connection refused")])

    exit_code = dev_store.main(
        ["--input", str(tmp_path / "missing.ttl"), "--timeout", "0.5"],
        client=store,
        sleep=clock.sleep,
        monotonic=clock.monotonic,
    )

    captured = capsys.readouterr()
    assert exit_code == 1
    assert "connection refused" in captured.err


def test_4xx_store_response_raises_immediately_without_sleeping(tmp_path):
    clock = FakeClock(step=0.25)
    store = FakeStore([StoreHTTPError(404, "not found")])

    with pytest.raises(StoreHTTPError) as excinfo:
        dev_store.ensure_store(
            client=store,
            turtle_path=tmp_path / "missing.ttl",
            timeout_seconds=15.0,
            poll_interval=0.25,
            sleep=clock.sleep,
            monotonic=clock.monotonic,
        )

    assert excinfo.value.status == 404
    assert clock.sleeps == []


def test_retries_5xx_store_response_until_success(tmp_path):
    clock = FakeClock(step=0.25)
    store = FakeStore(
        [
            StoreHTTPError(503, "starting"),
            {"columns": [], "rows": [], "boolean": True},
        ]
    )

    status = dev_store.ensure_store(
        client=store,
        turtle_path=tmp_path / "missing.ttl",
        timeout_seconds=2.0,
        poll_interval=0.25,
        sleep=clock.sleep,
        monotonic=clock.monotonic,
    )

    assert status == "populated"
    assert clock.sleeps == [0.25]


def test_retries_non_json_response_during_startup(tmp_path):
    clock = FakeClock(step=0.25)
    store = FakeStore(
        [
            json.JSONDecodeError("Expecting value", "", 0),
            {"columns": [], "rows": [], "boolean": True},
        ]
    )

    status = dev_store.ensure_store(
        client=store,
        turtle_path=tmp_path / "missing.ttl",
        timeout_seconds=2.0,
        poll_interval=0.25,
        sleep=clock.sleep,
        monotonic=clock.monotonic,
    )

    assert status == "populated"
    assert clock.sleeps == [0.25]


def test_retries_store_response_error_during_startup(tmp_path):
    clock = FakeClock(step=0.25)
    store = FakeStore(
        [
            StoreResponseError("not json while booting"),
            {"columns": [], "rows": [], "boolean": True},
        ]
    )

    status = dev_store.ensure_store(
        client=store,
        turtle_path=tmp_path / "missing.ttl",
        timeout_seconds=2.0,
        poll_interval=0.25,
        sleep=clock.sleep,
        monotonic=clock.monotonic,
    )

    assert status == "populated"
    assert clock.sleeps == [0.25]


def test_propagates_loader_error(tmp_path):
    store = FakeStore([{"columns": [], "rows": [], "boolean": False}])
    turtle = tmp_path / "hr.ttl"
    turtle.write_text("@prefix hr: <https://example.org/hr#> .\n", encoding="utf-8")

    def failing_loader(path, url):
        raise RuntimeError("load failed")

    with pytest.raises(RuntimeError, match="load failed"):
        dev_store.ensure_store(
            client=store,
            turtle_path=turtle,
            loader=failing_loader,
        )


def test_main_returns_nonzero_when_loader_fails(capsys, tmp_path):
    store = FakeStore([{"columns": [], "rows": [], "boolean": False}])
    turtle = tmp_path / "hr.ttl"
    turtle.write_text("@prefix hr: <https://example.org/hr#> .\n", encoding="utf-8")

    def failing_loader(path, url):
        raise RuntimeError("load failed")

    exit_code = dev_store.main(
        ["--input", str(turtle)],
        client=store,
        loader=failing_loader,
    )

    captured = capsys.readouterr()
    assert exit_code == 1
    assert "load failed" in captured.err


def test_main_prints_already_has_data_when_populated(capsys, tmp_path):
    store = FakeStore([{"columns": [], "rows": [], "boolean": True}])

    exit_code = dev_store.main(
        ["--input", str(tmp_path / "missing.ttl")],
        client=store,
    )

    captured = capsys.readouterr()
    assert exit_code == 0
    assert "already has data" in captured.out


def test_main_prints_loaded_when_graph_loaded(capsys, tmp_path):
    store = FakeStore([{"columns": [], "rows": [], "boolean": False}])
    loaded: list[tuple] = []
    turtle = tmp_path / "hr.ttl"
    turtle.write_text("@prefix hr: <https://example.org/hr#> .\n", encoding="utf-8")

    exit_code = dev_store.main(
        ["--input", str(turtle)],
        client=store,
        loader=lambda path, url: loaded.append((path, url)),
    )

    captured = capsys.readouterr()
    assert exit_code == 0
    assert "loaded" in captured.out
    assert loaded == [(turtle, "http://127.0.0.1:7878/store?default")]
