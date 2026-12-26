"""Staff penalty CRUD, scoring effects, retries and penalty reasons."""

import pytest
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from app.tournaments.models import Bracket, Match, Penalty
from tests.tournaments.brackets.match_start_helpers import start_all_matches
from tests.tournaments.brackets.services.test_store_persistence import (
    _add_competitors,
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
    revision = _add_competitors(client, path, headers, 4)
    generated = client.post(
        path + "/actions",
        headers=headers,
        json={
            "action": "generate_round",
            "revision": revision,
            "pairing_seed": "penalty-api",
        },
    )
    assert generated.status_code == 200, generated.text
    published = client.post(
        path + "/actions",
        headers=headers,
        json={
            "action": "publish_round",
            "revision": generated.json()["revision"],
            "phase": "qualification",
            "round_number": 1,
            "publication_authorized": True,
        },
    )
    assert published.status_code == 200, published.text
    start_all_matches(session)
    match = published.json()["state"]["qualification"][0]["matches"][0]
    saved = client.post(
        path + "/actions",
        headers=headers,
        json={
            "action": "save_match",
            "revision": published.json()["revision"],
            "phase": "qualification",
            "round_number": 1,
            "match_id": match["id"],
            "exchanges": exchanges
            or [
                {"side": "a", "kind": "head"},
                {"side": "a", "kind": "head"},
                {"side": "a", "kind": "limbs"},
                {"side": "a", "kind": "limbs"},
            ],
            "time_expired": True,
        },
    )
    assert saved.status_code == 200, saved.text
    match = saved.json()["state"]["qualification"][0]["matches"][0]
    return client, key, session, tournament_id, path, headers, saved.json(), match


def test_three_yellow_penalties_persist_once_across_reload_and_stale_retry(setup):
    client, _key, session, _tournament_id, path, headers, saved, match = (
        _published_match(setup)
    )
    revision = saved["revision"]
    for _ in range(3):
        created = client.post(
            path + "/penalties",
            headers=headers,
            json={
                "revision": revision,
                "competitor_id": match["a"],
                "color": "yellow",
                "deduction": 3,
                "match_id": match["id"],
                "reason": "late kit check",
            },
        )
        assert created.status_code == 200, created.text
        revision = created.json()["revision"]
    stale = client.post(
        path + "/penalties",
        headers=headers,
        json={
            "revision": revision - 1,
            "competitor_id": match["a"],
            "color": "yellow",
            "deduction": 3,
            "match_id": match["id"],
        },
    )
    assert stale.status_code == 409
    session.expire_all()
    assert session.scalar(select(func.count()).select_from(Penalty)) == 3
    loaded = client.get(path, headers=headers).json()
    scored = next(
        item
        for item in loaded["state"]["qualification"][0]["matches"]
        if item["id"] == match["id"]
    )
    assert scored["score_a"] == -1
    assert len(loaded["state"]["penalties"]) == 3


def test_editing_and_deleting_a_yellow_recalculates_the_match_score(setup):
    client, _key, session, _tournament_id, path, headers, saved, match = (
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
    created = client.post(
        path + "/penalties",
        headers=headers,
        json={
            "revision": saved["revision"],
            "competitor_id": match["a"],
            "color": "yellow",
            "deduction": 3,
            "match_id": match["id"],
        },
    )
    assert created.status_code == 200, created.text
    penalty_id = created.json()["state"]["penalties"][0]["id"]
    edited = client.patch(
        path + f"/penalties/{penalty_id}",
        headers=headers,
        json={
            "revision": created.json()["revision"],
            "competitor_id": match["a"],
            "color": "yellow",
            "deduction": 1,
            "match_id": match["id"],
        },
    )
    assert edited.status_code == 200, edited.text
    scored = next(
        item
        for item in edited.json()["state"]["qualification"][0]["matches"]
        if item["id"] == match["id"]
    )
    assert scored["score_a"] == 5
    deleted = client.request(
        "DELETE",
        path + f"/penalties/{penalty_id}",
        headers=headers,
        json={"revision": edited.json()["revision"]},
    )
    assert deleted.status_code == 200, deleted.text
    restored = next(
        item
        for item in deleted.json()["state"]["qualification"][0]["matches"]
        if item["id"] == match["id"]
    )
    assert restored["score_a"] == 6
    missing = client.request(
        "DELETE",
        path + f"/penalties/{penalty_id}",
        headers=headers,
        json={"revision": deleted.json()["revision"]},
    )
    assert missing.status_code == 200, missing.text
    session.expire_all()
    assert session.scalar(select(func.count()).select_from(Penalty)) == 0


def test_invalid_deduction_wrong_athlete_and_non_admin_leave_penalties_unchanged(setup):
    client, key, session, tournament_id, path, headers, saved, match = _published_match(
        setup
    )
    invalid = client.post(
        path + "/penalties",
        headers=headers,
        json={
            "revision": saved["revision"],
            "competitor_id": match["a"],
            "color": "yellow",
            "deduction": 4,
            "match_id": match["id"],
        },
    )
    assert invalid.status_code == 409
    outsider = next(
        participant["id"]
        for participant in saved["state"]["participants"]
        if participant["id"] not in (match["a"], match["b"])
    )
    wrong = client.post(
        path + "/penalties",
        headers=headers,
        json={
            "revision": saved["revision"],
            "competitor_id": outsider,
            "color": "yellow",
            "deduction": 1,
            "match_id": match["id"],
        },
    )
    assert wrong.status_code == 409
    forbidden = client.post(
        path + "/penalties",
        headers=_headers(key, role="regular_user"),
        json={
            "revision": saved["revision"],
            "competitor_id": match["a"],
            "color": "yellow",
            "deduction": 1,
            "match_id": match["id"],
        },
    )
    assert forbidden.status_code == 403
    session.expire_all()
    assert session.scalar(select(func.count()).select_from(Penalty)) == 0
    public = client.get(
        f"/api/tournaments/{tournament_id}/brackets/longsword"
    ).json()
    assert "late kit check" not in str(public)


def test_audience_sees_sporting_penalties_without_private_context(setup):
    client, _key, _session, tournament_id, path, headers, saved, match = (
        _published_match(setup)
    )
    created = client.post(
        path + "/penalties",
        headers=headers,
        json={
            "revision": saved["revision"],
            "competitor_id": match["a"],
            "color": "yellow",
            "deduction": 2,
            "match_id": match["id"],
            "reason": "private incident note",
        },
    )
    assert created.status_code == 200, created.text
    staff = created.json()["state"]["penalties"][0]
    assert staff["reason"] == "private incident note"
    public = client.get(
        f"/api/tournaments/{tournament_id}/brackets/longsword"
    ).json()["state"]["penalties"][0]
    assert public["color"] == "yellow"
    assert public["deduction"] == 2
    assert "reason" not in public
    assert "issued_by_user_id" not in public


def test_confirmed_match_penalty_change_recalculates_the_score(setup):
    client, _key, session, _tournament_id, path, headers, saved, match = (
        _published_match(setup)
    )
    confirmed = client.post(
        path + "/actions",
        headers=headers,
        json={
            "action": "save_match",
            "revision": saved["revision"],
            "phase": "qualification",
            "round_number": 1,
            "match_id": match["id"],
            "exchanges": [
                {"side": item["side"], "kind": item["kind"]}
                for item in match["exchanges"]
            ],
            "time_expired": True,
            "confirmed": True,
        },
    )
    assert confirmed.status_code == 200, confirmed.text
    reopened = client.post(
        path + "/actions",
        headers=headers,
        json={
            "action": "reopen_match",
            "revision": confirmed.json()["revision"],
            "phase": "qualification",
            "round_number": 1,
            "match_id": match["id"],
        },
    )
    assert reopened.status_code == 200, reopened.text
    changed = client.post(
        path + "/penalties",
        headers=headers,
        json={
            "revision": reopened.json()["revision"],
            "competitor_id": match["a"],
            "color": "yellow",
            "deduction": 1,
            "match_id": match["id"],
        },
    )
    assert changed.status_code == 200, changed.text
    scored = next(
        item
        for item in changed.json()["state"]["qualification"][0]["matches"]
        if item["id"] == match["id"]
    )
    assert scored["score_a"] == 7
    assert "review_state" not in changed.json()["state"]
    session.expire_all()
    assert session.scalar(select(func.count()).select_from(Penalty)) == 1


def test_penalty_model_rejects_invalid_color_deduction_pairs(setup):
    _client, _key, session, _tournament_id, _path, _headers_unused, _saved, match = (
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
    "color,deduction", [("warning", None), ("yellow", 2), ("red", 2), ("black", None)]
)
def test_staff_can_edit_and_clear_private_context_without_changing_card(
    setup, color, deduction
):
    client, _key, session, _tid, path, headers, saved, match = _published_match(setup)
    body = {
        "competitor_id": match["a"],
        "match_id": match["id"],
        "color": color,
        "deduction": deduction,
    }
    created = client.post(
        path + "/penalties",
        headers=headers,
        json={**body, "revision": saved["revision"]},
    )
    assert created.status_code == 200, created.text
    penalty = created.json()["state"]["penalties"][0]
    bracket = session.scalar(select(Bracket))
    bracket.completed = True
    session.commit()
    edited = client.patch(
        path + f"/penalties/{penalty['id']}",
        headers=headers,
        json={
            **body,
            "revision": created.json()["revision"],
            "reason": "private note",
        },
    )
    assert edited.status_code == 200, edited.text
    assert edited.json()["state"]["penalties"][0]["reason"] == "private note"
    assert edited.json()["state"]["completed"] is True
    cleared = client.patch(
        path + f"/penalties/{penalty['id']}",
        headers=headers,
        json={**body, "revision": edited.json()["revision"], "reason": None},
    )
    assert cleared.status_code == 200, cleared.text
    assert cleared.json()["state"]["penalties"][0]["reason"] is None
