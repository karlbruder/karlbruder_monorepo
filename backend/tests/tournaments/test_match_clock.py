import pytest

from tests.tournaments.test_competition_persistence import (
    _add_competitors,
    _configure,
    competition_setup as persistence_setup,
)
from tests.tournaments.test_tournament_registrations import _create_event, _headers


@pytest.fixture(name="setup")
def match_clock_setup(monkeypatch, db_session):
    yield from persistence_setup.__wrapped__(monkeypatch, db_session)


def _generated_round(setup, *, publish=True):
    client, key, session, _ = setup
    tournament_id = _create_event(client, key, competitor_capacity=4)
    _configure(session, tournament_id)
    session.commit()
    path = f"/api/staff/tournaments/{tournament_id}/competition/longsword"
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
        match["id"], "save_match", exchanges=[{"side": "a", "kind": "head", "seconds": 10}],
    ))
    assert rejected.status_code == 409
    assert rejected.json()["detail"] == "Start the match before scoring it."


def test_confirming_a_normal_result_without_a_start_is_rejected(setup):
    client, path, headers, body = _generated_round(setup)
    match = _match(body)
    rejected = _act(client, path, headers, body["revision"], **_round_action(
        match["id"], "save_match", exchanges=[], time_expired=True, confirmed=True,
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


def test_provisional_scores_and_expiry_do_not_set_a_finish(setup):
    client, path, headers, body = _generated_round(setup)
    match = _match(body)
    started = _act(client, path, headers, body["revision"], **_round_action(match["id"], "start_match"))
    saved = _act(client, path, headers, started.json()["revision"], **_round_action(
        match["id"], "save_match", exchanges=[{"side": "a", "kind": "head", "seconds": 10}], time_expired=True,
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
        match["id"], "save_match", exchanges=[{"side": "a", "kind": "head", "seconds": 10}],
        time_expired=True, confirmed=True,
    ))
    assert confirmed.status_code == 200, confirmed.text
    finish_time = _match(confirmed.json())["finished_at"]
    assert finish_time is not None
    reopened = _act(client, path, headers, confirmed.json()["revision"], **_round_action(match["id"], "reopen_match"))
    assert reopened.status_code == 200, reopened.text
    assert _match(reopened.json())["started_at"] == start_time
    assert _match(reopened.json())["finished_at"] == finish_time
    reconfirmed = _act(client, path, headers, reopened.json()["revision"], **_round_action(
        match["id"], "save_match", exchanges=[{"side": "a", "kind": "head", "seconds": 10}],
        time_expired=True, confirmed=True,
    ))
    assert reconfirmed.status_code == 200, reconfirmed.text
    assert _match(reconfirmed.json())["started_at"] == start_time
    assert _match(reconfirmed.json())["finished_at"] == finish_time


def test_match_card_needs_a_started_match(setup):
    client, path, headers, body = _generated_round(setup)
    match = _match(body)
    card = {"competitor_id": match["a"], "color": "warning", "match_id": match["id"]}
    rejected = client.post(path + "/penalties", headers=headers, json={"revision": body["revision"], **card})
    assert rejected.status_code == 409
    assert rejected.json()["detail"] == "Start the match before recording a card."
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
