"""Offline tests for the on-demand WDQS fetcher.

`urllib.request.urlopen` is always patched, so no test contacts Wikidata.
"""

import urllib.error
import urllib.parse
import urllib.request

import pytest

from pipeline.fetch_wikidata import ENDPOINT, build_query, fetch_wikidata, main

ENTITY = "http://www.wikidata.org/entity/"
COLUMNS = (
    "person",
    "personLabel",
    "personLinkedIn",
    "company",
    "companyLabel",
    "companyLinkedIn",
    "startDate",
    "endDate",
    "roleLabel",
)
CSV_BODY = (
    "person,personLabel,personLinkedIn,company,companyLabel,companyLinkedIn,"
    "startDate,endDate,roleLabel\r\n"
    "http://www.wikidata.org/entity/Q1,Zoë Example,zoë-example,"
    "http://www.wikidata.org/entity/Q2,Contoso,contoso,2020-01-01,,\r\n"
)


class FakeResponse:
    def __init__(self, payload=CSV_BODY.encode("utf-8"), status=200):
        self.payload = payload
        self.status = status

    def read(self):
        return self.payload

    def __enter__(self):
        return self

    def __exit__(self, *exc_info):
        return False


def patch_urlopen(monkeypatch, result):
    """Patch urlopen with a fake response or exception; return the captured calls."""
    calls = []

    def fake_urlopen(request, *args, **kwargs):
        calls.append(request)
        if isinstance(result, BaseException):
            raise result
        return result

    monkeypatch.setattr(urllib.request, "urlopen", fake_urlopen)
    return calls


def test_build_query_selects_nine_columns_in_order():
    query = build_query(25)

    select = query.split("WHERE", 1)[0]
    assert "SELECT" in select
    assert [token.strip("?\n ") for token in select.split() if token.startswith("?")] == list(
        COLUMNS
    )


def test_build_query_uses_required_properties_and_limit():
    query = build_query(25)

    for fragment in (
        "wdt:P6634",
        "p:P108",
        "ps:P108",
        "pq:P580",
        "pq:P582",
        "pq:P39",
        "wdt:P4264",
        "rdfs:label",
        "isLiteral(?startDate)",
        'FILTER(LANG(?roleLabel) = "en")',
    ):
        assert fragment in query
    assert "LIMIT 25" in query
    # ORDER BY makes WDQS sort the whole join and time out (HTTP 504).
    assert "ORDER BY" not in query


@pytest.mark.parametrize("limit", [0, -1])
def test_build_query_rejects_non_positive_limit(limit):
    with pytest.raises(ValueError, match="limit"):
        build_query(limit)


def test_fetch_sends_expected_request(monkeypatch, tmp_path):
    calls = patch_urlopen(monkeypatch, FakeResponse())
    output = tmp_path / "wikidata.csv"

    fetch_wikidata(7, output)

    assert len(calls) == 1
    request = calls[0]
    assert request.get_method() == "GET"

    parsed = urllib.parse.urlsplit(request.full_url)
    assert f"{parsed.scheme}://{parsed.netloc}{parsed.path}" == ENDPOINT
    params = urllib.parse.parse_qs(parsed.query)
    assert params["query"] == [build_query(7)]
    assert "LIMIT 7" in params["query"][0]
    # CSV comes from the Accept header; a `format` parameter makes WDQS return XML.
    assert "format" not in params

    headers = {key.lower(): value for key, value in request.header_items()}
    assert headers["accept"] == "text/csv"
    assert "TK-KG" in headers["user-agent"]


def test_fetch_creates_parent_directories_and_writes_utf8(monkeypatch, tmp_path):
    patch_urlopen(monkeypatch, FakeResponse())
    output = tmp_path / "data" / "raw" / "wikidata_linkedin.csv"

    fetch_wikidata(1, output)

    assert output.read_bytes().decode("utf-8") == CSV_BODY


def test_fetch_writes_nothing_on_http_error(monkeypatch, tmp_path):
    error = urllib.error.HTTPError(
        ENDPOINT, 429, "Too Many Requests", {}, None
    )
    patch_urlopen(monkeypatch, error)
    output = tmp_path / "wikidata.csv"

    with pytest.raises(RuntimeError, match="429"):
        fetch_wikidata(1, output)

    assert not output.exists()


def test_fetch_writes_nothing_on_network_error(monkeypatch, tmp_path):
    error = urllib.error.URLError("name resolution failed")
    patch_urlopen(monkeypatch, error)
    output = tmp_path / "wikidata.csv"

    with pytest.raises(RuntimeError, match="name resolution failed"):
        fetch_wikidata(1, output)

    assert not output.exists()


def test_fetch_writes_nothing_on_timeout(monkeypatch, tmp_path):
    patch_urlopen(monkeypatch, TimeoutError("timed out"))
    output = tmp_path / "wikidata.csv"

    with pytest.raises(RuntimeError, match="timed out"):
        fetch_wikidata(1, output)

    assert not output.exists()


def test_fetch_writes_nothing_on_non_2xx_status(monkeypatch, tmp_path):
    patch_urlopen(monkeypatch, FakeResponse(status=503))
    output = tmp_path / "wikidata.csv"

    with pytest.raises(RuntimeError, match="503"):
        fetch_wikidata(1, output)

    assert not output.exists()


def test_sorts_rows_by_person_company_and_dates(monkeypatch, tmp_path):
    body = (
        "person,personLabel,personLinkedIn,company,companyLabel,companyLinkedIn,"
        "startDate,endDate,roleLabel\r\n"
        f"{ENTITY}Q2,Bob,bob,{ENTITY}Q2001,Acme,acme,2020-01-01,,Engineer\r\n"
        f"{ENTITY}Q1,Alice,alice,{ENTITY}Q2002,Beta,beta,2019-01-01,2021-01-01,Analyst\r\n"
        f"{ENTITY}Q1,Alice,alice,{ENTITY}Q2001,Acme,acme,2021-01-01,,Senior Analyst\r\n"
    )
    patch_urlopen(monkeypatch, FakeResponse(payload=body.encode("utf-8")))
    output = tmp_path / "snapshot.csv"

    fetch_wikidata(1, output)

    lines = output.read_bytes().decode("utf-8").splitlines()
    assert lines[0].startswith("person,")
    assert [(line.split(",")[0], line.split(",")[3]) for line in lines[1:]] == [
        (f"{ENTITY}Q1", f"{ENTITY}Q2001"),
        (f"{ENTITY}Q1", f"{ENTITY}Q2002"),
        (f"{ENTITY}Q2", f"{ENTITY}Q2001"),
    ]
    assert output.read_bytes().endswith(b"\r\n")


def test_cli_writes_to_output_flag(monkeypatch, tmp_path):
    patch_urlopen(monkeypatch, FakeResponse())
    output = tmp_path / "out.csv"

    assert main(["--limit", "3", "--output", str(output)]) == 0
    assert output.read_bytes().decode("utf-8") == CSV_BODY


@pytest.mark.parametrize("limit", ["0", "-5"])
def test_cli_rejects_non_positive_limit(monkeypatch, tmp_path, limit):
    calls = patch_urlopen(monkeypatch, FakeResponse())

    with pytest.raises(SystemExit) as excinfo:
        main(["--limit", limit, "--output", str(tmp_path / "out.csv")])

    assert excinfo.value.code != 0
    assert calls == []


def test_cli_rejects_non_integer_limit(monkeypatch, tmp_path):
    calls = patch_urlopen(monkeypatch, FakeResponse())

    with pytest.raises(SystemExit) as excinfo:
        main(["--limit", "many", "--output", str(tmp_path / "out.csv")])

    assert excinfo.value.code != 0
    assert calls == []


def test_cli_defaults(monkeypatch, tmp_path):
    # Defaults are 2000 rows and data/raw/wikidata_linkedin.csv, resolved from cwd.
    calls = patch_urlopen(monkeypatch, FakeResponse())
    monkeypatch.chdir(tmp_path)

    assert main([]) == 0

    query = urllib.parse.parse_qs(
        urllib.parse.urlsplit(calls[0].full_url).query
    )["query"][0]
    assert "LIMIT 2000" in query
    default_output = tmp_path / "data" / "raw" / "wikidata_linkedin.csv"
    assert default_output.read_bytes().decode("utf-8") == CSV_BODY
