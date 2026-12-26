"""Black-card eligibility, later-phase invalidation and sibling isolation."""

import pytest

from tests.tournaments.brackets.services.test_store_persistence import (
    _add_competitors,
    _configure,
    bracket_setup as persistence_setup,
)
from tests.tournaments.registrations.services.test_tournament_registrations import _create_event, _headers
from tests.tournaments.brackets.match_start_helpers import start_match_through_action


@pytest.fixture(name="setup")
def progression_setup(monkeypatch, db_session):
    yield from persistence_setup.__wrapped__(monkeypatch, db_session)


def _open_discipline(setup, discipline="longsword", count=4, finals=True):
    client, key, session, _ = setup
    tournament_id = _create_event(client, key, competitor_capacity=count)
    _configure(
        session,
        tournament_id,
        finals_format="round_robin" if finals else "none",
        disciplines=[
            {
                "discipline": "longsword",
                "points": {"limbs": 1, "torso": 3, "head": 3},
                "match_time_limit_seconds": 180,
            },
            {
                "discipline": "sabre",
                "points": {"limbs": 1, "torso": 2, "head": 3},
                "match_time_limit_seconds": 180,
            },
        ],
    )
    session.commit()
    path = f"/api/staff/tournaments/{tournament_id}/brackets/{discipline}"
    headers = _headers(key, role="admin")
    revision = _add_competitors(client, path, headers, count)
    return client, session, tournament_id, path, headers, revision


def _post(client, path, headers, payload):
    response = client.post(path + "/actions", headers=headers, json=payload)
    assert response.status_code == 200, response.text
    return response.json()


def _generate_round(client, path, headers, revision, seed):
    generated = client.post(
        path + "/actions",
        headers=headers,
        json={"action": "generate_round", "revision": revision, "pairing_seed": seed},
    )
    if generated.status_code == 409:
        generated = client.post(
            path + "/actions",
            headers=headers,
            json={
                "action": "generate_round",
                "revision": revision,
                "pairing_seed": seed,
                "allow_rematches": True,
            },
        )
    assert generated.status_code == 200, generated.text
    return generated.json()


def _finish_round(client, path, headers, body, phase, round_number, winner_side="a"):
    published = _post(
        client,
        path,
        headers,
        {
            "action": "publish_round",
            "revision": body["revision"],
            "phase": phase,
            "round_number": round_number,
            "publication_authorized": True,
        },
    )
    revision = published["revision"]
    round_data = next(
        item for item in published["state"][phase] if item["number"] == round_number
    )
    for match in round_data["matches"]:
        if match["confirmed"]:
            continue
        started = _post(
            client,
            path,
            headers,
            {
                "action": "start_match",
                "revision": revision,
                "phase": phase,
                "round_number": round_number,
                "match_id": match["id"],
            },
        )
        revision = started["revision"]
        scored = _post(
            client,
            path,
            headers,
            {
                "action": "save_match",
                "revision": revision,
                "phase": phase,
                "round_number": round_number,
                "match_id": match["id"],
                "exchanges": [{"side": winner_side, "kind": "head"}],
                "time_expired": True,
                "confirmed": True,
            },
        )
        revision = scored["revision"]
    closed = _post(
        client,
        path,
        headers,
        {
            "action": "close_round",
            "revision": revision,
            "phase": phase,
            "round_number": round_number,
        },
    )
    return closed


def _complete_qualification(client, path, headers, revision, rounds=2):
    body = {"revision": revision}
    for number in range(1, rounds + 1):
        body = _generate_round(client, path, headers, body["revision"], f"qual-{number}")
        body = _finish_round(client, path, headers, body, "qualification", number)
    return body


def test_black_card_excludes_athlete_from_later_pairing_and_activation(setup):
    client, _session, _tournament_id, path, headers, revision = _open_discipline(setup)
    generated = _generate_round(client, path, headers, revision, "black-pair")
    published = _post(
        client,
        path,
        headers,
        {
            "action": "publish_round",
            "revision": generated["revision"],
            "phase": "qualification",
            "round_number": 1,
            "publication_authorized": True,
        },
    )
    match = published["state"]["qualification"][0]["matches"][0]
    started = _post(
        client,
        path,
        headers,
        {
            "action": "start_match",
            "revision": published["revision"],
            "phase": "qualification",
            "round_number": 1,
            "match_id": match["id"],
        },
    )
    black = client.post(
        path + "/penalties",
        headers=headers,
        json={
            "revision": started["revision"],
            "competitor_id": match["a"],
            "color": "black",
            "match_id": match["id"],
        },
    )
    assert black.status_code == 200, black.text
    athlete = next(
        person
        for person in black.json()["state"]["participants"]
        if person["id"] == match["a"]
    )
    assert athlete["disqualified"] is True
    blocked = client.post(
        path + "/actions",
        headers=headers,
        json={
            "action": "active",
            "revision": black.json()["revision"],
            "participant_id": match["a"],
            "active": True,
        },
    )
    assert blocked.status_code == 409


def test_black_card_in_one_discipline_leaves_the_other_discipline_unchanged(setup):
    client, session, tournament_id, path, headers, revision = _open_discipline(setup)
    sabre = f"/api/staff/tournaments/{tournament_id}/brackets/sabre"
    sabre_revision = _add_competitors(client, sabre, headers, 2)
    created = client.post(
        path + "/penalties",
        headers=headers,
        json={
            "revision": revision,
            "competitor_id": client.get(path, headers=headers).json()["state"][
                "participants"
            ][0]["id"],
            "color": "black",
        },
    )
    assert created.status_code == 200, created.text
    other = client.get(sabre, headers=headers).json()
    assert other["revision"] == sabre_revision
    assert all(not person.get("disqualified") for person in other["state"]["participants"])
    assert other["state"]["penalties"] == []


def test_published_future_match_receives_a_walkover_after_a_black_card(setup):
    client, _session, _tournament_id, path, headers, revision = _open_discipline(setup)
    body = _complete_qualification(client, path, headers, revision)
    finals = _post(
        client,
        path,
        headers,
        {"action": "generate_finals", "revision": body["revision"]},
    )
    published = _post(
        client,
        path,
        headers,
        {
            "action": "publish_round",
            "revision": finals["revision"],
            "phase": "finals",
            "round_number": 1,
            "publication_authorized": True,
        },
    )
    match = published["state"]["finals"][0]["matches"][0]
    black = client.post(
        path + "/penalties",
        headers=headers,
        json={
            "revision": published["revision"],
            "competitor_id": match["a"],
            "color": "black",
        },
    )
    assert black.status_code == 200, black.text
    walkover = next(
        item
        for item in black.json()["state"]["finals"][0]["matches"]
        if item["id"] == match["id"]
    )
    assert walkover["outcome"] == "a_walkover"
    assert walkover["confirmed"] is True
    standings = {row["id"]: row for row in black.json()["final_standings"]}
    assert standings[match["b"]]["units"] == 42
    deleted = client.request(
        "DELETE",
        path + f"/penalties/{black.json()['state']['penalties'][0]['id']}",
        headers=headers,
        json={"revision": black.json()["revision"]},
    )
    assert deleted.status_code == 200, deleted.text
    restored = next(
        item
        for item in deleted.json()["state"]["finals"][0]["matches"]
        if item["id"] == match["id"]
    )
    assert restored["outcome"] == "a_walkover"
    assert restored["confirmed"] is True


def test_black_card_keeps_a_started_match_instead_of_converting_it_to_a_walkover(setup):
    client, _session, _tournament_id, path, headers, revision = _open_discipline(setup)
    generated = _generate_round(client, path, headers, revision, "started-black")
    published = _post(
        client,
        path,
        headers,
        {
            "action": "publish_round",
            "revision": generated["revision"],
            "phase": "qualification",
            "round_number": 1,
            "publication_authorized": True,
        },
    )
    match = published["state"]["qualification"][0]["matches"][0]
    started = start_match_through_action(client, path, headers, published["revision"], match["id"])
    saved = _post(
        client,
        path,
        headers,
        {
            "action": "save_match",
            "revision": started["revision"],
            "phase": "qualification",
            "round_number": 1,
            "match_id": match["id"],
            "exchanges": [{"side": "a", "kind": "head"}],
        },
    )
    black = client.post(
        path + "/penalties",
        headers=headers,
        json={
            "revision": saved["revision"],
            "competitor_id": match["a"],
            "color": "black",
            "match_id": match["id"],
        },
    )
    assert black.status_code == 200, black.text
    started = next(
        item
        for item in black.json()["state"]["qualification"][0]["matches"]
        if item["id"] == match["id"]
    )
    assert started["outcome"] == "normal"
    assert started["confirmed"] is False
    assert started["exchanges"]
    assert started["score_a"] == 3


def test_later_final_stays_until_staff_invalidate_and_regenerate(setup):
    client, _session, _tournament_id, path, headers, revision = _open_discipline(setup)
    body = _complete_qualification(client, path, headers, revision)
    finals = _post(
        client,
        path,
        headers,
        {"action": "generate_finals", "revision": body["revision"]},
    )
    original_finalists = {
        competitor_id
        for round_data in finals["state"]["finals"]
        for match in round_data["matches"]
        for competitor_id in (match["a"], match["b"])
    }
    last_round = finals["state"]["qualification"][-1]
    last_match = last_round["matches"][0]
    reopened = _post(
        client,
        path,
        headers,
        {
            "action": "reopen_match",
            "revision": finals["revision"],
            "phase": "qualification",
            "round_number": last_round["number"],
            "match_id": last_match["id"],
        },
    )
    changed = client.post(
        path + "/penalties",
        headers=headers,
        json={
            "revision": reopened["revision"],
            "competitor_id": last_match["a"],
            "color": "red",
            "deduction": 3,
            "match_id": last_match["id"],
        },
    )
    assert changed.status_code == 200, changed.text
    remaining_finalists = {
        competitor_id
        for round_data in changed.json()["state"]["finals"]
        for match in round_data["matches"]
        for competitor_id in (match["a"], match["b"])
    }
    assert remaining_finalists == original_finalists
    blocked = client.post(
        path + "/actions",
        headers=headers,
        json={
            "action": "publish_results",
            "revision": changed.json()["revision"],
        },
    )
    assert blocked.status_code == 409
    invalidated = _post(
        client,
        path,
        headers,
        {
            "action": "invalidate_phase",
            "revision": changed.json()["revision"],
            "phase": "finals",
        },
    )
    assert invalidated["state"]["finals"] == []
    reconfirmed = _post(
        client,
        path,
        headers,
        {
            "action": "save_match",
            "revision": invalidated["revision"],
            "phase": "qualification",
            "round_number": last_round["number"],
            "match_id": last_match["id"],
            "exchanges": [
                {"side": item["side"], "kind": item["kind"]}
                for item in last_match["exchanges"]
            ],
            "time_expired": True,
            "confirmed": True,
        },
    )
    closed = _post(
        client,
        path,
        headers,
        {
            "action": "close_round",
            "revision": reconfirmed["revision"],
            "phase": "qualification",
            "round_number": last_round["number"],
        },
    )
    regenerated = _post(
        client,
        path,
        headers,
        {"action": "generate_finals", "revision": closed["revision"]},
    )
    assert len(regenerated["state"]["finals"]) == 3


def test_outside_qualification_red_does_not_change_final_points(setup):
    client, _session, _tournament_id, path, headers, revision = _open_discipline(setup)
    body = _complete_qualification(client, path, headers, revision)
    athlete_id = body["standings"][0]["id"]
    red = client.post(
        path + "/penalties",
        headers=headers,
        json={
            "revision": body["revision"],
            "competitor_id": athlete_id,
            "color": "red",
            "deduction": 2,
            "phase": "qualification",
        },
    )
    assert red.status_code == 200, red.text
    qualification = {row["id"]: row for row in red.json()["standings"]}
    assert qualification[athlete_id]["units"] == body["standings"][0]["units"] - 84
    finals = _post(
        client,
        path,
        headers,
        {"action": "generate_finals", "revision": red.json()["revision"]},
    )
    final_rows = {row["id"]: row for row in finals["final_standings"]}
    assert final_rows[athlete_id]["units"] == 0


def test_manual_competitors_have_no_tags(setup):
    client, _session, _tournament_id, path, headers, _revision = _open_discipline(setup)
    body = client.get(path, headers=headers).json()
    assert all(person.get("tags") == [] for person in body["state"]["participants"])
    assert body["tag_standings"] == {}
