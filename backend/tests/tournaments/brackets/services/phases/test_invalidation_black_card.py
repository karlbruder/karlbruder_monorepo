"""Black-card eligibility, later-phase invalidation and sibling isolation."""

from dataclasses import replace

import pytest

from tests.tournaments.brackets.services.test_store_persistence import (
    _configure,
    bracket_setup as persistence_setup,
)
from tests.tournaments.registrations.services.test_tournament_registrations import _create_event, _headers
from tests.tournaments.brackets.staff_client import StaffClient, ok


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
    staff = StaffClient(client, path, headers)
    revision = staff.add_athletes(count)
    return staff, session, tournament_id, revision


def _publish(staff, revision, phase="qualification", number=1):
    round_id = staff.round_id(phase, number)
    return ok(staff.publish_round(round_id, revision, publication_authorized=True))


def _finish_round(staff, body, phase, round_number, winner_side="a"):
    published = _publish(staff, body["revision"], phase, round_number)
    revision = published["revision"]
    round_data = next(
        item for item in published["state"][phase] if item["number"] == round_number
    )
    for match in round_data["matches"]:
        if match["confirmed"]:
            continue
        revision = ok(staff.start_match(match["id"], revision))["revision"]
        scored = staff.record_result(
            match["id"],
            revision,
            exchanges=[{"side": winner_side, "kind": "head"}],
            confirmed=True,
        )
        revision = ok(scored)["revision"]
    return ok(staff.close_round(round_data["id"], revision))


def _complete_qualification(staff, revision, rounds=2):
    body = {"revision": revision}
    for number in range(1, rounds + 1):
        body = staff.draw_round(body["revision"], f"qual-{number}")
        body = _finish_round(staff, body, "qualification", number)
    return body


def test_black_card_excludes_athlete_from_later_pairing_and_activation(setup):
    staff, _session, _tournament_id, revision = _open_discipline(setup)
    generated = staff.draw_round(revision, "black-pair")
    published = _publish(staff, generated["revision"])
    match = published["state"]["qualification"][0]["matches"][0]
    started = ok(staff.start_match(match["id"], published["revision"]))
    black = staff.add_match_penalty(
        match["id"],
        started["revision"],
        competitor_id=match["a"],
        color="black",
    )
    assert black.status_code == 200, black.text
    athlete = next(
        person
        for person in staff.read_bracket()["state"]["participants"]
        if person["id"] == match["a"]
    )
    assert athlete["disqualified"] is True
    blocked = staff.update_competitor(match["a"], black.json()["revision"], active=True)
    assert blocked.status_code == 409


def test_black_card_in_one_discipline_leaves_the_other_discipline_unchanged(setup):
    staff, session, tournament_id, revision = _open_discipline(setup)
    sabre = f"/api/staff/tournaments/{tournament_id}/brackets/sabre"
    other_discipline = replace(staff, path=sabre)
    sabre_revision = other_discipline.add_athletes(2)
    created = staff.add_outside_penalty(
        revision,
        competitor_id=staff.read_bracket()["state"]["participants"][0]["id"],
        color="black",
    )
    assert created.status_code == 200, created.text
    other = other_discipline.read_bracket()
    assert other["revision"] == sabre_revision
    assert all(not person.get("disqualified") for person in other["state"]["participants"])
    assert other["state"]["penalties"] == []


def test_published_future_match_receives_a_walkover_after_a_black_card(setup):
    staff, _session, _tournament_id, revision = _open_discipline(setup)
    body = _complete_qualification(staff, revision)
    finals = ok(staff.generate_finals(body["revision"]))
    published = _publish(staff, finals["revision"], "finals")
    match = published["state"]["finals"][0]["matches"][0]
    black = staff.add_outside_penalty(
        published["revision"],
        competitor_id=match["a"],
        color="black",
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
    deleted = staff.delete_penalty(
        black.json()['state']['penalties'][0]['id'],
        black.json()["revision"],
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
    staff, _session, _tournament_id, revision = _open_discipline(setup)
    generated = staff.draw_round(revision, "started-black")
    published = _publish(staff, generated["revision"])
    match = published["state"]["qualification"][0]["matches"][0]
    started = ok(staff.start_match(match["id"], published["revision"]))
    saved = ok(staff.record_result(
        match["id"],
        started["revision"],
        exchanges=[{"side": "a", "kind": "head"}],
    ))
    black = staff.add_match_penalty(
        match["id"],
        saved["revision"],
        competitor_id=match["a"],
        color="black",
    )
    assert black.status_code == 200, black.text
    started = black.json()["match"]
    assert started["outcome"] == "normal"
    assert started["confirmed"] is False
    assert started["exchanges"]
    assert started["score_a"] == 3


def test_later_final_stays_until_staff_invalidate_and_regenerate(setup):
    staff, _session, _tournament_id, revision = _open_discipline(setup)
    body = _complete_qualification(staff, revision)
    finals = ok(staff.generate_finals(body["revision"]))
    original_finalists = {
        competitor_id
        for round_data in finals["state"]["finals"]
        for match in round_data["matches"]
        for competitor_id in (match["a"], match["b"])
    }
    last_round = finals["state"]["qualification"][-1]
    last_match = last_round["matches"][0]
    reopened = ok(staff.reopen_match(last_match["id"], finals["revision"]))
    changed = staff.add_match_penalty(
        last_match["id"],
        reopened["revision"],
        competitor_id=last_match["a"],
        color="red",
        deduction=3,
    )
    assert changed.status_code == 200, changed.text
    remaining_finalists = {
        competitor_id
        for round_data in staff.read_bracket()["state"]["finals"]
        for match in round_data["matches"]
        for competitor_id in (match["a"], match["b"])
    }
    assert remaining_finalists == original_finalists
    blocked = staff.publish_results(changed.json()["revision"])
    assert blocked.status_code == 409
    invalidated = ok(staff.invalidate_phase("finals", changed.json()["revision"]))
    assert invalidated["state"]["finals"] == []
    reconfirmed = ok(staff.record_result(
        last_match["id"],
        invalidated["revision"],
        exchanges=[
            {"side": item["side"], "kind": item["kind"]} for item in last_match["exchanges"]
        ],
        confirmed=True,
    ))
    closed = ok(staff.close_round(
        staff.round_id(number=last_round["number"]),
        reconfirmed["revision"],
    ))
    regenerated = ok(staff.generate_finals(closed["revision"]))
    assert len(regenerated["state"]["finals"]) == 3


def test_outside_qualification_red_does_not_change_final_points(setup):
    staff, _session, _tournament_id, revision = _open_discipline(setup)
    body = _complete_qualification(staff, revision)
    athlete_id = body["standings"][0]["id"]
    red = staff.add_outside_penalty(
        body["revision"],
        competitor_id=athlete_id,
        color="red",
        deduction=2,
        phase="qualification",
    )
    assert red.status_code == 200, red.text
    qualification = {row["id"]: row for row in red.json()["standings"]}
    assert qualification[athlete_id]["units"] == body["standings"][0]["units"] - 84
    finals = ok(staff.generate_finals(red.json()["revision"]))
    final_rows = {row["id"]: row for row in finals["final_standings"]}
    assert final_rows[athlete_id]["units"] == 0


def test_manual_competitors_have_no_tags(setup):
    staff, _session, _tournament_id, _revision = _open_discipline(setup)
    body = staff.read_bracket()
    assert all(person.get("tags") == [] for person in body["state"]["participants"])
    assert body["tag_standings"] == {}
