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
    get_or_create_bracket,
    load_bracket_state,
    save_bracket_state,
)
from tests.tournaments.brackets.staff_client import StaffClient, ok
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


def test_generated_round_stores_swiss_plan_pairings_and_a_valid_pairing_audit(setup):
    client, key, session, _ = setup
    tournament_id = _create_event(client, key, competitor_capacity=5)
    _configure(session, tournament_id)
    session.commit()
    path = f"/api/staff/tournaments/{tournament_id}/brackets/longsword"
    headers = _headers(key, role="admin")
    staff = StaffClient(client, path, headers)
    revision = staff.add_athletes(5)
    generated = staff.generate_round(revision, pairing_seed="persist-plan")
    assert generated.status_code == 200, generated.text
    session.expire_all()
    pairings = session.scalars(select(SwissPlanPairing)).all()
    assert pairings
    assert any(pairing.competitor_b_id is None for pairing in pairings)
    pairing = session.scalar(select(Round.pairing_audit))
    assert pairing["seed"] == "persist-plan"
    loaded = staff.read_bracket()
    assert loaded["state"]["qualification"][0]["pairing_audit"]["seed"] == "persist-plan"


def test_pairing_edit_preserves_draw_order_and_unchanged_match_id_after_reload(setup):
    client, key, session, _ = setup
    tournament_id = _create_event(client, key, competitor_capacity=6)
    _configure(session, tournament_id, finals_format="round_robin")
    session.commit()
    path = f"/api/staff/tournaments/{tournament_id}/brackets/longsword"
    headers = _headers(key, role="admin")
    staff = StaffClient(client, path, headers)
    revision = staff.add_athletes(6)
    generated = staff.generate_round(revision, pairing_seed="edit-after-reload")
    assert generated.status_code == 200, generated.text
    round_ = generated.json()["state"]["qualification"][0]
    pairs = [[match["a"], match["b"]] for match in round_["matches"]]
    original_ids = {match["id"] for match in round_["matches"]}
    retained_id = round_["matches"][2]["id"]
    pairs[0][1], pairs[1][1] = pairs[1][1], pairs[0][1]
    edited = staff.replace_pairings(
        staff.round_id(),
        generated.json()["revision"],
        pairs=pairs,
        bye=round_["bye"],
    )
    assert edited.status_code == 200, edited.text
    draft = edited.json()["state"]["qualification"][0]
    ids = [match["id"] for match in draft["matches"]]
    assert set(ids) & original_ids == {retained_id}
    assert ids[0] > retained_id
    session.expire_all()
    loaded = staff.read_bracket()["state"]["qualification"][0]
    assert [match["id"] for match in loaded["matches"]] == ids
    audit = loaded["pairing_audit"]
    assert audit["edits"]
    assert "original" in audit


def test_invalid_pairing_audit_is_rejected_before_save(setup):
    client, key, session, _ = setup
    tournament_id = _create_event(client, key, competitor_capacity=4)
    _configure(session, tournament_id)
    tournament = session.get(Tournament, tournament_id)
    bracket = get_or_create_bracket(session, tournament, "longsword")
    state = create_bracket_state({"limbs": 1, "torso": 3, "head": 3})
    state["capacity"] = 4
    state["participants"] = [
        {"id": index, "name": f"Athlete {index}", "club": f"Club {index}", "active": True}
        for index in range(4)
    ]
    qualification_pairings.add_qualification_round_to_state(state, actor="admin", seed="invalid-audit", require_finalists=False)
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
    staff = StaffClient(client, path, headers)
    revision = staff.add_athletes(4)
    generated = staff.generate_round(revision, pairing_seed="persist-finish")
    assert generated.status_code == 200, generated.text
    published = staff.publish_round(
        staff.round_id(),
        generated.json()["revision"],
        publication_authorized=True,
    )
    assert published.status_code == 200, published.text
    revision = published.json()["revision"]
    for match in published.json()["state"]["qualification"][0]["matches"]:
        started = ok(staff.start_match(match["id"], revision))
        scored = staff.save_result(
            match["id"],
            started["revision"],
            exchanges=[{"side": "a", "kind": "head"}],
            confirmed=True,
        )
        assert scored.status_code == 200, scored.text
        revision = scored.json()["revision"]
    closed = staff.close_round(staff.round_id(), revision)
    assert closed.status_code == 200, closed.text
    finished = staff.finish_qualification(
        closed.json()["revision"],
        confirm_early_finish=True,
    )
    assert finished.status_code == 200, finished.text
    session.expire_all()
    bracket = session.scalar(select(Bracket))
    assert bracket.qualification_early_finish_at is not None
    assert bracket.qualification_early_finish_actor is not None
    assert session.scalar(select(func.count()).select_from(SwissPlanPairing)) == 0
    published_results = staff.publish_results(finished.json()["revision"])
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
