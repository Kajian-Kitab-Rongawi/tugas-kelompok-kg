import json

import pytest
from rdflib import Graph

from validation import validate_graph
from validation.__main__ import main

HR = "https://example.org/hr#"
HRSH = "https://example.org/hr/shapes#"

KEYS = {"shape", "severity", "focusNode", "focusLabel", "path", "value", "message"}


def _graph(turtle):
    return Graph().parse(
        data="@prefix hr: <https://example.org/hr#> .\n"
        "@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .\n"
        "@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .\n" + turtle,
        format="turtle",
    )


def _by_shape(report, name):
    return [r for r in report["results"] if r["shape"] == HRSH + name]


def test_report_fields_and_types(people):
    report = validate_graph(people, demo=True)
    assert set(report) == {"conforms", "violationCount", "warningCount", "results"}
    assert isinstance(report["conforms"], bool)
    for row in report["results"]:
        assert set(row) == KEYS
        assert row["severity"] in {"Violation", "Warning"}
        assert isinstance(row["message"], str) and row["message"]
    json.dumps(report)  # JSON-serialisable


def test_results_are_sorted_and_stable(people):
    first = validate_graph(people, demo=True)["results"]
    assert first == validate_graph(people, demo=True)["results"]
    keys = [
        (r["severity"] != "Violation", r["shape"], r["focusNode"], r["path"] or "", r["value"] or "")
        for r in first
    ]
    assert keys == sorted(keys)


def test_result_details(people):
    report = validate_graph(people, demo=True)

    [dates] = _by_shape(report, "EmploymentDatesShape")
    assert dates["focusNode"] == HR + "demoBadDates"
    assert dates["focusLabel"] is None
    assert dates["path"] == HR + "startDate"
    assert dates["value"] == "2024-05-01"
    assert dates["message"] == "An Employment's start date must not be after its end date."

    [owner] = _by_shape(report, "EmploymentOwnerShape")
    assert owner["path"] == "^" + HR + "hasEmployment"

    [cycle] = _by_shape(report, "NoReportingCycleShape")
    assert cycle["focusLabel"] == "Demo Eve"
    assert cycle["value"] == HR + "demoEve"
    assert cycle["path"] is None


def test_warnings_alone_keep_conformance():
    report = validate_graph(
        _graph(
            """
            hr:acme a hr:Company ; rdfs:label "Acme" .
            hr:role a hr:Position ; rdfs:label "Role" .
            hr:gus a hr:Employee ; rdfs:label "Gus" ; hr:hasEmployment hr:a , hr:b .
            hr:a a hr:Employment ; hr:atCompany hr:acme ; hr:startDate "2023-01-01"^^xsd:date ;
                hr:hasPosition hr:role .
            hr:b a hr:Employment ; hr:atCompany hr:acme ; hr:startDate "2024-01-01"^^xsd:date ;
                hr:hasPosition hr:role .
            """
        )
    )
    assert report["conforms"] is True
    assert (report["violationCount"], report["warningCount"]) == (0, 1)


@pytest.fixture
def people_file(tmp_path, people):
    path = tmp_path / "people.ttl"
    people.serialize(path, format="turtle")
    return path


def test_cli_exit_0_when_graph_conforms(people_file, capsys):
    assert main([str(people_file)]) == 0
    assert "conforms (0 violations, 0 warnings)" in capsys.readouterr().out


def test_cli_exit_1_with_violations_and_writes_json(people_file, tmp_path, capsys):
    out = tmp_path / "reports" / "validation.json"
    assert main([str(people_file), "--demo", "--json", str(out)]) == 1
    assert json.loads(out.read_text(encoding="utf-8")) == validate_graph(
        Graph().parse(people_file), demo=True
    )
    assert "NoReportingCycleShape: 1" in capsys.readouterr().out


def test_cli_exit_2_on_missing_file(tmp_path, capsys):
    assert main([str(tmp_path / "missing.ttl")]) == 2
    assert "not found" in capsys.readouterr().err


def test_cli_exit_2_on_unparsable_file(tmp_path, capsys):
    bad = tmp_path / "bad.ttl"
    bad.write_text("this is not turtle", encoding="utf-8")
    assert main([str(bad)]) == 2
    assert "cannot parse" in capsys.readouterr().err
