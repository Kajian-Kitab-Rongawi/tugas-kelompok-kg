"""Offline Skill-to-Wikidata enrichment tests."""

from pathlib import Path

import pytest
from rdflib import Graph, Literal, Namespace, URIRef
from rdflib.namespace import OWL, RDF, RDFS

import validation
from enrichment import CacheRow, enrich_graph, load_cache
from enrichment.enrich import build_parser, main
from pipeline.build_graph import serialize_graph

FIXTURE = Path("tests/enrichment/fixtures/skills.csv")
SAMPLE = Path("ontology/examples/sample.ttl")
HR = Namespace("https://example.org/hr#")


@pytest.fixture(scope="module")
def sample() -> Graph:
    return Graph().parse(SAMPLE, format="turtle")


@pytest.fixture(scope="module")
def cache() -> dict[str, CacheRow]:
    return load_cache(FIXTURE)


def _write_cache(path: Path, rows: str) -> Path:
    header = "skill_label,qid,wikidata_label,description,revision,retrieved\n"
    path.write_text(header + rows, encoding="utf-8")
    return path


def test_a_matching_label_adds_one_same_as_and_one_comment(sample, cache):
    enriched, matched, unmatched = enrich_graph(sample, cache)
    skill = HR["dataEngineering"]

    assert list(enriched.objects(skill, OWL.sameAs)) == [
        URIRef("http://www.wikidata.org/entity/Q900000001")
    ]
    assert list(enriched.objects(skill, RDFS.comment)) == [
        Literal("<fictional description for tests>")
    ]
    assert enriched.value(skill, RDFS.label) == Literal("Data Engineering")
    assert (skill, RDF.type, HR.Skill) in enriched
    assert matched == ["Data Engineering"]
    assert unmatched == []


def test_an_empty_description_adds_no_comment(sample, cache):
    graph = Graph()
    graph += sample
    skill = HR["dataAnalysis"]
    graph.add((skill, RDF.type, HR.Skill))
    graph.add((skill, RDFS.label, Literal("Data Analysis")))

    enriched, matched, _ = enrich_graph(graph, cache)

    assert list(enriched.objects(skill, OWL.sameAs)) == [
        URIRef("http://www.wikidata.org/entity/Q900000002")
    ]
    assert list(enriched.objects(skill, RDFS.comment)) == []
    assert matched == ["Data Analysis", "Data Engineering"]


def test_an_unmatched_skill_is_reported_and_gains_no_triple(sample, cache):
    graph = Graph()
    graph += sample
    skill = HR["cooking"]
    graph.add((skill, RDF.type, HR.Skill))
    graph.add((skill, RDFS.label, Literal("Cooking")))

    enriched, matched, unmatched = enrich_graph(graph, cache)

    assert matched == ["Data Engineering"]
    assert unmatched == ["Cooking"]
    assert list(enriched.objects(skill, OWL.sameAs)) == []
    assert list(enriched.objects(skill, RDFS.comment)) == []
    assert enriched.value(skill, RDFS.label) == Literal("Cooking")


def test_the_input_graph_is_not_modified(sample, cache):
    before = set(sample)

    enrich_graph(sample, cache)

    assert set(sample) == before
    assert list(sample.objects(HR["dataEngineering"], OWL.sameAs)) == []


def test_enrichment_is_deterministic(sample, cache):
    first, _, _ = enrich_graph(sample, cache)
    second, _, _ = enrich_graph(sample, cache)

    assert serialize_graph(first) == serialize_graph(second)


def test_the_enriched_sample_still_conforms(sample, cache):
    enriched, _, _ = enrich_graph(sample, cache)

    report = validation.validate_graph(enriched)

    assert report["conforms"] is True
    assert report["violationCount"] == 0
    assert report["warningCount"] == 0


def test_the_fictional_fixture_accepts_empty_optional_metadata(cache):
    assert cache["Data Analysis"] == CacheRow(
        skill_label="Data Analysis",
        qid="Q900000002",
        wikidata_label="",
        description="",
        revision="",
        retrieved="",
    )


def test_a_duplicate_skill_label_is_rejected_with_row_and_column(tmp_path):
    path = _write_cache(tmp_path / "dup.csv", "Python,Q28865,,,,\nPython,Q28866,,,,\n")

    with pytest.raises(ValueError) as exc:
        load_cache(path)

    assert "row 3" in str(exc.value)
    assert "skill_label" in str(exc.value)


@pytest.mark.parametrize("qid", ["", "Q0", "python", "Q012"])
def test_an_empty_or_malformed_qid_is_rejected_with_row_and_column(tmp_path, qid):
    path = _write_cache(tmp_path / "bad-qid.csv", f"Python,{qid},,,,\n")

    with pytest.raises(ValueError) as exc:
        load_cache(path)

    assert "row 2" in str(exc.value)
    assert "qid" in str(exc.value)


def test_a_missing_required_column_is_rejected(tmp_path):
    path = tmp_path / "missing.csv"
    path.write_text("skill_label,wikidata_label\nPython,Python\n", encoding="utf-8")

    with pytest.raises(ValueError) as exc:
        load_cache(path)

    assert "qid" in str(exc.value)


def test_cli_defaults_match_the_spec():
    args = build_parser().parse_args([])

    assert args.input == Path("data/generated/hr.ttl")
    assert args.cache == Path("enrichment/cache/wikidata_skills.csv")
    assert args.output == Path("data/generated/hr-enriched.ttl")


def test_cli_writes_enriched_graph_and_reports(tmp_path, capsys):
    output = tmp_path / "hr-enriched.ttl"

    code = main(["--input", str(SAMPLE), "--cache", str(FIXTURE), "--output", str(output)])

    assert code == 0
    enriched = Graph().parse(output, format="turtle")
    assert (
        HR["dataEngineering"],
        OWL.sameAs,
        URIRef("http://www.wikidata.org/entity/Q900000001"),
    ) in enriched
    printed = capsys.readouterr().out
    assert "Data Engineering" in printed
    assert "unmatched" in printed.lower()


def test_cli_reports_unmatched_skills_without_failing(tmp_path, capsys):
    input_path = tmp_path / "input.ttl"
    graph = Graph().parse(SAMPLE, format="turtle")
    graph.add((HR["cooking"], RDF.type, HR.Skill))
    graph.add((HR["cooking"], RDFS.label, Literal("Cooking")))
    graph.serialize(destination=str(input_path), format="turtle")
    output = tmp_path / "out.ttl"

    code = main(["--input", str(input_path), "--cache", str(FIXTURE), "--output", str(output)])

    assert code == 0
    printed = capsys.readouterr().out
    assert "Cooking" in printed
    enriched = Graph().parse(output, format="turtle")
    assert list(enriched.objects(HR["cooking"], OWL.sameAs)) == []


def test_cli_refuses_to_overwrite_input(tmp_path, capsys):
    input_path = tmp_path / "input.ttl"
    input_path.write_bytes(SAMPLE.read_bytes())
    before = input_path.read_bytes()

    code = main([
        "--input", str(input_path),
        "--cache", str(FIXTURE),
        "--output", str(input_path),
    ])

    assert code != 0
    assert input_path.read_bytes() == before
    assert "error" in capsys.readouterr().err.lower()


def test_cli_writes_nothing_when_the_cache_is_invalid(tmp_path, capsys):
    cache = _write_cache(tmp_path / "bad.csv", "Python,bad,,,,\n")
    output = tmp_path / "out.ttl"

    code = main(["--input", str(SAMPLE), "--cache", str(cache), "--output", str(output)])

    assert code != 0
    assert not output.exists()
    assert "qid" in capsys.readouterr().err


def test_cli_writes_lf_line_endings_on_every_platform(tmp_path):
    # write_text without newline= would turn "\n" into "\r\n" on Windows.
    output = tmp_path / "enriched.ttl"

    assert main(["--input", str(SAMPLE), "--cache", str(FIXTURE), "--output", str(output)]) == 0

    data = output.read_bytes()
    assert b"\r" not in data
    assert data.endswith(b"\n")


def test_cli_output_is_byte_identical(tmp_path):
    first = tmp_path / "one.ttl"
    second = tmp_path / "two.ttl"

    assert main(["--input", str(SAMPLE), "--cache", str(FIXTURE), "--output", str(first)]) == 0
    assert main(["--input", str(SAMPLE), "--cache", str(FIXTURE), "--output", str(second)]) == 0

    assert first.read_bytes() == second.read_bytes()


def test_the_tracked_cache_contains_the_confirmed_skills():
    cache = load_cache(Path("enrichment/cache/wikidata_skills.csv"))

    assert {label: row.qid for label, row in cache.items()} == {
        "Data Analysis": "Q1988917",
        "Project Management": "Q179012",
        "Python": "Q28865",
    }
