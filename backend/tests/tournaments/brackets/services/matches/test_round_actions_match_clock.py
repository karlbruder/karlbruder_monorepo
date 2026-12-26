from datetime import UTC, datetime

import pytest
from sqlalchemy import select

from app.tournaments.models import Bracket

from tests.tournaments.brackets.services.test_store_persistence import (
    _add_competitors,
    _configure,
    bracket_setup as persistence_setup,
)
from tests.tournaments.registrations.services.test_tournament_registrations import _create_event, _headers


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
    revision = _add_competitors(client, path, headers, 4)
    generated = client.post(path + "/actions", headers=headers, json={
        "action": "generate_round",
        "revision": revision,
        "pairing_seed": "match-clock",
    })
    assert generated.status_code == 200, generated.text
    body = generated.json()
    if publish:
        published = client.post(path + "/actions", headers=headers, json={
            "action": "publish_round",
            "revision": body["revision"],
            "phase": "qualification",
            "round_number": 1,
            "publication_authorized": True,
        })
        assert published.status_code == 200, published.text
        body = published.json()
    return client, path, headers, body


def _act(client, path, headers, revision, **payload):
    return client.post(path + "/actions", headers=headers, json={"revision": revision, **payload})


def _round_action(match_id, action, **payload):
    return {"action": action, "phase": "qualification", "round_number": 1, "match_id": match_id, **payload}


def _match(body):
    return body["state"]["qualification"][0]["matches"][0]


def test_start_records_the_first_time_and_a_repeat_keeps_it(setup):
    client, path, headers, body = _generated_round(setup)
    match = _match(body)
    started = _act(client, path, headers, body["revision"], **_round_action(match["id"], "start_match"))
    assert started.status_code == 200, started.text
    first = _match(started.json())["started_at"]
    assert first is not None
    repeated = _act(client, path, headers, started.json()["revision"], **_round_action(match["id"], "start_match"))
    assert repeated.status_code == 200, repeated.text
    assert _match(repeated.json())["started_at"] == first
    assert _match(repeated.json())["finished_at"] is None


def test_start_is_rejected_on_an_unpublished_round(setup):
    client, path, headers, body = _generated_round(setup, publish=False)
    match = _match(body)
    rejected = _act(client, path, headers, body["revision"], **_round_action(match["id"], "start_match"))
    assert rejected.status_code == 409
    assert rejected.json()["detail"] == "The round must be published and open."


def test_start_is_rejected_for_a_stale_revision(setup):
    client, path, headers, body = _generated_round(setup)
    match = _match(body)
    stale = _act(client, path, headers, body["revision"] - 1, **_round_action(match["id"], "start_match"))
    assert stale.status_code == 409
    assert stale.json()["detail"] == "The data changed. Refresh the page before trying again."


def test_start_by_a_non_admin_is_rejected_without_a_write(setup):
    client, path, headers, body = _generated_round(setup)
    match = _match(body)
    _, key, _, _ = setup
    regular = _headers(key, role="regular_user")
    rejected = _act(client, path, regular, body["revision"], **_round_action(match["id"], "start_match"))
    assert rejected.status_code == 403
    assert _match(client.get(path, headers=headers).json())["started_at"] is None


def test_scoring_without_a_start_is_rejected(setup):
    client, path, headers, body = _generated_round(setup)
    match = _match(body)
    rejected = _act(client, path, headers, body["revision"], **_round_action(
        match["id"], "save_match", exchanges=[{"side": "a", "kind": "head"}],
    ))
    assert rejected.status_code == 409
    assert rejected.json()["detail"] == "Start the match before scoring it."


def test_confirming_a_normal_result_without_a_start_is_rejected(setup):
    client, path, headers, body = _generated_round(setup)
    match = _match(body)
    rejected = _act(client, path, headers, body["revision"], **_round_action(
        match["id"], "save_match", exchanges=[], confirmed=True,
    ))
    assert rejected.status_code == 409
    assert rejected.json()["detail"] == "Start the match before scoring it."


def test_pre_fight_absence_confirms_without_a_start_and_records_a_finish(setup):
    client, path, headers, body = _generated_round(setup)
    match = _match(body)
    confirmed = _act(client, path, headers, body["revision"], **_round_action(
        match["id"], "save_match", exchanges=[], outcome="a_absent", confirmed=True,
    ))
    assert confirmed.status_code == 200, confirmed.text
    saved = _match(confirmed.json())
    assert saved["confirmed"] is True
    assert saved["started_at"] is None
    assert saved["finished_at"] is not None


def test_provisional_scores_do_not_set_a_finish(setup):
    client, path, headers, body = _generated_round(setup)
    match = _match(body)
    started = _act(client, path, headers, body["revision"], **_round_action(match["id"], "start_match"))
    saved = _act(client, path, headers, started.json()["revision"], **_round_action(
        match["id"], "save_match", exchanges=[{"side": "a", "kind": "head"}],
    ))
    assert saved.status_code == 200, saved.text
    assert _match(saved.json())["finished_at"] is None
    assert _match(saved.json())["started_at"] is not None


def test_confirmation_finishes_once_and_reopen_keeps_both_timestamps(setup):
    client, path, headers, body = _generated_round(setup)
    match = _match(body)
    started = _act(client, path, headers, body["revision"], **_round_action(match["id"], "start_match"))
    start_time = _match(started.json())["started_at"]
    confirmed = _act(client, path, headers, started.json()["revision"], **_round_action(
        match["id"], "save_match", exchanges=[{"side": "a", "kind": "head"}],
        confirmed=True,
    ))
    assert confirmed.status_code == 200, confirmed.text
    finish_time = _match(confirmed.json())["finished_at"]
    assert finish_time is not None
    reopened = _act(client, path, headers, confirmed.json()["revision"], **_round_action(match["id"], "reopen_match"))
    assert reopened.status_code == 200, reopened.text
    assert _match(reopened.json())["started_at"] == start_time
    assert _match(reopened.json())["finished_at"] == finish_time
    reconfirmed = _act(client, path, headers, reopened.json()["revision"], **_round_action(
        match["id"], "save_match", exchanges=[{"side": "a", "kind": "head"}],
        confirmed=True,
    ))
    assert reconfirmed.status_code == 200, reconfirmed.text
    assert _match(reconfirmed.json())["started_at"] == start_time
    assert _match(reconfirmed.json())["finished_at"] == finish_time


def test_match_card_needs_a_started_match(setup):
    client, path, headers, body = _generated_round(setup)
    match = _match(body)
    card = {"competitor_id": match["a"], "color": "white", "match_id": match["id"]}
    rejected = client.post(path + "/penalties", headers=headers, json={"revision": body["revision"], **card})
    assert rejected.status_code == 409
    assert rejected.json()["detail"] == "Start the match before recording a penalty."
    started = _act(client, path, headers, body["revision"], **_round_action(match["id"], "start_match"))
    accepted = client.post(path + "/penalties", headers=headers, json={"revision": started.json()["revision"], **card})
    assert accepted.status_code == 200, accepted.text


def test_outside_black_card_is_rejected_while_a_match_is_started(setup):
    client, path, headers, body = _generated_round(setup)
    match = _match(body)
    started = _act(client, path, headers, body["revision"], **_round_action(match["id"], "start_match"))
    rejected = client.post(path + "/penalties", headers=headers, json={
        "revision": started.json()["revision"], "competitor_id": match["a"], "color": "black",
    })
    assert rejected.status_code == 409
    assert rejected.json()["detail"] == "Record the black card in the athlete's match in progress."


def test_black_card_in_a_started_match_does_not_create_a_walkover(setup):
    client, path, headers, body = _generated_round(setup)
    match = _match(body)
    started = _act(client, path, headers, body["revision"], **_round_action(match["id"], "start_match"))
    carded = client.post(path + "/penalties", headers=headers, json={
        "revision": started.json()["revision"],
        "competitor_id": match["a"],
        "color": "black",
        "match_id": match["id"],
    })
    assert carded.status_code == 200, carded.text
    kept = _match(carded.json())
    assert kept["confirmed"] is False
    assert kept["outcome"] == "normal"
    assert kept["started_at"] is not None


def test_unrelated_saves_keep_both_clock_timestamps(setup):
    client, path, headers, body = _generated_round(setup)
    match = _match(body)
    started = _act(client, path, headers, body["revision"], **_round_action(match["id"], "start_match"))
    start_time = _match(started.json())["started_at"]
    saved = _act(client, path, headers, started.json()["revision"], **_round_action(
        match["id"], "video", video="",
    ))
    assert saved.status_code == 200, saved.text
    assert _match(saved.json())["started_at"] == start_time
    reloaded = client.get(path, headers=headers).json()
    assert _match(reloaded)["started_at"] == start_time


def _time(minute, second=0):
    return datetime(2027, 3, 1, 10, minute, second, tzinfo=UTC).isoformat()


def test_exchange_times_survive_an_unrelated_save(setup):
    client, path, headers, body = _generated_round(setup)
    match = _match(body)
    started = _act(client, path, headers, body["revision"], **_round_action(match["id"], "start_match"))
    saved = _act(client, path, headers, started.json()["revision"], **_round_action(
        match["id"], "save_match", exchanges=[{"side": "a", "kind": "head", "occurred_at": _time(1, 5)}],
    ))
    assert saved.status_code == 200, saved.text
    unrelated = _act(client, path, headers, saved.json()["revision"], **_round_action(match["id"], "video", video=""))
    assert unrelated.status_code == 200, unrelated.text
    exchange = _match(client.get(path, headers=headers).json())["exchanges"][0]
    assert datetime.fromisoformat(exchange["occurred_at"]) == datetime(2027, 3, 1, 10, 1, 5, tzinfo=UTC)


def test_exchange_times_out_of_order_or_before_start_are_accepted(setup):
    client, path, headers, body = _generated_round(setup)
    match = _match(body)
    started = _act(client, path, headers, body["revision"], **_round_action(match["id"], "start_match"))
    saved = _act(client, path, headers, started.json()["revision"], **_round_action(
        match["id"], "save_match",
        exchanges=[
            {"side": "a", "kind": "head", "occurred_at": _time(5)},
            {"side": "b", "kind": "limbs", "occurred_at": _time(0, 30)},
            {"side": "a", "kind": "limbs", "occurred_at": None},
        ],
    ))
    assert saved.status_code == 200, saved.text
    exchanges = _match(saved.json())["exchanges"]
    assert [item["number"] for item in exchanges] == [1, 2, 3]
    assert exchanges[1]["side"] == "b"


def test_naive_exchange_time_is_rejected(setup):
    client, path, headers, body = _generated_round(setup)
    match = _match(body)
    started = _act(client, path, headers, body["revision"], **_round_action(match["id"], "start_match"))
    rejected = _act(client, path, headers, started.json()["revision"], **_round_action(
        match["id"], "save_match", exchanges=[{"side": "a", "kind": "head", "occurred_at": "2027-03-01T10:01:00"}],
    ))
    assert rejected.status_code == 422


def _white_card(client, path, headers, revision, match, **extra):
    return client.post(path + "/penalties", headers=headers, json={
        "revision": revision, "competitor_id": match["a"], "color": "white", "match_id": match["id"], **extra,
    })


def test_card_keeps_its_time_when_an_edit_omits_the_field(setup):
    client, path, headers, body = _generated_round(setup)
    match = _match(body)
    started = _act(client, path, headers, body["revision"], **_round_action(match["id"], "start_match"))
    carded = _white_card(client, path, headers, started.json()["revision"], match, issued_at=_time(2, 10))
    assert carded.status_code == 200, carded.text
    penalty = carded.json()["state"]["penalties"][0]
    edited = client.patch(f"{path}/penalties/{penalty['id']}", headers=headers, json={
        "revision": carded.json()["revision"], "competitor_id": match["a"], "color": "white", "match_id": match["id"],
        "reason": "private note",
    })
    assert edited.status_code == 200, edited.text
    kept = edited.json()["state"]["penalties"][0]
    assert datetime.fromisoformat(kept["issued_at"]) == datetime(2027, 3, 1, 10, 2, 10, tzinfo=UTC)


def test_card_time_cannot_change_once_the_match_is_confirmed(setup):
    client, path, headers, body = _generated_round(setup)
    match = _match(body)
    started = _act(client, path, headers, body["revision"], **_round_action(match["id"], "start_match"))
    carded = _white_card(client, path, headers, started.json()["revision"], match, issued_at=_time(1))
    confirmed = _act(client, path, headers, carded.json()["revision"], **_round_action(
        match["id"], "save_match", exchanges=[{"side": "a", "kind": "head"}], confirmed=True,
    ))
    assert confirmed.status_code == 200, confirmed.text
    penalty = confirmed.json()["state"]["penalties"][0]
    changed = client.patch(f"{path}/penalties/{penalty['id']}", headers=headers, json={
        "revision": confirmed.json()["revision"], "competitor_id": match["a"], "color": "white", "match_id": match["id"],
        "issued_at": _time(3),
    })
    assert changed.status_code == 409
    assert changed.json()["detail"] == "The result is confirmed. Reopen the match before changing a penalty."


def test_public_bracket_shows_card_time_without_private_context(setup):
    client, path, headers, body = _generated_round(setup)
    match = _match(body)
    started = _act(client, path, headers, body["revision"], **_round_action(match["id"], "start_match"))
    carded = _white_card(
        client, path, headers, started.json()["revision"], match, issued_at=_time(2, 10), reason="private note",
    )
    assert carded.status_code == 200, carded.text
    public = client.get(path.replace("/api/staff", "/api"))
    assert public.status_code == 200, public.text
    penalty = public.json()["state"]["penalties"][0]
    assert datetime.fromisoformat(penalty["issued_at"]) == datetime(2027, 3, 1, 10, 2, 10, tzinfo=UTC)
    assert "reason" not in penalty
    assert "issued_by_user_id" not in penalty
    assert "private note" not in public.text


def _restart(client, path, headers, revision, match_id):
    return _act(client, path, headers, revision, **_round_action(match_id, "restart_match"))


def test_restart_clears_exchanges_cards_and_both_times(setup):
    client, path, headers, body = _generated_round(setup)
    match = _match(body)
    started = _act(client, path, headers, body["revision"], **_round_action(match["id"], "start_match"))
    carded = _white_card(client, path, headers, started.json()["revision"], match)
    assert carded.status_code == 200, carded.text
    confirmed = _act(client, path, headers, carded.json()["revision"], **_round_action(
        match["id"], "save_match", exchanges=[{"side": "a", "kind": "head"}], confirmed=True,
    ))
    assert confirmed.status_code == 200, confirmed.text
    reopened = _act(client, path, headers, confirmed.json()["revision"], **_round_action(match["id"], "reopen_match"))
    assert reopened.status_code == 200, reopened.text
    restarted = _restart(client, path, headers, reopened.json()["revision"], match["id"])
    assert restarted.status_code == 200, restarted.text
    stored = client.get(path, headers=headers).json()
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
    client, path, headers, body = _generated_round(setup)
    match = _match(body)
    started = _act(client, path, headers, body["revision"], **_round_action(match["id"], "start_match"))
    carded = client.post(path + "/penalties", headers=headers, json={
        "revision": started.json()["revision"], "competitor_id": match["a"], "color": "black", "match_id": match["id"],
    })
    assert carded.status_code == 200, carded.text
    restarted = _restart(client, path, headers, carded.json()["revision"], match["id"])
    assert restarted.status_code == 200, restarted.text
    restored = _match(restarted.json())
    assert restored["outcome"] == "normal"
    assert restored["confirmed"] is False
    assert restarted.json()["state"]["penalties"] == []


def test_restart_keeps_cards_in_other_matches(setup):
    client, path, headers, body = _generated_round(setup)
    first, second = body["state"]["qualification"][0]["matches"][:2]
    started = _act(client, path, headers, body["revision"], **_round_action(first["id"], "start_match"))
    started = _act(client, path, headers, started.json()["revision"], **_round_action(second["id"], "start_match"))
    carded = _white_card(client, path, headers, started.json()["revision"], first)
    carded = _white_card(client, path, headers, carded.json()["revision"], second)
    assert carded.status_code == 200, carded.text
    restarted = _restart(client, path, headers, carded.json()["revision"], first["id"])
    assert restarted.status_code == 200, restarted.text
    assert [penalty["match_id"] for penalty in restarted.json()["state"]["penalties"]] == [second["id"]]


def test_restart_is_allowed_after_results_are_published(setup):
    client, path, headers, body = _generated_round(setup)
    match = _match(body)
    started = _act(client, path, headers, body["revision"], **_round_action(match["id"], "start_match"))
    session = setup[2]
    for bracket in session.scalars(select(Bracket)):
        bracket.completed = True
    session.commit()
    restarted = _restart(client, path, headers, started.json()["revision"], match["id"])
    assert restarted.status_code == 200, restarted.text
    assert _match(restarted.json())["started_at"] is None


def test_restart_is_rejected_for_a_confirmed_match_until_reopened(setup):
    client, path, headers, body = _generated_round(setup)
    match = _match(body)
    started = _act(client, path, headers, body["revision"], **_round_action(match["id"], "start_match"))
    confirmed = _act(client, path, headers, started.json()["revision"], **_round_action(
        match["id"], "save_match", exchanges=[{"side": "a", "kind": "head"}], confirmed=True,
    ))
    assert confirmed.status_code == 200, confirmed.text
    rejected = _restart(client, path, headers, confirmed.json()["revision"], match["id"])
    assert rejected.status_code == 409
    assert rejected.json()["detail"] == "The result is confirmed. Reopen the match before restarting it."
    stored = _match(client.get(path, headers=headers).json())
    assert stored["confirmed"] is True
    assert stored["finished_at"] is not None


def test_restart_is_rejected_after_the_round_closes(setup):
    client, path, headers, body = _generated_round(setup)
    matches = body["state"]["qualification"][0]["matches"]
    revision = body["revision"]
    for item in matches:
        started = _act(client, path, headers, revision, **_round_action(item["id"], "start_match"))
        confirmed = _act(client, path, headers, started.json()["revision"], **_round_action(
            item["id"], "save_match", exchanges=[{"side": "a", "kind": "head"}], confirmed=True,
        ))
        assert confirmed.status_code == 200, confirmed.text
        revision = confirmed.json()["revision"]
    closed = _act(client, path, headers, revision, **_round_action(None, "close_round"))
    assert closed.status_code == 200, closed.text
    rejected = _restart(client, path, headers, closed.json()["revision"], matches[0]["id"])
    assert rejected.status_code == 409
    assert rejected.json()["detail"] == "The round must be published and open."


def test_restart_is_rejected_for_a_stale_revision(setup):
    client, path, headers, body = _generated_round(setup)
    match = _match(body)
    started = _act(client, path, headers, body["revision"], **_round_action(match["id"], "start_match"))
    stale = _restart(client, path, headers, started.json()["revision"] - 1, match["id"])
    assert stale.status_code == 409
    assert stale.json()["detail"] == "The data changed. Refresh the page before trying again."
    assert _match(client.get(path, headers=headers).json())["started_at"] is not None


def test_restart_by_a_non_admin_is_rejected_without_a_write(setup):
    client, path, headers, body = _generated_round(setup)
    match = _match(body)
    started = _act(client, path, headers, body["revision"], **_round_action(match["id"], "start_match"))
    _, key, _, _ = setup
    regular = _headers(key, role="regular_user")
    rejected = _restart(client, path, regular, started.json()["revision"], match["id"])
    assert rejected.status_code == 403
    assert _match(client.get(path, headers=headers).json())["started_at"] is not None


def test_scoring_after_a_restart_needs_a_new_start(setup):
    client, path, headers, body = _generated_round(setup)
    match = _match(body)
    started = _act(client, path, headers, body["revision"], **_round_action(match["id"], "start_match"))
    restarted = _restart(client, path, headers, started.json()["revision"], match["id"])
    assert restarted.status_code == 200, restarted.text
    rejected = _act(client, path, headers, restarted.json()["revision"], **_round_action(
        match["id"], "save_match", exchanges=[{"side": "a", "kind": "head"}],
    ))
    assert rejected.status_code == 409
    assert rejected.json()["detail"] == "Start the match before scoring it."


def test_card_edit_on_a_confirmed_match_needs_a_reopen_first(setup):
    client, path, headers, body = _generated_round(setup)
    match = _match(body)
    started = _act(client, path, headers, body["revision"], **_round_action(match["id"], "start_match"))
    card = {"competitor_id": match["a"], "color": "yellow", "deduction": 1, "match_id": match["id"]}
    carded = client.post(path + "/penalties", headers=headers, json={"revision": started.json()["revision"], **card})
    assert carded.status_code == 200, carded.text
    confirmed = _act(client, path, headers, carded.json()["revision"], **_round_action(
        match["id"], "save_match", exchanges=[{"side": "a", "kind": "head"}], confirmed=True,
    ))
    assert confirmed.status_code == 200, confirmed.text
    penalty_id = confirmed.json()["state"]["penalties"][0]["id"]
    edit = {**card, "deduction": 2}
    rejected = client.patch(path + f"/penalties/{penalty_id}", headers=headers, json={"revision": confirmed.json()["revision"], **edit})
    assert rejected.status_code == 409
    assert rejected.json()["detail"] == "The result is confirmed. Reopen the match before changing a penalty."
    reopened = _act(client, path, headers, confirmed.json()["revision"], **_round_action(match["id"], "reopen_match"))
    assert reopened.status_code == 200, reopened.text
    accepted = client.patch(path + f"/penalties/{penalty_id}", headers=headers, json={"revision": reopened.json()["revision"], **edit})
    assert accepted.status_code == 200, accepted.text
    assert accepted.json()["state"]["penalties"][0]["deduction"] == 2


def test_adding_or_deleting_a_penalty_on_a_confirmed_match_needs_a_reopen_first(setup):
    client, path, headers, body = _generated_round(setup)
    match = _match(body)
    started = _act(client, path, headers, body["revision"], **_round_action(match["id"], "start_match"))
    card = {"competitor_id": match["a"], "color": "yellow", "deduction": 1, "match_id": match["id"]}
    carded = client.post(path + "/penalties", headers=headers, json={"revision": started.json()["revision"], **card})
    assert carded.status_code == 200, carded.text
    confirmed = _act(client, path, headers, carded.json()["revision"], **_round_action(
        match["id"], "save_match", exchanges=[{"side": "a", "kind": "head"}], confirmed=True,
    ))
    assert confirmed.status_code == 200, confirmed.text
    detail = "The result is confirmed. Reopen the match before changing a penalty."
    added = client.post(path + "/penalties", headers=headers, json={"revision": confirmed.json()["revision"], **card})
    assert added.status_code == 409
    assert added.json()["detail"] == detail
    penalty_id = confirmed.json()["state"]["penalties"][0]["id"]
    removed = client.request(
        "DELETE", path + f"/penalties/{penalty_id}", headers=headers, json={"revision": confirmed.json()["revision"]},
    )
    assert removed.status_code == 409
    assert removed.json()["detail"] == detail
    reopened = _act(client, path, headers, confirmed.json()["revision"], **_round_action(match["id"], "reopen_match"))
    assert reopened.status_code == 200, reopened.text
    deleted = client.request(
        "DELETE", path + f"/penalties/{penalty_id}", headers=headers, json={"revision": reopened.json()["revision"]},
    )
    assert deleted.status_code == 200, deleted.text
    assert deleted.json()["state"]["penalties"] == []


def test_card_without_a_time_is_issued_now(setup):
    client, path, headers, body = _generated_round(setup)
    match = _match(body)
    started = _act(client, path, headers, body["revision"], **_round_action(match["id"], "start_match"))
    before = datetime.now(UTC)
    carded = _white_card(client, path, headers, started.json()["revision"], match)
    assert carded.status_code == 200, carded.text
    issued = datetime.fromisoformat(carded.json()["state"]["penalties"][0]["issued_at"])
    assert before <= issued <= datetime.now(UTC)


def test_reopened_absence_needs_a_restart_before_scoring_or_starting(setup):
    client, path, headers, body = _generated_round(setup)
    match = _match(body)
    confirmed = _act(client, path, headers, body["revision"], **_round_action(
        match["id"], "save_match", exchanges=[], outcome="a_absent", confirmed=True,
    ))
    reopened = _act(client, path, headers, confirmed.json()["revision"], **_round_action(match["id"], "reopen_match"))
    assert reopened.status_code == 200, reopened.text
    scored = _act(client, path, headers, reopened.json()["revision"], **_round_action(
        match["id"], "save_match", exchanges=[{"side": "a", "kind": "head"}], confirmed=True,
    ))
    assert scored.status_code == 409
    assert scored.json()["detail"] == "Start the match before scoring it."
    start = _act(client, path, headers, reopened.json()["revision"], **_round_action(match["id"], "start_match"))
    assert start.status_code == 409
    restarted = _restart(client, path, headers, reopened.json()["revision"], match["id"])
    assert restarted.status_code == 200, restarted.text
    assert _match(restarted.json())["finished_at"] is None
    started = _act(client, path, headers, restarted.json()["revision"], **_round_action(match["id"], "start_match"))
    assert started.status_code == 200, started.text


def test_match_can_be_started_again_after_a_restart_under_published_results(setup):
    client, path, headers, body = _generated_round(setup)
    match = _match(body)
    started = _act(client, path, headers, body["revision"], **_round_action(match["id"], "start_match"))
    session = setup[2]
    for bracket in session.scalars(select(Bracket)):
        bracket.completed = True
    session.commit()
    restarted = _restart(client, path, headers, started.json()["revision"], match["id"])
    again = _act(client, path, headers, restarted.json()["revision"], **_round_action(match["id"], "start_match"))
    assert again.status_code == 200, again.text
    assert _match(again.json())["started_at"] is not None


def test_card_cannot_be_created_on_a_reopened_absence(setup):
    client, path, headers, body = _generated_round(setup)
    match = _match(body)
    confirmed = _act(client, path, headers, body["revision"], **_round_action(
        match["id"], "save_match", exchanges=[], outcome="a_absent", confirmed=True,
    ))
    on_confirmed = _white_card(client, path, headers, confirmed.json()["revision"], match)
    assert on_confirmed.status_code == 409
    assert on_confirmed.json()["detail"] == "The result is confirmed. Reopen the match before changing a penalty."
    reopened = _act(client, path, headers, confirmed.json()["revision"], **_round_action(match["id"], "reopen_match"))
    rejected = _white_card(client, path, headers, reopened.json()["revision"], match)
    assert rejected.status_code == 409
    assert rejected.json()["detail"] == "Start the match before recording a penalty."


def test_clearing_a_card_time_is_rejected_and_keeps_the_time(setup):
    client, path, headers, body = _generated_round(setup)
    match = _match(body)
    started = _act(client, path, headers, body["revision"], **_round_action(match["id"], "start_match"))
    carded = _white_card(client, path, headers, started.json()["revision"], match, issued_at=_time(2, 10))
    penalty = carded.json()["state"]["penalties"][0]
    cleared = client.patch(f"{path}/penalties/{penalty['id']}", headers=headers, json={
        "revision": carded.json()["revision"], "competitor_id": match["a"], "color": "white", "match_id": match["id"],
        "issued_at": None,
    })
    assert cleared.status_code == 409
    assert cleared.json()["detail"] == "The penalty time cannot be cleared."
    current = client.get(path, headers=headers).json()["state"]["penalties"][0]
    assert datetime.fromisoformat(current["issued_at"]) == datetime(2027, 3, 1, 10, 2, 10, tzinfo=UTC)


def test_outside_match_card_time_can_be_corrected(setup):
    client, path, headers, body = _generated_round(setup)
    match = _match(body)
    created = client.post(path + "/penalties", headers=headers, json={
        "revision": body["revision"], "competitor_id": match["a"], "color": "red", "deduction": 1,
        "phase": "qualification", "issued_at": _time(2),
    })
    assert created.status_code == 200, created.text
    penalty = created.json()["state"]["penalties"][0]
    edited = client.patch(f"{path}/penalties/{penalty['id']}", headers=headers, json={
        "revision": created.json()["revision"], "competitor_id": match["a"], "color": "red", "deduction": 1,
        "phase": "qualification", "issued_at": _time(5),
    })
    assert edited.status_code == 200, edited.text
    updated = edited.json()["state"]["penalties"][0]
    assert datetime.fromisoformat(updated["issued_at"]) == datetime(2027, 3, 1, 10, 5, tzinfo=UTC)


def test_named_scoreless_outcomes_persist_and_confirm_at_the_exchange_limit(setup):
    """TC-016: Named zero-point outcomes persist and confirm at the published exchange limit."""
    client, path, headers, body = _generated_round(setup)
    match = _match(body)
    started = _act(client, path, headers, body["revision"], **_round_action(match["id"], "start_match"))
    assert started.status_code == 200, started.text
    kinds = ["double", "afterblow", "inconclusive", "ringout", "double", "afterblow", "ringout"]
    saved = _act(client, path, headers, started.json()["revision"], **_round_action(
        match["id"], "save_match", exchanges=[{"side": "none", "kind": kind} for kind in kinds], confirmed=True,
    ))
    assert saved.status_code == 200, saved.text
    reloaded = client.get(path, headers=headers)
    assert reloaded.status_code == 200, reloaded.text
    result = _match(reloaded.json())
    assert [entry["kind"] for entry in result["exchanges"]] == kinds
    assert all(entry["points"] == 0 for entry in result["exchanges"])
    assert (result["score_a"], result["score_b"], result["confirmed"]) == (0, 0, True)


def test_started_match_can_confirm_early_without_an_expiry_flag(setup):
    """TC-017: Staff can confirm a started fight below its exchange and time limits."""
    client, path, headers, body = _generated_round(setup)
    match = _match(body)
    started = _act(client, path, headers, body["revision"], **_round_action(match["id"], "start_match"))
    confirmed = _act(client, path, headers, started.json()["revision"], **_round_action(
        match["id"], "save_match", exchanges=[{"side": "a", "kind": "head"}], confirmed=True,
    ))
    assert confirmed.status_code == 200, confirmed.text
    saved = _match(confirmed.json())
    assert saved["confirmed"] is True
    assert saved["score_a"] == 3
    assert saved["finished_at"] is not None
    assert "time_expired" not in saved
