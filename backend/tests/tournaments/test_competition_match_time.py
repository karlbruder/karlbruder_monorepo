"""Configured regular match durations govern recorded timestamps."""

import pytest
from pydantic import ValidationError

from app.tournaments.models import Tournament
from app.tournaments.schemas import TournamentModality
from app.tournaments.services import bracket_competition as engine
from app.tournaments.services.bracket_settings import replace_bracket_settings
from app.tournaments.services.competition_store import ensure_bracket, save_competition_state
from tests.tournaments.match_start_helpers import start_matches
from tests.tournaments.test_tournament_registrations import _create_event, _headers, setup as registration_setup


@pytest.fixture(name="setup")
def competition_setup(monkeypatch, db_session):
    yield from registration_setup.__wrapped__(monkeypatch, db_session)


@pytest.mark.parametrize("value", [0, -1, 1.5, "180", True])
def test_match_duration_requires_a_positive_integer(value):
    with pytest.raises(ValidationError):
        TournamentModality(modality="longsword", points={"limbs": 1, "torso": 3, "head": 3}, match_time_limit_seconds=value)


@pytest.mark.parametrize("limit,phase,seconds,expected", [
    (180, "qualification", 120, 200), (180, "qualification", 150, 200),
    (180, "qualification", 180, 200), (180, "qualification", 181, 409),
    (240, "finals", 240, 200), (240, "finals", 241, 409),
    (180, "qualification_ties", 180, 200), (180, "qualification_ties", 181, 409),
    (180, "final_ties", 181, 200), (180, "tag_ties", 181, 200),
])
def test_recorded_time_respects_modality_limit_for_regular_matches(setup, limit, phase, seconds, expected):
    client, key, session, _ = setup
    tournament_id = _create_event(client, key, competitor_capacity=8)
    tournament = session.get(Tournament, tournament_id)
    replace_bracket_settings(session, tournament, {
        "qualification_format": "swiss", "finals_format": "round_robin",
        "modalities": [{"modality": "longsword", "points": {"limbs": 1, "torso": 3, "head": 3}, "match_time_limit_seconds": limit}],
    })
    state = engine.new_state({"limbs": 1, "torso": 3, "head": 3})
    state["participants"] = [{"id": name, "name": name, "club": name, "active": True} for name in ("a", "b")]
    match = engine.match("a", "b")
    state[phase] = [{"number": 1, "matches": [match], "bye": None, "closed": False, "published": True}]
    state["published"] = True
    bracket = ensure_bracket(session, tournament, "longsword")
    save_competition_state(session, bracket, state)
    session.commit()
    start_matches(session, [match["id"]])
    path = f"/api/staff/tournaments/{tournament_id}/competition/longsword"
    headers = _headers(key, role="admin")
    response = client.post(path + "/actions", headers=headers, json={
        "action": "save_match", "revision": 0, "phase": phase, "round_number": 1,
        "match_id": match["id"], "exchanges": [{"side": "a", "kind": "limbs", "seconds": seconds}],
    })
    assert response.status_code == expected, response.text
    if expected == 409:
        assert response.json()["detail"] == "The recorded time exceeds the match duration."
    saved = client.get(path, headers=headers).json()
    assert saved["modalities"][0]["match_time_limit_seconds"] == limit
    assert saved["revision"] == (1 if expected == 200 else 0)
    assert saved["state"][phase][0]["matches"][0]["exchanges"] == ([{"side": "a", "kind": "limbs", "seconds": seconds, "points": 1, "number": 1}] if expected == 200 else [])


def test_existing_modality_defaults_to_180_seconds():
    modality = TournamentModality(modality="longsword", points={"limbs": 1, "torso": 3, "head": 3})
    assert modality.match_time_limit_seconds == 180
