"""Swiss qualification round count can be configured before the first round."""

import pytest

from app.tournaments.models import Tournament
from tests.tournaments.test_tournament_registrations import (
    _create_event, _headers, setup as registration_setup,
)


@pytest.fixture(name="setup")
def competition_setup(monkeypatch, db_session):
    yield from registration_setup.__wrapped__(monkeypatch, db_session)


def test_staff_can_configure_reset_and_lock_round_count(setup):
    client, key, session, _ = setup
    tournament_id = _create_event(client, key)
    session.get(Tournament, tournament_id).bracket_settings = {
        "pool_format": "swiss", "elimination_format": "round_robin",
        "modalities": [{"modality": "longsword", "points": {"limbs": 1, "torso": 3, "head": 3}}],
    }
    session.flush()
    admin = _headers(key, role="admin")
    path = f"/api/staff/tournaments/{tournament_id}/competition/longsword"
    payload = {"action": "set_round_count", "revision": 0, "round_count": 7}
    assert client.post(path + "/actions", json=payload).status_code == 401
    assert client.post(path + "/actions", headers=_headers(key), json=payload).status_code == 403
    for index in range(4):
        response = client.post(path + "/actions", headers=admin, json={
            "action": "add", "revision": index, "name": f"Athlete {index}", "club": f"Club {index}",
        })
        assert response.status_code == 200, response.text
    assert response.json()["state"]["round_count"] == 2

    for invalid in (0, -1, 1.5, "7", True):
        response = client.post(path + "/actions", headers=admin, json={
            "action": "set_round_count", "revision": 4, "round_count": invalid,
        })
        assert response.status_code == 422
    for revision, value, expected in [(4, 9, 9), (5, None, 2), (6, 1, 1)]:
        response = client.post(path + "/actions", headers=admin, json={
            "action": "set_round_count", "revision": revision, "round_count": value,
        })
        assert response.status_code == 200, response.text
        assert response.json()["state"]["round_count"] == expected
    assert client.get(path, headers=admin).json()["state"]["round_count"] == 1
    generated = client.post(path + "/actions", headers=admin, json={"action": "generate_round", "revision": 7})
    assert generated.status_code == 200, generated.text
    locked = client.post(path + "/actions", headers=admin, json={
        "action": "set_round_count", "revision": 8, "round_count": 8,
    })
    assert locked.status_code == 409
    assert client.get(path, headers=admin).json()["state"]["round_count"] == 1
