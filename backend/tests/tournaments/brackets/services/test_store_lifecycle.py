"""Lifecycle rules that the relational bracket store must keep."""

import pytest
from datetime import UTC, datetime, timedelta
from sqlalchemy import func, select

from app.tournaments.models import Bracket, Competitor, Tournament
from app.tournaments.configuration.services.bracket_settings import replace_bracket_settings
from tests.tournaments.brackets.staff_client import StaffClient, ok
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
    staff = StaffClient(client, path, headers)
    added = staff.add_competitor(0, name="Ana", club="School")
    assert added.status_code == 200, added.text
    rejected = client.patch(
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
    staff = StaffClient(client, path, headers)
    revision = staff.add_athletes(4)
    generated = staff.draw_round(revision, "late-public")
    match_id = generated["state"]["qualification"][0]["matches"][0]["id"]
    public_lookup = f"/api/tournaments/{tournament_id}/matches/{match_id}"
    staff_lookup = f"/api/staff/tournaments/{tournament_id}/matches/{match_id}"
    assert client.get(public_lookup).status_code == 404
    assert client.get(staff_lookup, headers=headers).json()["match"]["id"] == match_id
    assert client.get(staff_lookup).status_code in (401, 403)
    assert client.get(f"/api/tournaments/{tournament_id + 100000}/matches/{match_id}").status_code == 404
    published = staff.publish_round(
        staff.round_id(),
        generated["revision"],
        publication_authorized=True,
    )
    assert published.status_code == 200, published.text
    assert client.get(public_lookup).json()["match"]["id"] == match_id
    added = staff.add_competitor(
        published.json()["revision"],
        name="Late Athlete",
        club="Late Club",
    )
    assert added.status_code == 200, added.text
    public = client.get(f"/api/tournaments/{tournament_id}/brackets/longsword").json()
    public_names = [person["name"] for person in public["state"]["participants"]]
    assert "Late Athlete" not in public_names
    assert len(public_names) == 4


def test_internal_match_is_visible_to_members_after_scheduled_start(setup):
    client, key, session, _ = setup
    tournament_id = _create_event(client, key, competitor_capacity=8)
    tournament = session.get(Tournament, tournament_id)
    tournament.is_internal = True
    tournament.starts_at = datetime.now(UTC) + timedelta(days=2)
    tournament.ends_at = tournament.starts_at + timedelta(days=1)
    _configure(session, tournament_id)
    session.commit()
    admin = _headers(key, role="admin")
    member = _headers(key, role="guild_member")
    staff = StaffClient(client, f"/api/staff/tournaments/{tournament_id}/brackets/longsword", admin)
    revision = staff.add_athletes(4)
    generated = staff.draw_round(revision, "internal-start")
    match_id = generated["state"]["qualification"][0]["matches"][0]["id"]
    assert staff.publish_round(staff.round_id(), generated["revision"], publication_authorized=True).status_code == 200
    path = f"/api/tournaments/{tournament_id}/matches/{match_id}"
    bracket = f"/api/tournaments/{tournament_id}/brackets/longsword"
    assert client.get(path, headers=member).status_code == 404
    assert client.get(bracket, headers=member).status_code == 404
    assert client.get(f"/api/staff/tournaments/{tournament_id}/matches/{match_id}", headers=admin).status_code == 200
    tournament.starts_at = datetime.now(UTC) - timedelta(days=2)
    tournament.ends_at = datetime.now(UTC) - timedelta(days=1)
    session.commit()
    assert client.get(path, headers=member).status_code == 200
    assert client.get(path, headers=admin).status_code == 200
    assert client.get(bracket, headers=member).status_code == 200
    assert client.get(path).status_code == 404
    assert client.get(path, headers=_headers(key, role="regular_user")).status_code == 404


def test_published_round_keeps_scoring_and_duration_after_settings_change(setup):
    client, key, session, _ = setup
    tournament_id = _create_event(client, key, competitor_capacity=8)
    _configure(session, tournament_id)
    session.commit()
    path = f"/api/staff/tournaments/{tournament_id}/brackets/longsword"
    headers = _headers(key, role="admin")
    staff = StaffClient(client, path, headers)
    revision = staff.add_athletes(4)
    generated = staff.draw_round(revision, "snapshot")
    published = staff.publish_round(
        staff.round_id(),
        generated["revision"],
        publication_authorized=True,
    )
    assert published.status_code == 200, published.text
    match = published.json()["state"]["qualification"][0]["matches"][0]
    started = ok(staff.start_match(match["id"], published.json()["revision"]))
    _configure(session, tournament_id, disciplines=[{
        "discipline": "longsword",
        "points": {"limbs": 1, "torso": 2, "head": 1},
        "match_time_limit_seconds": 120,
    }])
    session.commit()
    saved = staff.record_result(
        match["id"],
        started["revision"],
        exchanges=[{"side": "a", "kind": "head"}],
    )
    assert saved.status_code == 200, saved.text
    scored = staff.read_bracket()["state"]["qualification"][0]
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
    staff = StaffClient(client, path, headers)
    revision = staff.add_athletes(2)
    generated = staff.draw_round(revision, "qualification-only")
    published = staff.publish_round(
        staff.round_id(),
        generated["revision"],
        publication_authorized=True,
    )
    assert published.status_code == 200, published.text
    match = published.json()["state"]["qualification"][0]["matches"][0]
    started = ok(staff.start_match(match["id"], published.json()["revision"]))
    scored = staff.record_result(
        match["id"],
        started["revision"],
        exchanges=[{"side": "a", "kind": "head"}],
        confirmed=True,
    )
    assert scored.status_code == 200, scored.text
    closed = staff.close_round(staff.round_id(), scored.json()["revision"])
    assert closed.status_code == 200, closed.text
    finished = staff.publish_results(closed.json()["revision"])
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
    staff = StaffClient(client, path, headers)
    revision = staff.add_athletes(2)
    generated = staff.draw_round(revision, "withdrawn-results")
    published = staff.publish_round(
        staff.round_id(),
        generated["revision"],
        publication_authorized=True,
    )
    assert published.status_code == 200, published.text
    match = published.json()["state"]["qualification"][0]["matches"][0]
    started = ok(staff.start_match(match["id"], published.json()["revision"]))
    scored = staff.record_result(
        match["id"],
        started["revision"],
        exchanges=[{"side": "a", "kind": "head"}],
        confirmed=True,
    )
    assert scored.status_code == 200, scored.text
    closed = staff.close_round(staff.round_id(), scored.json()["revision"])
    assert closed.status_code == 200, closed.text
    withdrawn_id = closed.json()["state"]["participants"][1]["id"]
    withdrawn = staff.update_competitor(withdrawn_id, closed.json()["revision"], active=False)
    assert withdrawn.status_code == 200, withdrawn.text
    finished = staff.publish_results(withdrawn.json()["revision"])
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
    staff = StaffClient(client, bracket, headers)
    revision = staff.add_athletes(4)
    generated = staff.draw_round(revision, "match-resource")
    published = staff.publish_round(
        staff.round_id(),
        generated["revision"],
        publication_authorized=True,
    )
    assert published.status_code == 200, published.text
    matches = published.json()["state"]["qualification"][0]["matches"]
    match_id = matches[0]["id"]
    path = f"/api/staff/tournaments/{tournament_id}/matches/{match_id}"
    started = client.post(path + "/start", headers=headers, json={"revision": published.json()["revision"]})
    assert started.status_code == 200, started.text
    assert started.json()["match"]["id"] == match_id
    assert started.json()["match"]["started_at"] is not None
    refused = client.post(path + "/start", headers=headers, json={
        "revision": started.json()["revision"], "match_id": matches[1]["id"],
    })
    assert refused.status_code == 422
    created = client.post(path + "/penalties", headers=headers, json={
        "revision": started.json()["revision"], "competitor_id": matches[0]["a"], "color": "white",
    })
    assert created.status_code == 200, created.text
    penalty = created.json()["penalties"][0]
    assert penalty["match_id"] == match_id
    elsewhere = f"/api/staff/tournaments/{tournament_id + 1}/penalties/{penalty['id']}"
    body = {"revision": created.json()["revision"]}
    assert client.request("DELETE", elsewhere, headers=headers, json=body).status_code == 404
