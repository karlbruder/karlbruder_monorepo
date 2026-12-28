"""Staff penalty CRUD, scoring effects, retries and penalty reasons."""

import pytest
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from app.tournaments.models import Bracket, Match, Penalty
from tests.tournaments.brackets.staff_client import StaffClient, start_all_matches
from tests.tournaments.brackets.services.test_store_persistence import (
    _configure,
    bracket_setup as persistence_setup,
)
from tests.tournaments.registrations.services.test_tournament_registrations import _create_event, _headers


@pytest.fixture(name="setup")
def penalty_setup(monkeypatch, db_session):
    yield from persistence_setup.__wrapped__(monkeypatch, db_session)


def _published_match(setup, exchanges=None):
    client, key, session, _ = setup
    tournament_id = _create_event(client, key, competitor_capacity=4)
    _configure(session, tournament_id)
    session.commit()
    path = f"/api/staff/tournaments/{tournament_id}/brackets/longsword"
    headers = _headers(key, role="admin")
    staff = StaffClient(client, path, headers)
    revision = staff.add_athletes(4)
    generated = staff.generate_round(revision, pairing_seed="penalty-api")
    assert generated.status_code == 200, generated.text
    published = staff.publish_round(
        staff.round_id(),
        generated.json()["revision"],
        publication_authorized=True,
    )
    assert published.status_code == 200, published.text
    start_all_matches(session)
    match = published.json()["state"]["qualification"][0]["matches"][0]
    saved = staff.record_result(
        match["id"],
        published.json()["revision"],
        exchanges=exchanges
            or [
                {"side": "a", "kind": "head"},
                {"side": "a", "kind": "head"},
                {"side": "a", "kind": "limbs"},
                {"side": "a", "kind": "limbs"},
            ],
    )
    assert saved.status_code == 200, saved.text
    bracket = staff.read_bracket()
    match = bracket["state"]["qualification"][0]["matches"][0]
    return staff, key, session, tournament_id, bracket, match


def test_three_yellow_penalties_persist_once_across_reload_and_stale_retry(setup):
    staff, _key, session, _tournament_id, saved, match = (
        _published_match(setup)
    )
    revision = saved["revision"]
    for _ in range(3):
        created = staff.add_match_penalty(
            match["id"],
            revision,
            competitor_id=match["a"],
            color="yellow",
            deduction=3,
            reason="late kit check",
        )
        assert created.status_code == 200, created.text
        revision = created.json()["revision"]
    stale = staff.add_match_penalty(
        match["id"],
        revision - 1,
        competitor_id=match["a"],
        color="yellow",
        deduction=3,
    )
    assert stale.status_code == 409
    session.expire_all()
    assert session.scalar(select(func.count()).select_from(Penalty)) == 3
    loaded = staff.read_bracket()
    scored = next(
        item
        for item in loaded["state"]["qualification"][0]["matches"]
        if item["id"] == match["id"]
    )
    assert scored["score_a"] == -1
    assert len(loaded["state"]["penalties"]) == 3


def test_editing_and_deleting_a_yellow_recalculates_the_match_score(setup):
    staff, _key, session, _tournament_id, saved, match = (
        _published_match(
            setup,
            exchanges=[
                {"side": "a", "kind": "head"},
                {"side": "a", "kind": "head"},
                {"side": "b", "kind": "head"},
                {"side": "b", "kind": "limbs"},
                {"side": "b", "kind": "limbs"},
            ],
        )
    )
    created = staff.add_match_penalty(
        match["id"],
        saved["revision"],
        competitor_id=match["a"],
        color="yellow",
        deduction=3,
    )
    assert created.status_code == 200, created.text
    penalty_id = created.json()["penalties"][0]["id"]
    edited = staff.edit_penalty(penalty_id, created.json()["revision"], deduction=1)
    assert edited.status_code == 200, edited.text
    scored = next(
        item
        for item in edited.json()["state"]["qualification"][0]["matches"]
        if item["id"] == match["id"]
    )
    assert scored["score_a"] == 5
    deleted = staff.delete_penalty(penalty_id, edited.json()["revision"])
    assert deleted.status_code == 200, deleted.text
    restored = next(
        item
        for item in deleted.json()["state"]["qualification"][0]["matches"]
        if item["id"] == match["id"]
    )
    assert restored["score_a"] == 6
    missing = staff.delete_penalty(penalty_id, deleted.json()["revision"])
    assert missing.status_code == 404
    assert missing.json()["detail"] == "Penalty not found."
    session.expire_all()
    assert session.scalar(select(func.count()).select_from(Penalty)) == 0


def test_invalid_deduction_wrong_athlete_and_non_admin_leave_penalties_unchanged(setup):
    staff, key, session, tournament_id, saved, match = _published_match(
        setup
    )
    invalid = staff.add_match_penalty(
        match["id"],
        saved["revision"],
        competitor_id=match["a"],
        color="yellow",
        deduction=4,
    )
    assert invalid.status_code == 422
    outsider = next(
        participant["id"]
        for participant in saved["state"]["participants"]
        if participant["id"] not in (match["a"], match["b"])
    )
    wrong = staff.add_match_penalty(
        match["id"],
        saved["revision"],
        competitor_id=outsider,
        color="yellow",
        deduction=1,
    )
    assert wrong.status_code == 422
    forbidden = staff.as_user(_headers(key, role="regular_user")).add_match_penalty(
        match["id"],
        saved["revision"],
        competitor_id=match["a"],
        color="yellow",
        deduction=1,
    )
    assert forbidden.status_code == 403
    session.expire_all()
    assert session.scalar(select(func.count()).select_from(Penalty)) == 0
    public = staff.client.get(
        f"/api/tournaments/{tournament_id}/brackets/longsword"
    ).json()
    assert "late kit check" not in str(public)


def test_audience_sees_sporting_penalties_without_private_context(setup):
    staff, _key, _session, tournament_id, saved, match = (
        _published_match(setup)
    )
    created = staff.add_match_penalty(
        match["id"],
        saved["revision"],
        competitor_id=match["a"],
        color="yellow",
        deduction=2,
        reason="private incident note",
    )
    assert created.status_code == 200, created.text
    staff_view = created.json()["penalties"][0]
    assert staff_view["reason"] == "private incident note"
    public = staff.client.get(
        f"/api/tournaments/{tournament_id}/brackets/longsword"
    ).json()["state"]["penalties"][0]
    assert public["color"] == "yellow"
    assert public["deduction"] == 2
    assert "reason" not in public
    assert "issued_by_user_id" not in public


def test_confirmed_match_penalty_change_recalculates_the_score(setup):
    staff, _key, session, _tournament_id, saved, match = (
        _published_match(setup)
    )
    confirmed = staff.record_result(
        match["id"],
        saved["revision"],
        exchanges=[
                {"side": item["side"], "kind": item["kind"]}
                for item in match["exchanges"]
            ],
        confirmed=True,
    )
    assert confirmed.status_code == 200, confirmed.text
    reopened = staff.reopen_match(match["id"], confirmed.json()["revision"])
    assert reopened.status_code == 200, reopened.text
    changed = staff.add_match_penalty(
        match["id"],
        reopened.json()["revision"],
        competitor_id=match["a"],
        color="yellow",
        deduction=1,
    )
    assert changed.status_code == 200, changed.text
    state = staff.read_bracket()["state"]
    scored = next(
        item for item in state["qualification"][0]["matches"] if item["id"] == match["id"]
    )
    assert scored["score_a"] == 7
    assert "review_state" not in state
    session.expire_all()
    assert session.scalar(select(func.count()).select_from(Penalty)) == 1


def test_penalty_model_rejects_invalid_color_deduction_pairs(setup):
    staff, _key, session, _tournament_id, _saved, match = (
        _published_match(setup)
    )
    with pytest.raises(IntegrityError), session.begin_nested():
        session.add(
            Penalty(
                competitor_id=match["a"],
                match_id=match["id"],
                color="yellow",
                deduction=0,
            )
        )
        session.flush()
    stored = session.get(Match, match["id"])
    assert stored.score_a == 8


@pytest.mark.parametrize(
    "color,deduction", [("white", None), ("yellow", 2), ("red", 2), ("black", None)]
)
def test_staff_can_edit_and_clear_private_context_without_changing_card(
    setup, color, deduction
):
    staff, _key, session, _tid, saved, match = _published_match(setup)
    body = {
        "competitor_id": match["a"],
        "color": color,
        "deduction": deduction,
    }
    created = staff.add_match_penalty(match["id"], saved["revision"], **body)
    assert created.status_code == 200, created.text
    penalty = created.json()["penalties"][0]
    bracket = session.scalar(select(Bracket))
    bracket.completed = True
    session.commit()
    edited = staff.edit_penalty(
        penalty['id'],
        created.json()["revision"],
        reason="private note",
    )
    assert edited.status_code == 200, edited.text
    assert edited.json()["state"]["penalties"][0]["reason"] == "private note"
    assert edited.json()["state"]["completed"] is True
    cleared = staff.edit_penalty(penalty['id'], edited.json()["revision"], reason=None)
    assert cleared.status_code == 200, cleared.text
    assert cleared.json()["state"]["penalties"][0]["reason"] is None
