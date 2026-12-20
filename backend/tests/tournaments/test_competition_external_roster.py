"""External rosters cross the HTTP and persistence boundary without accounts."""

import pytest

from app.tournaments.models import Tournament
from tests.tournaments.test_tournament_registrations import (
    _create_event, _headers, setup as registration_setup,
)


@pytest.fixture(name="setup")
def competition_setup(monkeypatch, db_session):
    yield from registration_setup.__wrapped__(monkeypatch, db_session)


def test_external_roster_preserves_homonyms_and_rejects_invalid_batch_atomically(setup):
    """TC-004/006 preserves external identities without partial invalid imports."""
    client, key, session, _ = setup
    tournament_id = _create_event(client, key)
    session.get(Tournament, tournament_id).bracket_settings = {
        "pool_format": "swiss", "elimination_format": "round_robin",
        "modalities": [{"modality": "longsword", "points": {"limbs": 1, "torso": 3, "head": 3}}],
    }
    session.flush()
    path = f"/api/staff/tournaments/{tournament_id}/competition/longsword"
    headers = _headers(key, role="admin")
    manual = client.post(path + "/actions", headers=headers, json={
        "action": "add", "revision": 0, "name": "Ana", "club": "School", "experience": 0,
    })
    assert manual.status_code == 200, manual.text
    invalid = client.post(path + "/actions", headers=headers, json={
        "action": "import_csv", "revision": 1, "competitors": [
            {"name": "Valid", "club": "Other"}, {"name": "Invalid", "club": "   "},
        ],
    })
    assert invalid.status_code == 409
    unchanged = client.get(path, headers=headers).json()
    assert unchanged["revision"] == 1
    assert unchanged["state"]["participants"] == manual.json()["state"]["participants"]
    imported = client.post(path + "/actions", headers=headers, json={
        "action": "import_csv", "revision": 1, "competitors": [
            {"name": "Ana", "club": "School", "experience": 3},
            {"name": "Ana", "club": "School"},
        ],
    })
    assert imported.status_code == 200, imported.text
    saved = client.get(path, headers=headers).json()
    participants = saved["state"]["participants"]
    assert len({p["id"] for p in participants}) == 3
    assert [p["experience"] for p in participants] == [0, 3, None]
    assert all(p["registration_id"] is None for p in participants)
    assert saved["revision"] == 2
    stale = client.post(path + "/actions", headers=headers, json={
        "action": "import_csv", "revision": 1,
        "competitors": [{"name": "Ana", "club": "School"}],
    })
    assert stale.status_code == 409
    assert client.get(path, headers=headers).json()["state"]["participants"] == participants
