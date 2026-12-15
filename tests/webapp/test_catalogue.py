"""The catalogue and queries/*.rq must agree; binding coerces by the declared type."""

import re
from pathlib import Path

import pytest
from rdflib import Literal, URIRef
from rdflib.namespace import XSD

import queries
from webapp import catalogue
from webapp.entity import IRI_PATTERN

QUERY_DIR = Path(queries.__file__).resolve().parent
PARAMS = re.compile(
    r"# @params\s*\n\s*VALUES\s+(?:\((?P<vars>[^)]*)\)|(?P<var>\?\w+))\s*"
    r"\{\s*(?:\((?P<row>[^)]*)\)|(?P<value>[^}]*?))\s*\}"
)


def file_params(name: str) -> list[tuple[str, bool]]:
    match = PARAMS.search((QUERY_DIR / f"{name}.rq").read_text(encoding="utf-8"))
    assert match, f"{name}.rq has no '# @params' VALUES line"
    names = (match["vars"] or match["var"]).split()
    defaults = (match["row"] or match["value"]).split()
    return [(n.lstrip("?"), d == "UNDEF") for n, d in zip(names, defaults)]


def test_the_catalogue_lists_exactly_the_query_files():
    assert set(catalogue.CATALOGUE) == {path.stem for path in QUERY_DIR.glob("*.rq")}


@pytest.mark.parametrize("name", catalogue.CATALOGUE)
def test_parameter_names_and_optionality_match_the_query_file(name):
    info = catalogue.CATALOGUE[name]

    assert [(param.name, not param.required) for param in info.params] == file_params(name)


def test_every_required_parameter_has_an_iris_example_that_passes_validation():
    for info in catalogue.CATALOGUE.values():
        for param in info.params:
            assert param.type in {"iri", "string", "int", "date"}
            if param.example and param.type == "iri":
                assert IRI_PATTERN.fullmatch(param.example), param
            if param.required:
                assert param.example


def test_an_iri_reaches_bind_query_as_a_uriref(monkeypatch):
    captured = {}
    monkeypatch.setattr(
        queries, "bind_query", lambda name, **kwargs: captured.update(name=name, **kwargs) or ""
    )

    catalogue.bind("cq1_reports_to", {"manager": "https://example.org/hr#employee-Q900000002"})

    assert captured["name"] == "cq1_reports_to"
    assert isinstance(captured["manager"], URIRef)


def test_an_integer_becomes_an_int_and_a_date_a_typed_literal(monkeypatch):
    captured = {}
    monkeypatch.setattr(
        queries, "bind_query", lambda name, **kwargs: captured.update(name=name, **kwargs) or ""
    )

    catalogue.bind(
        "cq2_company_experience",
        {
            "company": "https://example.org/hr#company-Q900000010",
            "minYears": "3",
            "role": "engineer",
            "asOf": "2024-01-01",
        },
    )

    assert captured["minYears"] == 3 and not isinstance(captured["minYears"], bool)
    assert captured["role"] == Literal("engineer")
    assert captured["asOf"] == Literal("2024-01-01", datatype=XSD.date)


def test_an_optional_parameter_left_empty_is_not_bound(monkeypatch):
    captured = {}
    monkeypatch.setattr(
        queries, "bind_query", lambda name, **kwargs: captured.update(name=name, **kwargs) or ""
    )

    catalogue.bind("cq2_company_experience", {"company": "https://example.org/hr#company-Q900000010"})

    assert set(captured) == {"name", "company"}


def test_an_omitted_optional_parameter_stays_undef_in_the_query_text():
    text = catalogue.bind(
        "cq2_company_experience", {"company": "https://example.org/hr#company-Q900000010"}
    )

    assert "UNDEF" in text
    assert "https://example.org/hr#company-Q900000010" in text


@pytest.mark.parametrize(
    ("name", "values", "message"),
    [
        ("nope", {}, "unknown query"),
        ("cq1_reports_to", {"manager": "https://example.org/hr#employee-Q900000002", "x": "1"}, "unknown parameter"),
        ("cq1_reports_to", {}, "manager"),
        ("cq1_reports_to", {"manager": "https://example.org/other#employee"}, "not an HR IRI"),
        ("cq2_company_experience", {"company": "https://example.org/hr#company-Q900000010", "minYears": "three"}, "integer"),
        ("cq2_company_experience", {"company": "https://example.org/hr#company-Q900000010", "asOf": "01-01-2024"}, "ISO date"),
        ("cq2_company_experience", {"company": "https://example.org/hr#company-Q900000010", "asOf": "20240101"}, "ISO date"),
        ("cq2_company_experience", {"company": "https://example.org/hr#company-Q900000010", "asOf": "2024-W01-1"}, "ISO date"),
    ],
)
def test_bad_bindings_raise_value_error(name, values, message):
    with pytest.raises(ValueError, match=message):
        catalogue.bind(name, values)


@pytest.mark.parametrize(
    "query",
    [
        "INSERT DATA { <https://example.org/hr#a> <https://example.org/hr#b> <https://example.org/hr#c> }",
        "DELETE WHERE { ?s ?p ?o }",
        "PREFIX hr: <https://example.org/hr#> CLEAR GRAPH <https://example.org/hr#>",
        "with <https://example.org/hr#> delete { ?s ?p ?o } where { ?s ?p ?o }",
    ],
)
def test_an_update_is_recognised(query):
    assert catalogue.looks_like_update(query)


@pytest.mark.parametrize(
    "query",
    [
        "SELECT ?s WHERE { ?s ?p ?o }",
        'SELECT ?s WHERE { ?s ?p ?o . FILTER(CONTAINS(STR(?o), "insert")) }',
        'SELECT ?s WHERE { ?s ?p ?o . FILTER(CONTAINS(STR(?o), "delete")) }',
    ],
)
def test_a_select_is_not_mistaken_for_an_update(query):
    assert not catalogue.looks_like_update(query)


@pytest.mark.parametrize(
    "query",
    [
        "SELECT * WHERE { ?s ?p ?o } # list employees with skills",
        "SELECT * WHERE { ?s <https://example.org/hr#with> ?o }",
        "SELECT * WHERE { ?s ?p ?o . FILTER(?p = <https://example.org/hr#create>) }",
    ],
)
def test_keywords_in_comments_and_iris_are_not_updates(query):
    assert not catalogue.looks_like_update(query)


def test_an_update_with_a_comment_is_still_recognised():
    assert catalogue.looks_like_update(
        "CLEAR GRAPH <https://example.org/hr#> # reset the store"
    )


def test_no_backend_module_can_reach_the_update_endpoint():
    for path in Path(catalogue.__file__).resolve().parent.glob("*.py"):
        assert "/update" not in path.read_text(encoding="utf-8"), path.name
