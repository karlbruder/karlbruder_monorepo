from datetime import UTC, datetime

import pytest
from sqlalchemy import select

from app.tournaments.models import Bracket

from tests.tournaments.brackets.services.test_store_persistence import (
    _configure,
    bracket_setup as persistence_setup,
)
from tests.tournaments.registrations.services.test_tournament_registrations import _create_event, _headers
from tests.tournaments.brackets.staff_client import StaffClient


@pytest.fixture(name="setup")
def match_clock_setup(monkeypatch, db_session):
    yield from persistence_setup.__wrapped__(monkeypatch, db_session)


def _generated_round(setup, *, publish=True):
    client, key, session, _ = setup
    tournament_id = _create_event(client, key, competitor_capacity=4)
    _configure(session, tournament_id)
    session.commit()
    path = f"/api/staff/tournaments/{tournament_id}/brackets/longsword"
    headers = _headers(key, role="admin")
    staff = StaffClient(client, path, headers)
    revision = staff.add_athletes(4)
    generated = staff.generate_round(revision, pairing_seed="match-clock")
    assert generated.status_code == 200, generated.text
    body = generated.json()
    if publish:
        published = staff.publish_round(
            staff.round_id(),
            body["revision"],
            publication_authorized=True,
        )
        assert published.status_code == 200, published.text
        body = published.json()
    return staff, body


def _match(body):
    return body["state"]["qualification"][0]["matches"][0]


def test_start_records_the_first_time_and_a_repeat_keeps_it(setup):
    staff, body = _generated_round(setup)
    match = _match(body)
    started = staff.start_match(match["id"], body["revision"])
    assert started.status_code == 200, started.text
    first = started.json()["match"]["started_at"]
    assert first is not None
    repeated = staff.start_match(match["id"], started.json()["revision"])
    assert repeated.status_code == 200, repeated.text
    assert repeated.json()["match"]["started_at"] == first
    assert repeated.json()["match"]["finished_at"] is None


def test_start_is_rejected_on_an_unpublished_round(setup):
    staff, body = _generated_round(setup, publish=False)
    match = _match(body)
    rejected = staff.start_match(match["id"], body["revision"])
    assert rejected.status_code == 409
    assert rejected.json()["detail"] == "The round must be published and open."


def test_start_is_rejected_for_a_stale_revision(setup):
    staff, body = _generated_round(setup)
    match = _match(body)
    stale = staff.start_match(match["id"], body["revision"] - 1)
    assert stale.status_code == 409
    assert stale.json()["detail"] == "The data changed. Refresh the page before trying again."


def test_start_by_a_non_admin_is_rejected_without_a_write(setup):
    staff, body = _generated_round(setup)
    match = _match(body)
    _, key, _, _ = setup
    regular = staff.as_user(_headers(key, role="regular_user"))
    rejected = regular.start_match(match["id"], body["revision"])
    assert rejected.status_code == 403
    assert _match(staff.read_bracket())["started_at"] is None


def test_scoring_without_a_start_is_rejected(setup):
    staff, body = _generated_round(setup)
    match = _match(body)
    rejected = staff.record_result(
        match["id"],
        body["revision"],
        exchanges=[{"side": "a", "kind": "head"}],
    )
    assert rejected.status_code == 409
    assert rejected.json()["detail"] == "Start the match before scoring it."


def test_confirming_a_normal_result_without_a_start_is_rejected(setup):
    staff, body = _generated_round(setup)
    match = _match(body)
    rejected = staff.record_result(match["id"], body["revision"], exchanges=[], confirmed=True)
    assert rejected.status_code == 409
    assert rejected.json()["detail"] == "Start the match before scoring it."


def test_pre_fight_absence_confirms_without_a_start_and_records_a_finish(setup):
    staff, body = _generated_round(setup)
    match = _match(body)
    confirmed = staff.record_result(
        match["id"],
        body["revision"],
        exchanges=[],
        outcome="a_absent",
        confirmed=True,
    )
    assert confirmed.status_code == 200, confirmed.text
    saved = confirmed.json()["match"]
    assert saved["confirmed"] is True
    assert saved["started_at"] is None
    assert saved["finished_at"] is not None


def test_provisional_scores_do_not_set_a_finish(setup):
    staff, body = _generated_round(setup)
    match = _match(body)
    started = staff.start_match(match["id"], body["revision"])
    saved = staff.record_result(
        match["id"],
        started.json()["revision"],
        exchanges=[{"side": "a", "kind": "head"}],
    )
    assert saved.status_code == 200, saved.text
    assert saved.json()["match"]["finished_at"] is None
    assert saved.json()["match"]["started_at"] is not None


def test_confirmation_finishes_once_and_reopen_keeps_both_timestamps(setup):
    staff, body = _generated_round(setup)
    match = _match(body)
    started = staff.start_match(match["id"], body["revision"])
    start_time = started.json()["match"]["started_at"]
    confirmed = staff.record_result(
        match["id"],
        started.json()["revision"],
        exchanges=[{"side": "a", "kind": "head"}],
        confirmed=True,
    )
    assert confirmed.status_code == 200, confirmed.text
    finish_time = confirmed.json()["match"]["finished_at"]
    assert finish_time is not None
    reopened = staff.reopen_match(match["id"], confirmed.json()["revision"])
    assert reopened.status_code == 200, reopened.text
    assert reopened.json()["match"]["started_at"] == start_time
    assert reopened.json()["match"]["finished_at"] == finish_time
    reconfirmed = staff.record_result(
        match["id"],
        reopened.json()["revision"],
        exchanges=[{"side": "a", "kind": "head"}],
        confirmed=True,
    )
    assert reconfirmed.status_code == 200, reconfirmed.text
    assert reconfirmed.json()["match"]["started_at"] == start_time
    assert reconfirmed.json()["match"]["finished_at"] == finish_time


def test_match_card_needs_a_started_match(setup):
    staff, body = _generated_round(setup)
    match = _match(body)
    card = {"competitor_id": match["a"], "color": "white"}
    rejected = staff.add_match_penalty(match["id"], body["revision"], **card)
    assert rejected.status_code == 409
    assert rejected.json()["detail"] == "Start the match before recording a penalty."
    started = staff.start_match(match["id"], body["revision"])
    accepted = staff.add_match_penalty(match["id"], started.json()["revision"], **card)
    assert accepted.status_code == 200, accepted.text


def test_outside_black_card_is_rejected_while_a_match_is_started(setup):
    staff, body = _generated_round(setup)
    match = _match(body)
    started = staff.start_match(match["id"], body["revision"])
    rejected = staff.add_outside_penalty(
        started.json()["revision"],
        competitor_id=match["a"],
        color="black",
    )
    assert rejected.status_code == 409
    assert rejected.json()["detail"] == "Record the black card in the athlete's match in progress."


def test_black_card_in_a_started_match_does_not_create_a_walkover(setup):
    staff, body = _generated_round(setup)
    match = _match(body)
    started = staff.start_match(match["id"], body["revision"])
    carded = staff.add_match_penalty(
        match["id"],
        started.json()["revision"],
        competitor_id=match["a"],
        color="black",
    )
    assert carded.status_code == 200, carded.text
    kept = carded.json()["match"]
    assert kept["confirmed"] is False
    assert kept["outcome"] == "normal"
    assert kept["started_at"] is not None


def test_unrelated_saves_keep_both_clock_timestamps(setup):
    staff, body = _generated_round(setup)
    match = _match(body)
    started = staff.start_match(match["id"], body["revision"])
    start_time = started.json()["match"]["started_at"]
    saved = staff.update_video(match["id"], started.json()["revision"], video="")
    assert saved.status_code == 200, saved.text
    assert saved.json()["match"]["started_at"] == start_time
    reloaded = staff.read_bracket()
    assert _match(reloaded)["started_at"] == start_time


def _time(minute, second=0):
    return datetime(2027, 3, 1, 10, minute, second, tzinfo=UTC).isoformat()


def test_exchange_times_survive_an_unrelated_save(setup):
    staff, body = _generated_round(setup)
    match = _match(body)
    started = staff.start_match(match["id"], body["revision"])
    saved = staff.record_result(
        match["id"],
        started.json()["revision"],
        exchanges=[{"side": "a", "kind": "head", "occurred_at": _time(1, 5)}],
    )
    assert saved.status_code == 200, saved.text
    unrelated = staff.update_video(match["id"], saved.json()["revision"], video="")
    assert unrelated.status_code == 200, unrelated.text
    exchange = _match(staff.read_bracket())["exchanges"][0]
    assert datetime.fromisoformat(exchange["occurred_at"]) == datetime(2027, 3, 1, 10, 1, 5, tzinfo=UTC)


def test_exchange_times_out_of_order_or_before_start_are_accepted(setup):
    staff, body = _generated_round(setup)
    match = _match(body)
    started = staff.start_match(match["id"], body["revision"])
    saved = staff.record_result(
        match["id"],
        started.json()["revision"],
        exchanges=[
            {"side": "a", "kind": "head", "occurred_at": _time(5)},
            {"side": "b", "kind": "limbs", "occurred_at": _time(0, 30)},
            {"side": "a", "kind": "limbs", "occurred_at": None},
        ],
    )
    assert saved.status_code == 200, saved.text
    exchanges = saved.json()["match"]["exchanges"]
    assert [item["number"] for item in exchanges] == [1, 2, 3]
    assert exchanges[1]["side"] == "b"


def test_naive_exchange_time_is_rejected(setup):
    staff, body = _generated_round(setup)
    match = _match(body)
    started = staff.start_match(match["id"], body["revision"])
    rejected = staff.record_result(
        match["id"],
        started.json()["revision"],
        exchanges=[{"side": "a", "kind": "head", "occurred_at": "2027-03-01T10:01:00"}],
    )
    assert rejected.status_code == 422


def _white_card(staff, revision, match, **extra):
    return staff.add_match_penalty(
        match["id"], revision, competitor_id=match["a"], color="white", **extra
    )


def test_card_keeps_its_time_when_an_edit_omits_the_field(setup):
    staff, body = _generated_round(setup)
    match = _match(body)
    started = staff.start_match(match["id"], body["revision"])
    carded = _white_card(staff, started.json()["revision"], match, issued_at=_time(2, 10))
    assert carded.status_code == 200, carded.text
    penalty = carded.json()["penalties"][0]
    edited = staff.edit_penalty(
        penalty['id'],
        carded.json()["revision"],
        reason="private note",
    )
    assert edited.status_code == 200, edited.text
    kept = edited.json()["state"]["penalties"][0]
    assert datetime.fromisoformat(kept["issued_at"]) == datetime(2027, 3, 1, 10, 2, 10, tzinfo=UTC)


def test_card_time_cannot_change_once_the_match_is_confirmed(setup):
    staff, body = _generated_round(setup)
    match = _match(body)
    started = staff.start_match(match["id"], body["revision"])
    carded = _white_card(staff, started.json()["revision"], match, issued_at=_time(1))
    confirmed = staff.record_result(
        match["id"],
        carded.json()["revision"],
        exchanges=[{"side": "a", "kind": "head"}],
        confirmed=True,
    )
    assert confirmed.status_code == 200, confirmed.text
    penalty = confirmed.json()["penalties"][0]
    changed = staff.edit_penalty(
        penalty['id'],
        confirmed.json()["revision"],
        issued_at=_time(3),
    )
    assert changed.status_code == 409
    assert changed.json()["detail"] == "The result is confirmed. Reopen the match before changing a penalty."


def test_public_bracket_shows_card_time_without_private_context(setup):
    staff, body = _generated_round(setup)
    match = _match(body)
    started = staff.start_match(match["id"], body["revision"])
    carded = _white_card(staff, started.json()["revision"], match, issued_at=_time(2, 10), reason="private note",
    )
    assert carded.status_code == 200, carded.text
    public = staff.client.get(staff.path.replace("/api/staff", "/api"))
    assert public.status_code == 200, public.text
    penalty = public.json()["state"]["penalties"][0]
    assert datetime.fromisoformat(penalty["issued_at"]) == datetime(2027, 3, 1, 10, 2, 10, tzinfo=UTC)
    assert "reason" not in penalty
    assert "issued_by_user_id" not in penalty
    assert "private note" not in public.text


def test_restart_clears_exchanges_cards_and_both_times(setup):
    staff, body = _generated_round(setup)
    match = _match(body)
    started = staff.start_match(match["id"], body["revision"])
    carded = _white_card(staff, started.json()["revision"], match)
    assert carded.status_code == 200, carded.text
    confirmed = staff.record_result(
        match["id"],
        carded.json()["revision"],
        exchanges=[{"side": "a", "kind": "head"}],
        confirmed=True,
    )
    assert confirmed.status_code == 200, confirmed.text
    reopened = staff.reopen_match(match["id"], confirmed.json()["revision"])
    assert reopened.status_code == 200, reopened.text
    restarted = staff.restart_match(match["id"], reopened.json()["revision"])
    assert restarted.status_code == 200, restarted.text
    stored = staff.read_bracket()
    cleared = _match(stored)
    assert cleared["exchanges"] == []
    assert (cleared["score_a"], cleared["score_b"]) == (0, 0)
    assert cleared["confirmed"] is False
    assert cleared["outcome"] == "normal"
    assert cleared["started_at"] is None
    assert cleared["finished_at"] is None
    assert "time_expired" not in cleared
    assert stored["state"]["penalties"] == []


def test_restart_removes_this_matches_black_card_without_a_walkover(setup):
    staff, body = _generated_round(setup)
    match = _match(body)
    started = staff.start_match(match["id"], body["revision"])
    carded = staff.add_match_penalty(
        match["id"],
        started.json()["revision"],
        competitor_id=match["a"],
        color="black",
    )
    assert carded.status_code == 200, carded.text
    restarted = staff.restart_match(match["id"], carded.json()["revision"])
    assert restarted.status_code == 200, restarted.text
    restored = restarted.json()["match"]
    assert restored["outcome"] == "normal"
    assert restored["confirmed"] is False
    assert restarted.json()["penalties"] == []


def test_restart_keeps_cards_in_other_matches(setup):
    staff, body = _generated_round(setup)
    first, second = body["state"]["qualification"][0]["matches"][:2]
    started = staff.start_match(first["id"], body["revision"])
    started = staff.start_match(second["id"], started.json()["revision"])
    carded = _white_card(staff, started.json()["revision"], first)
    carded = _white_card(staff, carded.json()["revision"], second)
    assert carded.status_code == 200, carded.text
    restarted = staff.restart_match(first["id"], carded.json()["revision"])
    assert restarted.status_code == 200, restarted.text
    assert restarted.json()["penalties"] == []
    kept = staff.read_bracket()["state"]["penalties"]
    assert [penalty["match_id"] for penalty in kept] == [second["id"]]


def test_restart_is_allowed_after_results_are_published(setup):
    staff, body = _generated_round(setup)
    match = _match(body)
    started = staff.start_match(match["id"], body["revision"])
    session = setup[2]
    for bracket in session.scalars(select(Bracket)):
        bracket.completed = True
    session.commit()
    restarted = staff.restart_match(match["id"], started.json()["revision"])
    assert restarted.status_code == 200, restarted.text
    assert restarted.json()["match"]["started_at"] is None


def test_restart_is_rejected_for_a_confirmed_match_until_reopened(setup):
    staff, body = _generated_round(setup)
    match = _match(body)
    started = staff.start_match(match["id"], body["revision"])
    confirmed = staff.record_result(
        match["id"],
        started.json()["revision"],
        exchanges=[{"side": "a", "kind": "head"}],
        confirmed=True,
    )
    assert confirmed.status_code == 200, confirmed.text
    rejected = staff.restart_match(match["id"], confirmed.json()["revision"])
    assert rejected.status_code == 409
    assert rejected.json()["detail"] == "The result is confirmed. Reopen the match before restarting it."
    stored = _match(staff.read_bracket())
    assert stored["confirmed"] is True
    assert stored["finished_at"] is not None


def test_restart_is_rejected_after_the_round_closes(setup):
    staff, body = _generated_round(setup)
    matches = body["state"]["qualification"][0]["matches"]
    revision = body["revision"]
    for item in matches:
        started = staff.start_match(item["id"], revision)
        confirmed = staff.record_result(
            item["id"],
            started.json()["revision"],
            exchanges=[{"side": "a", "kind": "head"}],
            confirmed=True,
        )
        assert confirmed.status_code == 200, confirmed.text
        revision = confirmed.json()["revision"]
    closed = staff.close_round(staff.round_id(), revision)
    assert closed.status_code == 200, closed.text
    rejected = staff.restart_match(matches[0]["id"], closed.json()["revision"])
    assert rejected.status_code == 409
    assert rejected.json()["detail"] == "The round must be published and open."


def test_restart_is_rejected_for_a_stale_revision(setup):
    staff, body = _generated_round(setup)
    match = _match(body)
    started = staff.start_match(match["id"], body["revision"])
    stale = staff.restart_match(match["id"], started.json()["revision"] - 1)
    assert stale.status_code == 409
    assert stale.json()["detail"] == "The data changed. Refresh the page before trying again."
    assert _match(staff.read_bracket())["started_at"] is not None


def test_restart_by_a_non_admin_is_rejected_without_a_write(setup):
    staff, body = _generated_round(setup)
    match = _match(body)
    started = staff.start_match(match["id"], body["revision"])
    _, key, _, _ = setup
    regular = staff.as_user(_headers(key, role="regular_user"))
    rejected = regular.restart_match(match["id"], started.json()["revision"])
    assert rejected.status_code == 403
    assert _match(staff.read_bracket())["started_at"] is not None


def test_scoring_after_a_restart_needs_a_new_start(setup):
    staff, body = _generated_round(setup)
    match = _match(body)
    started = staff.start_match(match["id"], body["revision"])
    restarted = staff.restart_match(match["id"], started.json()["revision"])
    assert restarted.status_code == 200, restarted.text
    rejected = staff.record_result(
        match["id"],
        restarted.json()["revision"],
        exchanges=[{"side": "a", "kind": "head"}],
    )
    assert rejected.status_code == 409
    assert rejected.json()["detail"] == "Start the match before scoring it."


def test_card_edit_on_a_confirmed_match_needs_a_reopen_first(setup):
    staff, body = _generated_round(setup)
    match = _match(body)
    started = staff.start_match(match["id"], body["revision"])
    card = {"competitor_id": match["a"], "color": "yellow", "deduction": 1}
    carded = staff.add_match_penalty(match["id"], started.json()["revision"], **card)
    assert carded.status_code == 200, carded.text
    confirmed = staff.record_result(
        match["id"],
        carded.json()["revision"],
        exchanges=[{"side": "a", "kind": "head"}],
        confirmed=True,
    )
    assert confirmed.status_code == 200, confirmed.text
    penalty_id = confirmed.json()["penalties"][0]["id"]
    edit = {"deduction": 2}
    rejected = staff.edit_penalty(penalty_id, confirmed.json()["revision"], **edit)
    assert rejected.status_code == 409
    assert rejected.json()["detail"] == "The result is confirmed. Reopen the match before changing a penalty."
    reopened = staff.reopen_match(match["id"], confirmed.json()["revision"])
    assert reopened.status_code == 200, reopened.text
    accepted = staff.edit_penalty(penalty_id, reopened.json()["revision"], **edit)
    assert accepted.status_code == 200, accepted.text
    assert accepted.json()["state"]["penalties"][0]["deduction"] == 2


def test_adding_or_deleting_a_penalty_on_a_confirmed_match_needs_a_reopen_first(setup):
    staff, body = _generated_round(setup)
    match = _match(body)
    started = staff.start_match(match["id"], body["revision"])
    card = {"competitor_id": match["a"], "color": "yellow", "deduction": 1}
    carded = staff.add_match_penalty(match["id"], started.json()["revision"], **card)
    assert carded.status_code == 200, carded.text
    confirmed = staff.record_result(
        match["id"],
        carded.json()["revision"],
        exchanges=[{"side": "a", "kind": "head"}],
        confirmed=True,
    )
    assert confirmed.status_code == 200, confirmed.text
    detail = "The result is confirmed. Reopen the match before changing a penalty."
    added = staff.add_match_penalty(match["id"], confirmed.json()["revision"], **card)
    assert added.status_code == 409
    assert added.json()["detail"] == detail
    penalty_id = confirmed.json()["penalties"][0]["id"]
    removed = staff.delete_penalty(penalty_id, confirmed.json()["revision"])
    assert removed.status_code == 409
    assert removed.json()["detail"] == detail
    reopened = staff.reopen_match(match["id"], confirmed.json()["revision"])
    assert reopened.status_code == 200, reopened.text
    deleted = staff.delete_penalty(penalty_id, reopened.json()["revision"])
    assert deleted.status_code == 200, deleted.text
    assert deleted.json()["state"]["penalties"] == []


def test_card_without_a_time_is_issued_now(setup):
    staff, body = _generated_round(setup)
    match = _match(body)
    started = staff.start_match(match["id"], body["revision"])
    before = datetime.now(UTC)
    carded = _white_card(staff, started.json()["revision"], match)
    assert carded.status_code == 200, carded.text
    issued = datetime.fromisoformat(carded.json()["penalties"][0]["issued_at"])
    assert before <= issued <= datetime.now(UTC)


def test_reopened_absence_needs_a_restart_before_scoring_or_starting(setup):
    staff, body = _generated_round(setup)
    match = _match(body)
    confirmed = staff.record_result(
        match["id"],
        body["revision"],
        exchanges=[],
        outcome="a_absent",
        confirmed=True,
    )
    reopened = staff.reopen_match(match["id"], confirmed.json()["revision"])
    assert reopened.status_code == 200, reopened.text
    scored = staff.record_result(
        match["id"],
        reopened.json()["revision"],
        exchanges=[{"side": "a", "kind": "head"}],
        confirmed=True,
    )
    assert scored.status_code == 409
    assert scored.json()["detail"] == "Start the match before scoring it."
    start = staff.start_match(match["id"], reopened.json()["revision"])
    assert start.status_code == 409
    restarted = staff.restart_match(match["id"], reopened.json()["revision"])
    assert restarted.status_code == 200, restarted.text
    assert restarted.json()["match"]["finished_at"] is None
    started = staff.start_match(match["id"], restarted.json()["revision"])
    assert started.status_code == 200, started.text


def test_match_can_be_started_again_after_a_restart_under_published_results(setup):
    staff, body = _generated_round(setup)
    match = _match(body)
    started = staff.start_match(match["id"], body["revision"])
    session = setup[2]
    for bracket in session.scalars(select(Bracket)):
        bracket.completed = True
    session.commit()
    restarted = staff.restart_match(match["id"], started.json()["revision"])
    again = staff.start_match(match["id"], restarted.json()["revision"])
    assert again.status_code == 200, again.text
    assert again.json()["match"]["started_at"] is not None


def test_card_cannot_be_created_on_a_reopened_absence(setup):
    staff, body = _generated_round(setup)
    match = _match(body)
    confirmed = staff.record_result(
        match["id"],
        body["revision"],
        exchanges=[],
        outcome="a_absent",
        confirmed=True,
    )
    on_confirmed = _white_card(staff, confirmed.json()["revision"], match)
    assert on_confirmed.status_code == 409
    assert on_confirmed.json()["detail"] == "The result is confirmed. Reopen the match before changing a penalty."
    reopened = staff.reopen_match(match["id"], confirmed.json()["revision"])
    rejected = _white_card(staff, reopened.json()["revision"], match)
    assert rejected.status_code == 409
    assert rejected.json()["detail"] == "Start the match before recording a penalty."


def test_clearing_a_card_time_is_rejected_and_keeps_the_time(setup):
    staff, body = _generated_round(setup)
    match = _match(body)
    started = staff.start_match(match["id"], body["revision"])
    carded = _white_card(staff, started.json()["revision"], match, issued_at=_time(2, 10))
    penalty = carded.json()["penalties"][0]
    cleared = staff.edit_penalty(penalty['id'], carded.json()["revision"], issued_at=None)
    assert cleared.status_code == 422
    assert cleared.json()["detail"] == "The penalty time cannot be cleared."
    current = staff.read_bracket()["state"]["penalties"][0]
    assert datetime.fromisoformat(current["issued_at"]) == datetime(2027, 3, 1, 10, 2, 10, tzinfo=UTC)


def test_outside_match_card_time_can_be_corrected(setup):
    staff, body = _generated_round(setup)
    match = _match(body)
    created = staff.add_outside_penalty(
        body["revision"],
        competitor_id=match["a"],
        color="red",
        deduction=1,
        phase="qualification",
        issued_at=_time(2),
    )
    assert created.status_code == 200, created.text
    penalty = created.json()["state"]["penalties"][0]
    edited = staff.edit_penalty(
        penalty['id'],
        created.json()["revision"],
        issued_at=_time(5),
    )
    assert edited.status_code == 200, edited.text
    updated = edited.json()["state"]["penalties"][0]
    assert datetime.fromisoformat(updated["issued_at"]) == datetime(2027, 3, 1, 10, 5, tzinfo=UTC)


def test_named_scoreless_outcomes_persist_and_confirm_at_the_exchange_limit(setup):
    """TC-016: Named zero-point outcomes persist and confirm at the published exchange limit."""
    staff, body = _generated_round(setup)
    match = _match(body)
    started = staff.start_match(match["id"], body["revision"])
    assert started.status_code == 200, started.text
    kinds = ["double", "afterblow", "inconclusive", "ringout", "double", "afterblow", "ringout"]
    saved = staff.record_result(
        match["id"],
        started.json()["revision"],
        exchanges=[{"side": "none", "kind": kind} for kind in kinds],
        confirmed=True,
    )
    assert saved.status_code == 200, saved.text
    result = _match(staff.read_bracket())
    assert [entry["kind"] for entry in result["exchanges"]] == kinds
    assert all(entry["points"] == 0 for entry in result["exchanges"])
    assert (result["score_a"], result["score_b"], result["confirmed"]) == (0, 0, True)


def test_started_match_can_confirm_early_without_an_expiry_flag(setup):
    """TC-017: Staff can confirm a started fight below its exchange and time limits."""
    staff, body = _generated_round(setup)
    match = _match(body)
    started = staff.start_match(match["id"], body["revision"])
    confirmed = staff.record_result(
        match["id"],
        started.json()["revision"],
        exchanges=[{"side": "a", "kind": "head"}],
        confirmed=True,
    )
    assert confirmed.status_code == 200, confirmed.text
    saved = confirmed.json()["match"]
    assert saved["confirmed"] is True
    assert saved["score_a"] == 3
    assert saved["finished_at"] is not None
    assert "time_expired" not in saved
