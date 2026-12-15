"""Offline tests for the on-demand Wikidata cache refresh.

``urllib.request.urlopen`` is always patched, so no test contacts Wikidata.
"""

import json
import urllib.error
import urllib.parse
import urllib.request
from datetime import date

import pytest

from enrichment.refresh import ENDPOINT, main, refresh_cache

HEADER = "skill_label,qid,wikidata_label,description,revision,retrieved\n"


class FakeResponse:
    def __init__(self, payload: bytes, status: int = 200) -> None:
        self.payload = payload
        self.status = status

    def read(self) -> bytes:
        return self.payload

    def __enter__(self):
        return self

    def __exit__(self, *exc_info):
        return False


def _entity_payload(qid: str, label: str, description: str, revision: int) -> bytes:
    return json.dumps(
        {
            "entities": {
                qid: {
                    "id": qid,
                    "labels": {"en": {"language": "en", "value": label}},
                    "descriptions": {"en": {"language": "en", "value": description}},
                    "lastrevid": revision,
                }
            }
        }
    ).encode("utf-8")


def _cache_file(tmp_path):
    path = tmp_path / "wikidata_skills.csv"
    path.write_text(
        HEADER
        + "Data Analysis,Q1988917,old label,old description,1,2025-01-01\n"
        + "Python,Q28865,,,\n",
        encoding="utf-8",
    )
    return path


def _patch_urlopen(monkeypatch, responses):
    calls = []

    def fake_urlopen(request, *args, **kwargs):
        calls.append(request)
        result = responses.pop(0)
        if isinstance(result, BaseException):
            raise result
        return result

    monkeypatch.setattr(urllib.request, "urlopen", fake_urlopen)
    return calls


def test_refresh_sends_expected_requests(monkeypatch, tmp_path):
    calls = _patch_urlopen(
        monkeypatch,
        [
            FakeResponse(_entity_payload("Q1988917", "data analysis", "activity", 101)),
            FakeResponse(_entity_payload("Q28865", "Python", "language", 202)),
        ],
    )
    path = _cache_file(tmp_path)

    refresh_cache(path, today=lambda: date(2026, 12, 15))

    assert len(calls) == 2
    for request, qid in zip(calls, ("Q1988917", "Q28865")):
        assert request.get_method() == "GET"
        parsed = urllib.parse.urlsplit(request.full_url)
        assert f"{parsed.scheme}://{parsed.netloc}{parsed.path}" == ENDPOINT
        params = urllib.parse.parse_qs(parsed.query)
        assert params["action"] == ["wbgetentities"]
        assert params["ids"] == [qid]
        assert params["props"] == ["labels|descriptions|info"]
        assert params["languages"] == ["en"]
        assert params["format"] == ["json"]
        headers = {key.lower(): value for key, value in request.header_items()}
        assert "TK-KG" in headers["user-agent"]


def test_refresh_rewrites_labels_descriptions_revisions_and_date(monkeypatch, tmp_path):
    _patch_urlopen(
        monkeypatch,
        [
            FakeResponse(_entity_payload("Q1988917", "data analysis", "activity", 101)),
            FakeResponse(_entity_payload("Q28865", "Python", "language", 202)),
        ],
    )
    path = _cache_file(tmp_path)

    refresh_cache(path, today=lambda: date(2026, 12, 15))

    assert path.read_text(encoding="utf-8") == (
        HEADER
        + "Data Analysis,Q1988917,data analysis,activity,101,2026-12-15\n"
        + "Python,Q28865,Python,language,202,2026-12-15\n"
    )


def test_refresh_writes_nothing_on_http_error(monkeypatch, tmp_path):
    path = _cache_file(tmp_path)
    before = path.read_bytes()
    _patch_urlopen(
        monkeypatch,
        [
            FakeResponse(_entity_payload("Q1988917", "data analysis", "activity", 101)),
            urllib.error.HTTPError(ENDPOINT, 503, "Service Unavailable", {}, None),
        ],
    )

    with pytest.raises(RuntimeError, match="503"):
        refresh_cache(path, today=lambda: date(2026, 12, 15))

    assert path.read_bytes() == before


def test_refresh_writes_nothing_on_network_error(monkeypatch, tmp_path):
    path = _cache_file(tmp_path)
    before = path.read_bytes()
    _patch_urlopen(monkeypatch, [urllib.error.URLError("name resolution failed")])

    with pytest.raises(RuntimeError, match="name resolution failed"):
        refresh_cache(path, today=lambda: date(2026, 12, 15))

    assert path.read_bytes() == before


def test_refresh_writes_nothing_on_invalid_json(monkeypatch, tmp_path):
    path = _cache_file(tmp_path)
    before = path.read_bytes()
    _patch_urlopen(monkeypatch, [FakeResponse(b"{not json")])

    with pytest.raises(RuntimeError, match="invalid JSON"):
        refresh_cache(path, today=lambda: date(2026, 12, 15))

    assert path.read_bytes() == before


def test_refresh_writes_nothing_for_a_missing_item(monkeypatch, tmp_path):
    path = _cache_file(tmp_path)
    before = path.read_bytes()
    payload = json.dumps({"entities": {"Q1988917": {"id": "Q1988917", "missing": ""}}}).encode()
    _patch_urlopen(monkeypatch, [FakeResponse(payload)])

    with pytest.raises(RuntimeError, match="Q1988917"):
        refresh_cache(path, today=lambda: date(2026, 12, 15))

    assert path.read_bytes() == before


def test_refresh_rejects_an_invalid_cache_before_any_request(monkeypatch, tmp_path):
    path = tmp_path / "bad.csv"
    path.write_text(HEADER + "Python,,,,\n", encoding="utf-8")
    before = path.read_bytes()
    calls = _patch_urlopen(monkeypatch, [])

    with pytest.raises(ValueError, match="qid"):
        refresh_cache(path, today=lambda: date(2026, 12, 15))

    assert calls == []
    assert path.read_bytes() == before


def test_main_refreshes_and_reports(monkeypatch, tmp_path, capsys):
    _patch_urlopen(
        monkeypatch,
        [
            FakeResponse(_entity_payload("Q1988917", "data analysis", "activity", 101)),
            FakeResponse(_entity_payload("Q28865", "Python", "language", 202)),
        ],
    )
    path = _cache_file(tmp_path)

    code = main(["--cache", str(path)])

    assert code == 0
    assert str(path) in capsys.readouterr().out
