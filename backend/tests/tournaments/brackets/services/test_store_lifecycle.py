"""Lifecycle rules that the relational bracket store must keep."""

import pytest
from sqlalchemy import func, select

from app.tournaments.models import Bracket, Competitor, Tournament
from app.tournaments.configuration.services.bracket_settings import replace_bracket_settings
from tests.tournaments.brackets.match_start_helpers import start_match_through_action
from tests.tournaments.registrations.services.test_tournament_registrations import (
    _create_event,
    _event,
    _headers,
    setup as registration_setup,
)


@pytest.fixture(name="setup")
def bracket_setup(monkeypatch, db_session):
    yield from registration_setup.__wrapped__(monkeypatch, db_session)


def _configure(session, tournament_id, **overrides):
    settings = {
        "qualification_format": "swiss",
        "finals_format": "round_robin",
        "disciplines": [{
            "discipline": "longsword",
            "points": {"limbs": 1, "torso": 3, "head": 3},
            "match_time_limit_seconds": 180,
        }],
        **overrides,
    }
    replace_bracket_settings(session, session.get(Tournament, tournament_id), settings)
    session.flush()
    return settings


def _add_competitors(client, path, headers, count, start_revision=0):
    revision = start_revision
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


def _generate_round(client, path, headers, revision, seed):
    generated = client.post(path + "/actions", headers=headers, json={
        "action": "generate_round",
        "revision": revision,
        "pairing_seed": seed,
    })
    if generated.status_code == 409 and generated.json().get("detail", {}).get("code") == "PAIRING_AUTHORIZATION_REQUIRED":
        generated = client.post(path + "/actions", headers=headers, json={
            "action": "generate_round",
            "revision": revision,
            "pairing_seed": seed,
            "allow_rematches": True,
        })
    assert generated.status_code == 200, generated.text
    return generated.json()


def test_removing_a_started_discipline_keeps_the_bracket(setup):
    client, key, session, _ = setup
    tournament_id = _create_event(client, key, competitor_capacity=8)
    _configure(session, tournament_id, disciplines=[
        {"discipline": "longsword", "points": {"limbs": 1, "torso": 3, "head": 3}},
        {"discipline": "sabre", "points": {"limbs": 1, "torso": 2, "head": 3}},
    ])
    session.commit()
    path = f"/api/staff/tournaments/{tournament_id}/brackets/longsword"
    headers = _headers(key, role="admin")
    added = client.post(path + "/actions", headers=headers, json={
        "action": "add", "revision": 0, "name": "Ana", "club": "School",
    })
    assert added.status_code == 200, added.text
    rejected = client.put(
        f"/api/staff/tournaments/{tournament_id}",
        headers=headers,
        json=_event(bracket_settings={
            "qualification_format": "swiss",
            "finals_format": "round_robin",
            "disciplines": [{"discipline": "sabre", "points": {"limbs": 1, "torso": 2, "head": 3}}],
        }),
    )
    assert rejected.status_code == 409, rejected.text
    session.expire_all()
    assert session.scalar(select(func.count()).select_from(Bracket)) == 1
    assert session.scalar(select(func.count()).select_from(Competitor)) == 1


def test_late_competitor_stays_off_the_public_roster_until_a_published_round(setup):
    client, key, session, _ = setup
    tournament_id = _create_event(client, key, competitor_capacity=8)
    _configure(session, tournament_id)
    session.commit()
    path = f"/api/staff/tournaments/{tournament_id}/brackets/longsword"
    headers = _headers(key, role="admin")
    revision = _add_competitors(client, path, headers, 4)
    generated = _generate_round(client, path, headers, revision, "late-public")
    match_id = generated["state"]["qualification"][0]["matches"][0]["id"]
    public_lookup = f"/api/tournaments/{tournament_id}/matches/{match_id}"
    staff_lookup = f"/api/staff/tournaments/{tournament_id}/matches/{match_id}"
    assert client.get(public_lookup).status_code == 404
    assert client.get(staff_lookup, headers=headers).json()["match"]["id"] == match_id
    assert client.get(staff_lookup).status_code in (401, 403)
    assert client.get(f"/api/tournaments/{tournament_id + 100000}/matches/{match_id}").status_code == 404
    published = client.post(path + "/actions", headers=headers, json={
        "action": "publish_round",
        "revision": generated["revision"],
        "phase": "qualification",
        "round_number": 1,
        "publication_authorized": True,
    })
    assert published.status_code == 200, published.text
    assert client.get(public_lookup).json()["match"]["id"] == match_id
    added = client.post(path + "/actions", headers=headers, json={
        "action": "add",
        "revision": published.json()["revision"],
        "name": "Late Athlete",
        "club": "Late Club",
    })
    assert added.status_code == 200, added.text
    public = client.get(f"/api/tournaments/{tournament_id}/brackets/longsword").json()
    public_names = [person["name"] for person in public["state"]["participants"]]
    assert "Late Athlete" not in public_names
    assert len(public_names) == 4


def test_published_round_keeps_scoring_and_duration_after_settings_change(setup):
    client, key, session, _ = setup
    tournament_id = _create_event(client, key, competitor_capacity=8)
    _configure(session, tournament_id)
    session.commit()
    path = f"/api/staff/tournaments/{tournament_id}/brackets/longsword"
    headers = _headers(key, role="admin")
    revision = _add_competitors(client, path, headers, 4)
    generated = _generate_round(client, path, headers, revision, "snapshot")
    published = client.post(path + "/actions", headers=headers, json={
        "action": "publish_round",
        "revision": generated["revision"],
        "phase": "qualification",
        "round_number": 1,
        "publication_authorized": True,
    })
    assert published.status_code == 200, published.text
    match = published.json()["state"]["qualification"][0]["matches"][0]
    started = start_match_through_action(client, path, headers, published.json()["revision"], match["id"])
    _configure(session, tournament_id, disciplines=[{
        "discipline": "longsword",
        "points": {"limbs": 1, "torso": 2, "head": 1},
        "match_time_limit_seconds": 120,
    }])
    session.commit()
    saved = client.post(path + "/actions", headers=headers, json={
        "action": "save_match",
        "revision": started["revision"],
        "phase": "qualification",
        "round_number": 1,
        "match_id": match["id"],
        "exchanges": [{"side": "a", "kind": "head"}],
    })
    assert saved.status_code == 200, saved.text
    scored = saved.json()["state"]["qualification"][0]
    assert scored["points"] == {"limbs": 1, "torso": 3, "head": 3}
    assert scored["match_time_limit_seconds"] == 180
    assert scored["matches"][0]["score_a"] == 3


def test_qualification_only_results_use_qualification_standings(setup):
    client, key, session, _ = setup
    tournament_id = _create_event(client, key, competitor_capacity=2)
    _configure(session, tournament_id, finals_format="none")
    session.commit()
    path = f"/api/staff/tournaments/{tournament_id}/brackets/longsword"
    headers = _headers(key, role="admin")
    revision = _add_competitors(client, path, headers, 2)
    generated = _generate_round(client, path, headers, revision, "qualification-only")
    published = client.post(path + "/actions", headers=headers, json={
        "action": "publish_round",
        "revision": generated["revision"],
        "phase": "qualification",
        "round_number": 1,
        "publication_authorized": True,
    })
    assert published.status_code == 200, published.text
    match = published.json()["state"]["qualification"][0]["matches"][0]
    started = start_match_through_action(client, path, headers, published.json()["revision"], match["id"])
    scored = client.post(path + "/actions", headers=headers, json={
        "action": "save_match",
        "revision": started["revision"],
        "phase": "qualification",
        "round_number": 1,
        "match_id": match["id"],
        "exchanges": [{"side": "a", "kind": "head"}],
        "confirmed": True,
    })
    assert scored.status_code == 200, scored.text
    closed = client.post(path + "/actions", headers=headers, json={
        "action": "close_round",
        "revision": scored.json()["revision"],
        "phase": "qualification",
        "round_number": 1,
    })
    assert closed.status_code == 200, closed.text
    finished = client.post(path + "/actions", headers=headers, json={
        "action": "publish_results",
        "revision": closed.json()["revision"],
    })
    assert finished.status_code == 200, finished.text
    body = finished.json()
    assert body["state"]["completed"] is True
    assert body["final_standings"]
    assert {row["name"] for row in body["final_standings"]} == {"Athlete 0", "Athlete 1"}


def test_qualification_only_publication_keeps_withdrawn_competitors_readable(setup):
    client, key, session, _ = setup
    tournament_id = _create_event(client, key, competitor_capacity=2)
    _configure(session, tournament_id, finals_format="none")
    session.commit()
    path = f"/api/staff/tournaments/{tournament_id}/brackets/longsword"
    headers = _headers(key, role="admin")
    revision = _add_competitors(client, path, headers, 2)
    generated = _generate_round(client, path, headers, revision, "withdrawn-results")
    published = client.post(path + "/actions", headers=headers, json={
        "action": "publish_round",
        "revision": generated["revision"],
        "phase": "qualification",
        "round_number": 1,
        "publication_authorized": True,
    })
    assert published.status_code == 200, published.text
    match = published.json()["state"]["qualification"][0]["matches"][0]
    started = start_match_through_action(client, path, headers, published.json()["revision"], match["id"])
    scored = client.post(path + "/actions", headers=headers, json={
        "action": "save_match",
        "revision": started["revision"],
        "phase": "qualification",
        "round_number": 1,
        "match_id": match["id"],
        "exchanges": [{"side": "a", "kind": "head"}],
        "confirmed": True,
    })
    assert scored.status_code == 200, scored.text
    closed = client.post(path + "/actions", headers=headers, json={
        "action": "close_round",
        "revision": scored.json()["revision"],
        "phase": "qualification",
        "round_number": 1,
    })
    assert closed.status_code == 200, closed.text
    withdrawn_id = closed.json()["state"]["participants"][1]["id"]
    withdrawn = client.post(path + "/actions", headers=headers, json={
        "action": "active",
        "revision": closed.json()["revision"],
        "participant_id": withdrawn_id,
        "active": False,
    })
    assert withdrawn.status_code == 200, withdrawn.text
    finished = client.post(path + "/actions", headers=headers, json={
        "action": "publish_results",
        "revision": withdrawn.json()["revision"],
    })
    assert finished.status_code == 200, finished.text
    body = finished.json()
    assert body["state"]["completed"] is True
    assert {row["name"] for row in body["final_standings"]} == {"Athlete 0", "Athlete 1"}
    reread = client.get(path, headers=headers)
    assert reread.status_code == 200, reread.text
    assert {row["name"] for row in reread.json()["final_standings"]} == {"Athlete 0", "Athlete 1"}


def test_match_resource_actions_use_the_match_scope_and_revision(setup):
    client, key, session, _ = setup
    tournament_id = _create_event(client, key, competitor_capacity=8)
    _configure(session, tournament_id)
    session.commit()
    headers = _headers(key, role="admin")
    bracket = f"/api/staff/tournaments/{tournament_id}/brackets/longsword"
    revision = _add_competitors(client, bracket, headers, 4)
    generated = _generate_round(client, bracket, headers, revision, "match-resource")
    published = client.post(bracket + "/actions", headers=headers, json={
        "action": "publish_round", "revision": generated["revision"], "phase": "qualification",
        "round_number": 1, "publication_authorized": True,
    })
    assert published.status_code == 200, published.text
    matches = published.json()["state"]["qualification"][0]["matches"]
    match_id = matches[0]["id"]
    path = f"/api/staff/tournaments/{tournament_id}/matches/{match_id}"
    started = client.post(path + "/actions", headers=headers, json={
        "action": "start_match", "revision": published.json()["revision"], "match_id": matches[1]["id"],
    })
    assert started.status_code == 200, started.text
    assert started.json()["match"]["id"] == match_id
    assert started.json()["match"]["started_at"] is not None
    refused = client.post(path + "/actions", headers=headers, json={
        "action": "generate_round", "revision": started.json()["revision"],
    })
    assert refused.status_code == 422
    created = client.post(path + "/penalties", headers=headers, json={
        "revision": started.json()["revision"], "competitor_id": matches[0]["a"],
        "color": "white", "match_id": matches[1]["id"],
    })
    assert created.status_code == 200, created.text
    penalty = created.json()["penalties"][0]
    assert penalty["match_id"] == match_id
    other = f"/api/staff/tournaments/{tournament_id}/matches/{matches[1]['id']}/penalties/{penalty['id']}"
    assert client.request("DELETE", other, headers=headers, json={"revision": created.json()["revision"]}).status_code == 404
