"""Search endpoint: case-insensitive label match with prefix-first ranking."""

import pytest
from fastapi.testclient import TestClient

from webapp.app import create_app
from webapp.graph import StoreResponseError, StoreUnreachable

TYPES = {"Employee", "Company", "Project", "Skill", "Position", "OrgUnit"}


def labels(client) -> list[str]:
    return [row["label"] for row in client.get("/api/search", params={"q": "li"}).json()["results"]]


def test_prefix_matches_rank_above_containing_matches(client):
    # "Liam" and "Lior" start with "li"; the rest only contain it ("Aaliyah", "Data modelling", "Helios").
    assert labels(client) == [
        "Liam Novak",
        "Lior Ben-Ami",
        "Aaliyah Okafor",
        "Data modelling",
        "Helios Systems",
    ]


def test_equal_ranks_fall_back_to_alphabetical_order(client):
    assert labels(client)[:2] == ["Liam Novak", "Lior Ben-Ami"]


def test_the_match_is_case_insensitive(client):
    body = client.get("/api/search", params={"q": "LIAM"}).json()

    assert [row["label"] for row in body["results"]] == ["Liam Novak"]


def test_a_match_inside_a_word_is_found(client):
    body = client.get("/api/search", params={"q": "okaf"}).json()

    assert [row["label"] for row in body["results"]] == ["Aaliyah Okafor"]


def test_an_empty_query_returns_nothing(client):
    assert client.get("/api/search", params={"q": ""}).json() == {"results": [], "truncated": False}


def test_a_whitespace_query_returns_nothing(client):
    assert client.get("/api/search", params={"q": "   "}).json() == {"results": [], "truncated": False}


def test_an_unmatched_query_returns_nothing(client):
    assert client.get("/api/search", params={"q": "zzzz"}).json()["results"] == []


def test_results_carry_only_the_six_labelled_types(client):
    results = client.get("/api/search", params={"q": "a"}).json()["results"]

    assert {row["type"] for row in results} <= TYPES
    assert {row["label"]: row["type"] for row in results}["Data modelling"] == "Skill"


def test_the_limit_is_clamped_from_below(client):
    body = client.get("/api/search", params={"q": "li", "limit": 0}).json()

    assert len(body["results"]) == 1
    assert body["truncated"] is True


def test_the_limit_is_clamped_from_above(client):
    body = client.get("/api/search", params={"q": "li", "limit": 500}).json()

    assert len(body["results"]) == 5
    assert body["truncated"] is False


def test_a_cutting_limit_reports_that_results_were_withheld(client):
    body = client.get("/api/search", params={"q": "li", "limit": 2}).json()

    assert [row["label"] for row in body["results"]] == ["Liam Novak", "Lior Ben-Ami"]
    assert body["truncated"] is True


def test_an_unreachable_store_is_503():
    class Down:
        def select(self, query: str) -> dict:
            raise StoreUnreachable("Oxigraph is not reachable at http://127.0.0.1:7878/query")

    with TestClient(create_app(Down())) as client:
        response = client.get("/api/search", params={"q": "li"})

    assert response.status_code == 503
    assert "docker compose up -d" in response.json()["detail"]


def test_a_bad_store_response_is_502():
    class Bad:
        def select(self, query: str) -> dict:
            raise StoreResponseError("the store did not return valid SPARQL JSON")

    with TestClient(create_app(Bad()), raise_server_exceptions=False) as client:
        response = client.get("/api/search", params={"q": "li"})

    assert response.status_code == 502
    assert "SPARQL JSON" in response.json()["detail"]
