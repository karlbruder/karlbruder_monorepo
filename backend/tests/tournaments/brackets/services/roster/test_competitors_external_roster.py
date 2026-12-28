"""External rosters cross the HTTP and persistence boundary without accounts."""

import pytest

from sqlalchemy import select

from app.tournaments.models import Competitor, Tournament
from app.tournaments.configuration.services.bracket_settings import replace_bracket_settings
from tests.tournaments.registrations.services.test_tournament_registrations import (
    _create_event, _headers, setup as registration_setup,
)
from tests.tournaments.brackets.staff_client import StaffClient


@pytest.fixture(name="setup")
def bracket_setup(monkeypatch, db_session):
    yield from registration_setup.__wrapped__(monkeypatch, db_session)


def test_external_roster_preserves_homonyms_and_rejects_invalid_batch_atomically(setup):
    """TC-004/006 preserves external identities without partial invalid imports."""
    client, key, session, _ = setup
    tournament_id = _create_event(client, key, competitor_capacity=8)
    replace_bracket_settings(session, session.get(Tournament, tournament_id), {
        "qualification_format": "swiss", "finals_format": "round_robin",
        "disciplines": [{"discipline": "longsword", "points": {"limbs": 1, "torso": 3, "head": 3}}],
    })
    session.flush()
    path = f"/api/staff/tournaments/{tournament_id}/brackets/longsword"
    headers = _headers(key, role="admin")
    staff = StaffClient(client, path, headers)
    manual = staff.add_competitor(0, name="Ana", club="School", experience=0)
    assert manual.status_code == 200, manual.text
    snapshot = session.scalar(select(Competitor).where(Competitor.display_name == "Ana"))
    assert snapshot is not None
    assert snapshot.user_id is None
    invalid = staff.add_competitor_batch(
        1,
        competitors=[
            {"name": "Valid", "club": "Other"}, {"name": "Invalid", "club": "   "},
        ],
    )
    assert invalid.status_code == 409
    unchanged = staff.read_bracket()
    assert unchanged["revision"] == 1
    assert unchanged["state"]["participants"] == manual.json()["state"]["participants"]
    imported = staff.add_competitor_batch(
        1,
        competitors=[
            {"name": "Ana", "club": "School", "experience": 3},
            {"name": "Ana", "club": "School"},
        ],
    )
    assert imported.status_code == 200, imported.text
    saved = staff.read_bracket()
    participants = saved["state"]["participants"]
    assert len({p["id"] for p in participants}) == 3
    assert [p["experience"] for p in participants] == [0, 3, None]
    assert all(p["registration_id"] is None for p in participants)
    assert saved["revision"] == 2
    stale = staff.add_competitor_batch(1, competitors=[{"name": "Ana", "club": "School"}])
    assert stale.status_code == 409
    assert staff.read_bracket()["state"]["participants"] == participants


def test_staff_can_add_a_competitor_after_the_first_round_exists(setup):
    client, key, session, _ = setup
    tournament_id = _create_event(client, key, competitor_capacity=8)
    replace_bracket_settings(session, session.get(Tournament, tournament_id), {
        "qualification_format": "swiss", "finals_format": "round_robin",
        "disciplines": [{"discipline": "longsword", "points": {"limbs": 1, "torso": 3, "head": 3}}],
    })
    session.flush()
    path = f"/api/staff/tournaments/{tournament_id}/brackets/longsword"
    headers = _headers(key, role="admin")
    staff = StaffClient(client, path, headers)
    for index in range(4):
        response = staff.add_competitor(index, name=f"Athlete {index}", club=f"Club {index}")
        assert response.status_code == 200, response.text
    generated = staff.generate_round(4, pairing_seed="late-entry")
    if generated.status_code == 409 and generated.json().get("detail", {}).get("code") == "PAIRING_AUTHORIZATION_REQUIRED":
        generated = staff.generate_round(4, pairing_seed="late-entry", allow_rematches=True)
    assert generated.status_code == 200, generated.text
    added = staff.add_competitor(5, name="Late Athlete", club="Late Club")
    assert added.status_code == 200, added.text
    names = [person["name"] for person in added.json()["state"]["participants"]]
    assert "Late Athlete" in names


def test_staff_can_generate_a_round_for_an_odd_integer_field(setup):
    client, key, session, _ = setup
    tournament_id = _create_event(client, key, competitor_capacity=8)
    replace_bracket_settings(session, session.get(Tournament, tournament_id), {
        "qualification_format": "swiss", "finals_format": "round_robin",
        "disciplines": [{"discipline": "longsword", "points": {"limbs": 1, "torso": 3, "head": 3}}],
    })
    session.flush()
    path = f"/api/staff/tournaments/{tournament_id}/brackets/longsword"
    headers = _headers(key, role="admin")
    staff = StaffClient(client, path, headers)
    for index in range(5):
        response = staff.add_competitor(index, name=f"Athlete {index}", club=f"Club {index}")
        assert response.status_code == 200, response.text
        assert isinstance(response.json()["state"]["participants"][-1]["id"], int)
    generated = staff.generate_round(5, pairing_seed="odd-field")
    if generated.status_code == 409 and generated.json().get("detail", {}).get("code") == "PAIRING_AUTHORIZATION_REQUIRED":
        generated = staff.generate_round(5, pairing_seed="odd-field", allow_rematches=True)
    assert generated.status_code == 200, generated.text
    round_ = generated.json()["state"]["qualification"][0]
    assert len(round_["matches"]) == 2
    assert isinstance(round_["bye"], int)
    paired = [competitor_id for match in round_["matches"] for competitor_id in (match["a"], match["b"])]
    assert round_["bye"] not in paired

