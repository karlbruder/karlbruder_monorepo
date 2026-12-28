"""Staff competition routes address each resource and accept only its own fields."""

import pytest

from tests.tournaments.brackets.services.matches.test_changes_match_clock import _generated_round
from tests.tournaments.brackets.services.test_store_persistence import (
    bracket_setup as persistence_setup,
)


@pytest.fixture(name="setup")
def competition_setup(monkeypatch, db_session):
    yield from persistence_setup.__wrapped__(monkeypatch, db_session)


@pytest.fixture
def competition(setup):
    staff, body = _generated_round(setup)
    client, path, headers = staff.client, staff.path, staff.headers
    tournament = path.rsplit("/brackets/", 1)[0]
    return client, path, tournament, headers, body


def test_generic_action_routes_are_gone(competition):
    client, path, tournament, headers, body = competition
    match_id = body["state"]["qualification"][0]["matches"][0]["id"]

    for url in (f"{path}/actions", f"{tournament}/matches/{match_id}/actions"):
        response = client.post(url, headers=headers, json={"revision": body["revision"], "action": "close_round"})

        assert response.status_code == 404, url


@pytest.mark.parametrize(
    "method,suffix",
    [
        ("POST", "/rounds/999999/publish"),
        ("POST", "/rounds/999999/close"),
        ("POST", "/matches/999999/start"),
        ("PATCH", "/competitors/999999"),
        ("DELETE", "/penalties/999999"),
    ],
)
def test_unknown_resource_returns_404(competition, method, suffix):
    client, _path, tournament, headers, body = competition
    payload = {"revision": body["revision"]}
    if suffix.endswith("/publish"):
        payload["publication_authorized"] = True
    if method == "PATCH":
        payload["active"] = False

    response = client.request(method, tournament + suffix, headers=headers, json=payload)

    assert response.status_code == 404


def test_round_of_another_tournament_returns_404(competition):
    client, _path, tournament, headers, body = competition
    round_id = body["state"]["qualification"][0]["id"]
    other = f"{tournament.rsplit('/', 1)[0]}/999999"

    response = client.post(f"{other}/rounds/{round_id}/close", headers=headers, json={"revision": body["revision"]})

    assert response.status_code == 404


def test_match_route_rejects_fields_of_other_operations(competition):
    client, _path, tournament, headers, body = competition
    match_id = body["state"]["qualification"][0]["matches"][0]["id"]

    response = client.post(
        f"{tournament}/matches/{match_id}/start",
        headers=headers,
        json={"revision": body["revision"], "confirmed": True},
    )

    assert response.status_code == 422


def test_match_change_returns_the_match_with_the_next_revision(competition):
    client, _path, tournament, headers, body = competition
    match_id = body["state"]["qualification"][0]["matches"][0]["id"]

    response = client.post(
        f"{tournament}/matches/{match_id}/start", headers=headers, json={"revision": body["revision"]}
    )

    assert response.status_code == 200, response.text
    assert response.json()["revision"] == body["revision"] + 1
    assert response.json()["match"]["id"] == match_id


def test_stale_revision_is_rejected_on_a_resource_route(competition):
    client, _path, tournament, headers, body = competition
    round_id = body["state"]["qualification"][0]["id"]

    response = client.post(
        f"{tournament}/rounds/{round_id}/close", headers=headers, json={"revision": body["revision"] - 1}
    )

    assert response.status_code == 409
    assert response.json()["detail"] == "The data changed. Refresh the page before trying again."
