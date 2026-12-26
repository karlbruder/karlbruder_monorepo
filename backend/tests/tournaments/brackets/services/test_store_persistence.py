"""Relational storage for Swiss plan pairings, early finish, ranking, and pairing audits."""

import pytest
from sqlalchemy import func, select

from app.tournaments.models import (
    Bracket,
    Round,
    Competitor,
    SwissPlanPairing,
    Tournament,
)
from app.tournaments.brackets.exceptions import BracketError
from app.tournaments.brackets.services.phases import qualification_pairings
from app.tournaments.brackets.services.state import create_bracket_state
from app.tournaments.configuration.services.bracket_settings import replace_bracket_settings
from app.tournaments.brackets.services.store import (
    ensure_bracket,
    load_bracket_state,
    save_bracket_state,
)
from tests.tournaments.brackets.match_start_helpers import start_match_through_action
from tests.tournaments.registrations.services.test_tournament_registrations import (
    _create_event,
    _headers,
    setup as registration_setup,
)


@pytest.fixture(name="setup")
def bracket_setup(monkeypatch, db_session):
    yield from registration_setup.__wrapped__(monkeypatch, db_session)


def _configure(session, tournament_id, **overrides):
    settings = {
        "qualification_format": "swiss",
        "finals_format": "none",
        "disciplines": [{
            "discipline": "longsword",
            "points": {"limbs": 1, "torso": 3, "head": 3},
            "match_time_limit_seconds": 180,
        }],
        **overrides,
    }
    replace_bracket_settings(session, session.get(Tournament, tournament_id), settings)
    session.flush()


def _add_competitors(client, path, headers, count):
    revision = 0
    for index in range(count):
        response = client.post(path + "/actions", headers=headers, json={
            "action": "add",
            "revision": revision,
            "name": f"Athlete {index}",
            "club": f"Club {index}",
        })
        assert response.status_code == 200, response.text
        revision = response.json()["revision"]
    return revision


def test_generated_round_stores_swiss_plan_pairings_and_a_valid_pairing_audit(setup):
    client, key, session, _ = setup
    tournament_id = _create_event(client, key, competitor_capacity=5)
    _configure(session, tournament_id)
    session.commit()
    path = f"/api/staff/tournaments/{tournament_id}/brackets/longsword"
    headers = _headers(key, role="admin")
    revision = _add_competitors(client, path, headers, 5)
    generated = client.post(path + "/actions", headers=headers, json={
        "action": "generate_round",
        "revision": revision,
        "pairing_seed": "persist-plan",
    })
    assert generated.status_code == 200, generated.text
    session.expire_all()
    pairings = session.scalars(select(SwissPlanPairing)).all()
    assert pairings
    assert any(pairing.competitor_b_id is None for pairing in pairings)
    pairing = session.scalar(select(Round.pairing_audit))
    assert pairing["seed"] == "persist-plan"
    loaded = client.get(path, headers=headers).json()
    assert loaded["state"]["qualification"][0]["pairing_audit"]["seed"] == "persist-plan"


def test_pairing_edit_preserves_draw_order_and_unchanged_match_id_after_reload(setup):
    client, key, session, _ = setup
    tournament_id = _create_event(client, key, competitor_capacity=6)
    _configure(session, tournament_id, finals_format="round_robin")
    session.commit()
    path = f"/api/staff/tournaments/{tournament_id}/brackets/longsword"
    headers = _headers(key, role="admin")
    revision = _add_competitors(client, path, headers, 6)
    generated = client.post(path + "/actions", headers=headers, json={
        "action": "generate_round",
        "revision": revision,
        "pairing_seed": "edit-after-reload",
    })
    assert generated.status_code == 200, generated.text
    round_ = generated.json()["state"]["qualification"][0]
    pairs = [[match["a"], match["b"]] for match in round_["matches"]]
    original_ids = {match["id"] for match in round_["matches"]}
    retained_id = round_["matches"][2]["id"]
    pairs[0][1], pairs[1][1] = pairs[1][1], pairs[0][1]
    edited = client.post(path + "/actions", headers=headers, json={
        "action": "edit_pairing",
        "revision": generated.json()["revision"],
        "phase": "qualification",
        "round_number": 1,
        "pairs": pairs,
        "bye": round_["bye"],
    })
    assert edited.status_code == 200, edited.text
    draft = edited.json()["state"]["qualification"][0]
    ids = [match["id"] for match in draft["matches"]]
    assert set(ids) & original_ids == {retained_id}
    assert ids[0] > retained_id
    session.expire_all()
    loaded = client.get(path, headers=headers).json()["state"]["qualification"][0]
    assert [match["id"] for match in loaded["matches"]] == ids
    audit = loaded["pairing_audit"]
    assert audit["edits"]
    assert "original" in audit


def test_invalid_pairing_audit_is_rejected_before_save(setup):
    client, key, session, _ = setup
    tournament_id = _create_event(client, key, competitor_capacity=4)
    _configure(session, tournament_id)
    tournament = session.get(Tournament, tournament_id)
    bracket = ensure_bracket(session, tournament, "longsword")
    state = create_bracket_state({"limbs": 1, "torso": 3, "head": 3})
    state["capacity"] = 4
    state["participants"] = [
        {"id": index, "name": f"Athlete {index}", "club": f"Club {index}", "active": True}
        for index in range(4)
    ]
    qualification_pairings.generate_round(state, actor="admin", seed="invalid-audit", require_finalists=False)
    state["qualification"][0]["pairing_audit"]["seed"] = ""
    with pytest.raises(BracketError, match="pairing audit is invalid"):
        save_bracket_state(session, bracket, state)


def test_early_finish_and_published_order_use_bracket_and_competitor_columns(setup):
    client, key, session, _ = setup
    tournament_id = _create_event(client, key, competitor_capacity=4)
    _configure(session, tournament_id)
    session.commit()
    path = f"/api/staff/tournaments/{tournament_id}/brackets/longsword"
    headers = _headers(key, role="admin")
    revision = _add_competitors(client, path, headers, 4)
    generated = client.post(path + "/actions", headers=headers, json={
        "action": "generate_round",
        "revision": revision,
        "pairing_seed": "persist-finish",
    })
    assert generated.status_code == 200, generated.text
    published = client.post(path + "/actions", headers=headers, json={
        "action": "publish_round",
        "revision": generated.json()["revision"],
        "phase": "qualification",
        "round_number": 1,
        "publication_authorized": True,
    })
    assert published.status_code == 200, published.text
    revision = published.json()["revision"]
    for match in published.json()["state"]["qualification"][0]["matches"]:
        started = start_match_through_action(client, path, headers, revision, match["id"])
        scored = client.post(path + "/actions", headers=headers, json={
            "action": "save_match",
            "revision": started["revision"],
            "phase": "qualification",
            "round_number": 1,
            "match_id": match["id"],
            "exchanges": [{"side": "a", "kind": "head"}],
            "time_expired": True,
            "confirmed": True,
        })
        assert scored.status_code == 200, scored.text
        revision = scored.json()["revision"]
    closed = client.post(path + "/actions", headers=headers, json={
        "action": "close_round",
        "revision": revision,
        "phase": "qualification",
        "round_number": 1,
    })
    assert closed.status_code == 200, closed.text
    finished = client.post(path + "/actions", headers=headers, json={
        "action": "finish_qualification_early",
        "revision": closed.json()["revision"],
        "confirm_early_finish": True,
    })
    assert finished.status_code == 200, finished.text
    session.expire_all()
    bracket = session.scalar(select(Bracket))
    assert bracket.qualification_early_finish_at is not None
    assert bracket.qualification_early_finish_actor is not None
    assert session.scalar(select(func.count()).select_from(SwissPlanPairing)) == 0
    published_results = client.post(path + "/actions", headers=headers, json={
        "action": "publish_results",
        "revision": finished.json()["revision"],
    })
    assert published_results.status_code == 200, published_results.text
    session.expire_all()
    competitors = session.scalars(
        select(Competitor).order_by(Competitor.final_position)
    ).all()
    assert [row.final_position for row in competitors] == [1, 2, 3, 4]
    _, state = load_bracket_state(
        session,
        session.get(Tournament, tournament_id),
        "longsword",
        {"limbs": 1, "torso": 3, "head": 3},
    )
    assert state["final_order"] == [row.id for row in competitors]
    assert state["qualification_early_finish"]["completed_rounds"] == 1
    assert state["qualification_early_finish"]["planned_rounds"] == 2
