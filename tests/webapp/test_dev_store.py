"""Offline tests for the dev-mode Oxigraph readiness and auto-load helper."""

import http.client
import json
import os
from pathlib import Path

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


# --- Graph selection: prefer the enriched graph when it is current (delta 2026-12-19) ---

ROOT = Path(__file__).resolve().parents[2]
EMPTY = {"columns": [], "rows": [], "boolean": False}
POPULATED = {"columns": [], "rows": [], "boolean": True}


def _write(path: Path, mtime: float) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("@prefix hr: <https://example.org/hr#> .\n", encoding="utf-8")
    os.utime(path, (mtime, mtime))
    return path


def test_selects_the_enriched_graph_when_it_is_newer(tmp_path):
    base = _write(tmp_path / "hr.ttl", 1_000)
    enriched = _write(tmp_path / "hr-enriched.ttl", 2_000)

    assert dev_store.select_graph(base, enriched) == (enriched, None)


def test_selects_the_enriched_graph_when_it_is_as_new(tmp_path):
    base = _write(tmp_path / "hr.ttl", 1_000)
    enriched = _write(tmp_path / "hr-enriched.ttl", 1_000)

    assert dev_store.select_graph(base, enriched) == (enriched, None)


def test_selects_the_base_graph_with_a_warning_when_enriched_is_stale(tmp_path):
    base = _write(tmp_path / "hr.ttl", 2_000)
    enriched = _write(tmp_path / "hr-enriched.ttl", 1_000)

    path, warning = dev_store.select_graph(base, enriched)

    assert path == base
    assert "older than" in warning
    assert "enrichment.enrich" in warning


def test_selects_the_base_graph_when_there_is_no_enriched_graph(tmp_path):
    base = _write(tmp_path / "hr.ttl", 1_000)

    assert dev_store.select_graph(base, tmp_path / "hr-enriched.ttl") == (base, None)


def test_selects_the_enriched_graph_when_the_base_graph_is_absent(tmp_path):
    enriched = _write(tmp_path / "hr-enriched.ttl", 1_000)

    assert dev_store.select_graph(tmp_path / "hr.ttl", enriched) == (enriched, None)


def test_selects_the_missing_base_graph_when_neither_exists(tmp_path):
    base = tmp_path / "hr.ttl"

    assert dev_store.select_graph(base, tmp_path / "hr-enriched.ttl") == (base, None)


def test_replace_loads_into_a_populated_store(tmp_path):
    store = FakeStore([POPULATED])
    loaded: list[tuple] = []
    turtle = _write(tmp_path / "hr.ttl", 1_000)

    status = dev_store.ensure_store(
        client=store,
        turtle_path=turtle,
        loader=lambda path, url: loaded.append((path, url)),
        replace=True,
    )

    assert status == "loaded"
    assert store.queries == ["ASK { ?s ?p ?o }"]
    assert loaded == [(turtle, "http://127.0.0.1:7878/store?default")]


@pytest.fixture
def workspace(tmp_path, monkeypatch):
    """Run main() from a temporary repository root with its data/generated folder."""
    monkeypatch.chdir(tmp_path)
    return tmp_path / "data" / "generated"


def test_main_loads_the_enriched_graph_by_default(capsys, workspace):
    _write(workspace / "hr.ttl", 1_000)
    _write(workspace / "hr-enriched.ttl", 2_000)
    loaded: list[tuple] = []

    exit_code = dev_store.main([], client=FakeStore([EMPTY]), loader=lambda p, u: loaded.append(p))

    assert exit_code == 0
    assert loaded == [Path("data/generated/hr-enriched.ttl")]
    assert "hr-enriched.ttl" in capsys.readouterr().out


def test_main_warns_and_loads_the_base_graph_when_enriched_is_stale(capsys, workspace):
    _write(workspace / "hr.ttl", 2_000)
    _write(workspace / "hr-enriched.ttl", 1_000)
    loaded: list[tuple] = []

    exit_code = dev_store.main([], client=FakeStore([EMPTY]), loader=lambda p, u: loaded.append(p))

    captured = capsys.readouterr()
    assert exit_code == 0
    assert loaded == [Path("data/generated/hr.ttl")]
    assert "enrichment.enrich" in captured.err


def test_main_explicit_input_overrides_the_selection(workspace, tmp_path):
    _write(workspace / "hr.ttl", 1_000)
    _write(workspace / "hr-enriched.ttl", 2_000)
    chosen = _write(tmp_path / "other.ttl", 500)
    loaded: list[tuple] = []

    exit_code = dev_store.main(
        ["--input", str(chosen)], client=FakeStore([EMPTY]), loader=lambda p, u: loaded.append(p)
    )

    assert exit_code == 0
    assert loaded == [chosen]


def test_main_replace_reloads_a_populated_store(capsys, workspace):
    _write(workspace / "hr-enriched.ttl", 1_000)
    loaded: list[tuple] = []

    exit_code = dev_store.main(
        ["--replace"], client=FakeStore([POPULATED]), loader=lambda p, u: loaded.append(p)
    )

    assert exit_code == 0
    assert loaded == [Path("data/generated/hr-enriched.ttl")]
    assert "Replaced" in capsys.readouterr().out


def test_main_replace_fails_when_no_graph_exists(capsys, workspace):
    loaded: list[tuple] = []

    exit_code = dev_store.main(
        ["--replace"], client=FakeStore([POPULATED]), loader=lambda p, u: loaded.append(p)
    )

    captured = capsys.readouterr()
    assert exit_code == 1
    assert loaded == []
    assert "pnpm store:load" in captured.err


def test_store_load_script_replaces_with_the_selected_graph():
    scripts = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["scripts"]

    assert scripts["store:load"] == "uv run python -m webapp.dev_store --replace"


def test_network_dev_scripts_expose_only_the_vite_server():
    root_scripts = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["scripts"]
    frontend_scripts = json.loads(
        (ROOT / "frontend" / "package.json").read_text(encoding="utf-8")
    )["scripts"]

    assert frontend_scripts["dev:network"] == "vite --host 0.0.0.0"
    assert root_scripts["dev:frontend:network"] == "pnpm --filter hr-web-app dev:network"
    assert root_scripts["dev:network"].endswith("pnpm dev:services:network")
    assert root_scripts["dev:services:network"].endswith(
        '"pnpm --filter hr-web-app dev:network"'
    )
    assert "--host" not in root_scripts["dev:services:network"]


def test_main_does_not_warn_when_a_populated_store_skips_the_load(capsys, workspace):
    _write(workspace / "hr.ttl", 2_000)
    _write(workspace / "hr-enriched.ttl", 1_000)

    exit_code = dev_store.main([], client=FakeStore([POPULATED]), loader=lambda p, u: None)

    captured = capsys.readouterr()
    assert exit_code == 0
    assert "already has data" in captured.out
    assert captured.err == ""
