"""Configured regular match durations govern the displayed limit, not recorded card or exchange times."""

from datetime import UTC, datetime

import pytest
from pydantic import ValidationError

from app.tournaments.models import Tournament
from app.tournaments.configuration.schemas.bracket_settings import TournamentDisciplineSettings
from app.tournaments.brackets.services.state import create_bracket_state, create_match_state
from app.tournaments.configuration.services.bracket_settings import replace_bracket_settings
from app.tournaments.brackets.services.store import ensure_bracket, save_bracket_state
from tests.tournaments.brackets.match_start_helpers import start_matches
from tests.tournaments.registrations.services.test_tournament_registrations import _create_event, _headers, setup as registration_setup
from tests.tournaments.brackets.competition_requests import send_change


@pytest.fixture(name="setup")
def bracket_setup(monkeypatch, db_session):
    yield from registration_setup.__wrapped__(monkeypatch, db_session)


@pytest.mark.parametrize("value", [0, -1, 1.5, "180", True])
def test_match_duration_requires_a_positive_integer(value):
    with pytest.raises(ValidationError):
        TournamentDisciplineSettings(discipline="longsword", points={"limbs": 1, "torso": 3, "head": 3}, match_time_limit_seconds=value)


@pytest.mark.parametrize("phase", ["qualification", "finals", "qualification_ties", "final_ties", "tag_ties"])
def test_exchange_time_beyond_the_discipline_limit_is_kept(setup, phase):
    client, key, session, _ = setup
    tournament_id = _create_event(client, key, competitor_capacity=8)
    tournament = session.get(Tournament, tournament_id)
    replace_bracket_settings(session, tournament, {
        "qualification_format": "swiss", "finals_format": "round_robin",
        "disciplines": [{"discipline": "longsword", "points": {"limbs": 1, "torso": 3, "head": 3}, "match_time_limit_seconds": 180}],
    })
    state = create_bracket_state({"limbs": 1, "torso": 3, "head": 3})
    state["participants"] = [{"id": name, "name": name, "club": name, "active": True} for name in ("a", "b")]
    match = create_match_state("a", "b")
    state[phase] = [{"number": 1, "matches": [match], "bye": None, "closed": False, "published": True}]
    state["published"] = True
    bracket = ensure_bracket(session, tournament, "longsword")
    save_bracket_state(session, bracket, state)
    session.commit()
    start_matches(session, [match["id"]])
    path = f"/api/staff/tournaments/{tournament_id}/brackets/longsword"
    headers = _headers(key, role="admin")
    occurred = datetime(2027, 3, 1, 10, 9, tzinfo=UTC)
    response = send_change(client, path, headers=headers, json={
        "action": "save_match", "revision": 0, "phase": phase, "round_number": 1,
        "match_id": match["id"], "exchanges": [{"side": "a", "kind": "limbs", "occurred_at": occurred.isoformat()}],
    })
    assert response.status_code == 200, response.text
    saved = client.get(path, headers=headers).json()
    assert saved["disciplines"][0]["match_time_limit_seconds"] == 180
    exchange = saved["state"][phase][0]["matches"][0]["exchanges"][0]
    assert datetime.fromisoformat(exchange["occurred_at"]) == occurred
    assert exchange["points"] == 1


def test_existing_discipline_defaults_to_180_seconds():
    discipline = TournamentDisciplineSettings(discipline="longsword", points={"limbs": 1, "torso": 3, "head": 3})
    assert discipline.match_time_limit_seconds == 180
