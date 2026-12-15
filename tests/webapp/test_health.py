"""Tests for the application skeleton, health endpoint, and static wiring."""

from fastapi.testclient import TestClient

import webapp.__main__ as entry
from webapp.app import create_app
from webapp.graph import StoreResponseError, StoreTimeout, StoreUnreachable


class FakeStore:
    def __init__(self, result: dict | None = None, error: Exception | None = None):
        self.result = result or {"columns": [], "rows": [], "boolean": True}
        self.error = error
        self.queries: list[str] = []

    def select(self, query: str) -> dict:
        self.queries.append(query)
        if self.error is not None:
            raise self.error
        return self.result


def test_health_reports_a_live_store():
    client = TestClient(create_app(FakeStore()))

    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "store": "ok"}


def test_health_reports_an_unreachable_store_without_failing():
    client = TestClient(create_app(FakeStore(error=StoreUnreachable("down"))))

    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "store": "unreachable"}


def test_health_reports_a_timeout_as_unreachable():
    client = TestClient(create_app(FakeStore(error=StoreTimeout("slow"))))

    assert client.get("/api/health").json()["store"] == "unreachable"


def test_health_reports_a_bad_store_response_as_unreachable():
    client = TestClient(create_app(FakeStore(error=StoreResponseError("bad body"))))

    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "store": "unreachable"}


def test_the_api_works_when_no_build_exists(tmp_path):
    client = TestClient(create_app(FakeStore(), static_dir=tmp_path / "missing"))

    assert client.get("/api/health").status_code == 200


def test_the_api_is_reachable_when_the_static_mount_exists(tmp_path):
    (tmp_path / "index.html").write_text("<!doctype html><title>HR</title>", encoding="utf-8")
    client = TestClient(create_app(FakeStore(), static_dir=tmp_path))

    assert client.get("/api/health").json()["store"] == "ok"
    assert "HR" in client.get("/").text


def test_the_entrypoint_binds_localhost_only(monkeypatch):
    captured = {}

    def fake_run(app: str, host: str, port: int) -> None:
        captured.update(app=app, host=host, port=port)

    monkeypatch.setattr(entry.uvicorn, "run", fake_run)

    entry.main()

    assert captured["host"] == "127.0.0.1"
    assert captured["port"] == 8000
