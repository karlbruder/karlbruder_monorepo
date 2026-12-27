"""Swiss qualification round count can be configured before the first round."""

from copy import deepcopy

import pytest

from app.tournaments.models import Tournament
from app.tournaments.brackets.services.state import create_bracket_state, create_match_state
from app.tournaments.configuration.services.bracket_settings import replace_bracket_settings
from app.tournaments.brackets.services.store import (
    ensure_bracket,
    load_bracket_state,
    save_bracket_state,
)
from tests.tournaments.registrations.services.test_tournament_registrations import (
    _create_event, _headers, setup as registration_setup,
)
from tests.tournaments.brackets.competition_requests import send_change


@pytest.fixture(name="setup")
def bracket_setup(monkeypatch, db_session):
    yield from registration_setup.__wrapped__(monkeypatch, db_session)


def test_final_generation_uses_only_the_selected_arena(setup):
    client, key, session, _ = setup
    tournament_id = _create_event(client, key, competitor_capacity=4)
    arenas = [{"number": n, "club": f"Club {n}", "judge_name": f"Judge {n}"} for n in (1, 2, 3)]
    tournament = session.get(Tournament, tournament_id)
    replace_bracket_settings(session, tournament, {
        "qualification_format": "swiss", "finals_format": "round_robin", "arenas": arenas,
        "disciplines": [{"discipline": "longsword", "points": {"limbs": 1, "torso": 3, "head": 3}}],
    })
    state = create_bracket_state({"limbs": 1, "torso": 3, "head": 3})
    state["participants"] = [{"id": str(n), "name": f"Athlete {n}", "club": f"Club {n}", "active": True} for n in range(4)]
    first = create_match_state("0", "1")
    second = create_match_state("2", "3")
    first.update(confirmed=True, score_a=3, score_b=0)
    second.update(confirmed=True, score_a=1, score_b=0)
    state.update(qualification_round_count=1, qualification=[{"number": 1, "closed": True, "published": True, "bye": None, "matches": [first, second]}])
    bracket = ensure_bracket(session, tournament, "longsword")
    save_bracket_state(session, bracket, state)
    session.commit()
    path = f"/api/staff/tournaments/{tournament_id}/brackets/longsword"
    admin = _headers(key, role="admin")
    for invalid in ([], [1, 1], [4]):
        response = send_change(client, path, headers=admin, json={"action": "generate_finals", "revision": 0, "arena_numbers": invalid})
        assert response.status_code == 409
    response = send_change(client, path, headers=admin, json={"action": "generate_finals", "revision": 0, "arena_numbers": [2]})
    assert response.status_code == 200, response.text
    for round_data in response.json()["state"]["finals"]:
        assert [arena["number"] for arena in round_data["arenas"]] == [2]
        assert round_data["arenas"][0]["judge_name"] == "Judge 2"
        assert {match["arena_number"] for match in round_data["matches"]} == {2}


def test_staff_can_configure_reset_and_lock_round_count(setup):
    client, key, session, _ = setup
    tournament_id = _create_event(client, key, competitor_capacity=4)
    replace_bracket_settings(session, session.get(Tournament, tournament_id), {
        "qualification_format": "swiss", "finals_format": "round_robin",
        "disciplines": [{"discipline": "longsword", "points": {"limbs": 1, "torso": 3, "head": 3}}],
    })
    session.flush()
    admin = _headers(key, role="admin")
    path = f"/api/staff/tournaments/{tournament_id}/brackets/longsword"
    payload = {"action": "set_round_count", "revision": 0, "qualification_round_count": 7}
    assert send_change(client, path, json=payload).status_code == 401
    assert send_change(client, path, headers=_headers(key), json=payload).status_code == 403
    for index in range(4):
        response = send_change(client, path, headers=admin, json={
            "action": "add", "revision": index, "name": f"Athlete {index}", "club": f"Club {index}",
        })
        assert response.status_code == 200, response.text
    assert response.json()["state"]["qualification_round_count"] == 2

    for invalid in (0, -1, 1.5, "7", True):
        response = send_change(client, path, headers=admin, json={
            "action": "set_round_count", "revision": 4, "qualification_round_count": invalid,
        })
        assert response.status_code == 422
    for revision, value, expected in [(4, 9, 9), (5, None, 2), (6, 1, 1)]:
        response = send_change(client, path, headers=admin, json={
            "action": "set_round_count", "revision": revision, "qualification_round_count": value,
        })
        assert response.status_code == 200, response.text
        assert response.json()["state"]["qualification_round_count"] == expected
        assert response.json()["state"].get("configured_round_count") == value
        bracket, _ = load_bracket_state(
            session, session.get(Tournament, tournament_id), "longsword", {}
        )
        assert bracket.qualification_round_count == value
        assert bracket.qualification_planned_round_count is None
    assert client.get(path, headers=admin).json()["state"]["qualification_round_count"] == 1
    generated = send_change(client, path, headers=admin, json={"action": "generate_round", "revision": 7})
    assert generated.status_code == 200, generated.text
    locked = send_change(client, path, headers=admin, json={
        "action": "set_round_count", "revision": 8, "qualification_round_count": 8,
    })
    assert locked.status_code == 409
    assert client.get(path, headers=admin).json()["state"]["qualification_round_count"] == 1
    open_round = send_change(client, path, headers=admin, json={
        "action": "finish_qualification_early", "revision": 8, "confirm_early_finish": True,
    })
    assert open_round.status_code == 409

    tournament = session.get(Tournament, tournament_id)
    bracket, state = load_bracket_state(session, tournament, "longsword", {"limbs": 1, "torso": 3, "head": 3})
    state = deepcopy(state)
    state["qualification"][0]["closed"] = True
    for match in state["qualification"][0]["matches"]:
        match.update(confirmed=True, score_a=3, score_b=0)
    save_bracket_state(session, bracket, state)
    session.commit()
    for invalid in (1, None):
        rejected = send_change(client, path, headers=admin, json={
            "action": "set_round_count", "revision": 8, "qualification_round_count": invalid,
        })
        assert rejected.status_code == 409
    changed = send_change(client, path, headers=admin, json={
        "action": "set_round_count", "revision": 8, "qualification_round_count": 3,
    })
    assert changed.status_code == 200, changed.text
    assert changed.json()["state"]["qualification_round_count"] == 3
    session.refresh(bracket)
    assert bracket.qualification_planned_round_count == 1
    assert bracket.qualification_round_count == 3
    assert changed.json()["state"]["qualification"][0]["matches"][0]["score_a"] == 3
    unconfirmed = send_change(client, path, headers=admin, json={
        "action": "finish_qualification_early", "revision": 9,
    })
    assert unconfirmed.status_code == 409
    finished = send_change(client, path, headers=admin, json={
        "action": "finish_qualification_early", "revision": 9, "confirm_early_finish": True,
    })
    assert finished.status_code == 200, finished.text
    assert finished.json()["state"]["qualification_round_count"] == 3
    session.refresh(bracket)
    assert bracket.qualification_planned_round_count == 1
    assert bracket.qualification_round_count == 3
    assert finished.json()["state"]["qualification_early_finish"]["completed_rounds"] == 1
    assert finished.json()["state"]["qualification_early_finish"]["planned_rounds"] == 3
    public_state = client.get(f"/api/tournaments/{tournament_id}/brackets/longsword").json()["state"]
    assert "actor" not in public_state["qualification_early_finish"]
    assert not finished.json()["state"]["completed"]
    assert send_change(client, path, headers=admin, json={"action": "generate_round", "revision": 10}).status_code == 409
    finals = send_change(client, path, headers=admin, json={"action": "generate_finals", "revision": 10})
    assert finals.status_code == 200, finals.text
    assert len(finals.json()["state"]["finals"]) == 3
