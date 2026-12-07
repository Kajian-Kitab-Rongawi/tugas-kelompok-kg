from pathlib import Path

import pytest
from rdflib import Literal, Namespace
from rdflib.plugins.sparql import prepareQuery

from queries import QUERY_DIR, bind_query, bind_text, load_query

HR = Namespace("https://example.org/hr#")

QUERY_NAMES = sorted(path.stem for path in Path(QUERY_DIR).glob("*.rq"))

TEMPLATE = """SELECT ?x WHERE {
  # @params
  VALUES (?required ?optional) { (<urn:example:a> UNDEF) }
  ?x ?p ?required .
}"""


def test_query_files_exist():
    assert "cq1_reports_to" in QUERY_NAMES


@pytest.mark.parametrize("name", QUERY_NAMES)
def test_each_query_has_exactly_one_params_block(name):
    text = load_query(name)
    assert text.count("# @params") == 1
    lines = text.splitlines()
    marker = next(i for i, line in enumerate(lines) if line.strip() == "# @params")
    assert lines[marker + 1].strip().startswith("VALUES")


@pytest.mark.parametrize("name", QUERY_NAMES)
def test_each_query_parses_as_written_and_bound(name):
    prepareQuery(load_query(name))


def test_bind_replaces_values_and_keeps_undef_for_omitted_optional():
    bound = bind_text(TEMPLATE, required=HR.frank)
    assert f"VALUES (?required ?optional) {{ ({HR.frank.n3()} UNDEF) }}" in bound
    assert "<urn:example:a>" not in bound
    assert bound.count("# @params") == 1


def test_bind_serialises_literals():
    bound = bind_text(TEMPLATE, required=HR.frank, optional=Literal("Software Engineer"))
    assert '"Software Engineer"' in bound
    prepareQuery(bound)


def test_bind_rejects_unknown_parameter():
    with pytest.raises(ValueError, match="unknown"):
        bind_text(TEMPLATE, required=HR.frank, typo=HR.gina)


def test_bind_rejects_missing_required_parameter():
    with pytest.raises(ValueError, match="required"):
        bind_text(TEMPLATE, optional=HR.gina)


def test_bind_query_uses_the_named_file():
    assert HR.frank.n3() in bind_query("cq1_reports_to", manager=HR.frank)


@pytest.mark.parametrize("name", ["../hr", "cq1_reports_to.rq", "CQ1", ""])
def test_load_query_rejects_unsafe_names(name):
    with pytest.raises(ValueError):
        load_query(name)


def test_bind_wraps_plain_str_and_int_in_literals():
    bound = bind_text(TEMPLATE, required=HR.frank, optional="Software Engineer")
    assert f'({HR.frank.n3()} "Software Engineer")' in bound
    assert '"4"^^<http://www.w3.org/2001/XMLSchema#integer>' in bind_text(TEMPLATE, required=HR.frank, optional=4)
    prepareQuery(bound)


def test_bind_query_accepts_plain_values_end_to_end(run):
    rows = run("cq2_company_experience", company=HR.acmeSystems, minYears=4, role="software")
    assert {row["employee"] for row in rows} == {HR.frank}


def test_bind_rejects_unsupported_value_types():
    with pytest.raises(TypeError, match="required"):
        bind_text(TEMPLATE, required=3.5)
