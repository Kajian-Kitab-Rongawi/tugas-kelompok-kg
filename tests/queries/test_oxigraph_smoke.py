"""Optional check: run every query against a live Oxigraph SPARQL endpoint.

Skipped unless HR_OXIGRAPH_ENDPOINT is set, for example:

    HR_OXIGRAPH_ENDPOINT=http://localhost:7878/query python -m pytest tests/queries -v

Each query runs unmodified (it must not error, even if its fixture IRIs match nothing),
then with parameters discovered in the loaded graph, where it must return a row.
Uses only the standard library, so no dependency is added.
"""

import json
import os
import urllib.parse
import urllib.request

import pytest
from rdflib import URIRef

from queries import bind_query, load_query

ENDPOINT = os.environ.get("HR_OXIGRAPH_ENDPOINT")

pytestmark = pytest.mark.skipif(not ENDPOINT, reason="HR_OXIGRAPH_ENDPOINT is not set")

PREFIX = "PREFIX hr: <https://example.org/hr#>\n"

# Per query: a discovery query whose variables are the query's parameters, chosen so that
# the bound query is expected to return at least one row.
DISCOVERY = {
    "cq1_reports_to": "SELECT ?manager WHERE { ?employee hr:reportsTo ?manager } LIMIT 1",
    "cq2_company_experience": """
        SELECT ?company WHERE { ?employee hr:hasEmployment/hr:atCompany ?company } LIMIT 1""",
    "cq3_reporting_path": "SELECT ?employeeX ?employeeY WHERE { ?employeeX hr:reportsTo ?employeeY } LIMIT 1",
    "cq3_shared_projects": """
        SELECT ?employeeX ?employeeY WHERE {
          ?employeeX hr:collaboratedOn ?project .
          ?employeeY hr:collaboratedOn ?project .
          FILTER (?employeeX != ?employeeY)
        } LIMIT 1""",
    "cq4_overlapping_employment": """
        SELECT ?employee WHERE {
          ?employee hr:hasEmployment ?mine . ?mine hr:atCompany ?company .
          ?other hr:hasEmployment ?theirs . ?theirs hr:atCompany ?company .
          FILTER (?employee != ?other)
          FILTER NOT EXISTS { ?mine hr:endDate ?mineEnd }
          FILTER NOT EXISTS { ?theirs hr:endDate ?theirsEnd }
        } LIMIT 1""",
    "cq5_succession_candidates": """
        SELECT ?position WHERE {
          ?position hr:isKeyPosition true ; hr:requiresSkill ?skill .
          ?candidate hr:hasSkill ?skill ; hr:hasEmployment ?current .
          ?current hr:hasPosition ?currentPosition .
          FILTER (?currentPosition != ?position)
          FILTER NOT EXISTS { ?current hr:endDate ?currentEnd }
        } LIMIT 1""",
}


def _select(query):
    request = urllib.request.Request(
        ENDPOINT,
        data=urllib.parse.urlencode({"query": query}).encode(),
        headers={
            "Accept": "application/sparql-results+json",
            "Content-Type": "application/x-www-form-urlencoded",
        },
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        return json.load(response)["results"]["bindings"]


@pytest.mark.parametrize("name", sorted(DISCOVERY))
def test_query_runs_unmodified(name):
    _select(load_query(name))


@pytest.mark.parametrize("name", sorted(DISCOVERY))
def test_query_returns_rows_for_discovered_parameters(name):
    found = _select(PREFIX + DISCOVERY[name])
    assert found, f"No parameters found for {name}; is the pipeline graph loaded?"
    params = {var: URIRef(term["value"]) for var, term in found[0].items()}
    assert _select(bind_query(name, **params)), f"{name} returned no rows for {params}"
