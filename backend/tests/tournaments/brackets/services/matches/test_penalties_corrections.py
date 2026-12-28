"""Penalty corrections keep results, cards and outcomes consistent (TC-020, TC-033)."""

import pytest

from app.tournaments.brackets.services.state import create_bracket_state, create_match_state
from app.tournaments.brackets.services.matches import scoring as match_scoring
from tests.tournaments.brackets.services.test_store_persistence import (
    bracket_setup as persistence_setup,
)
from tests.tournaments.brackets.services.phases.test_invalidation_black_card import (
    _open_discipline,
    _publish,
)
from tests.tournaments.brackets.staff_client import ok


@pytest.fixture(name="setup")
def corrections_setup(monkeypatch, db_session):
    yield from persistence_setup.__wrapped__(monkeypatch, db_session)


def _draft(setup):
    staff, _session, _tid, revision = _open_discipline(setup, finals=False)
    return staff, staff.draw_round(revision, "corrections")


def _card(staff, revision, color, competitor_id, match_id=None):
    card = {"color": color, "competitor_id": competitor_id}
    if match_id is None:
        return staff.add_outside_penalty(revision, **card)
    return staff.add_match_penalty(match_id, revision, **card)


def _save(staff, body, match, confirmed=True):
    started = ok(staff.start_match(match["id"], body["revision"]))
    ok(staff.save_result(
        match["id"],
        started["revision"],
        exchanges=[{"side": "b", "kind": "head"}],
        confirmed=confirmed,
    ))
    return staff.read_bracket()


def _reopen(staff, body, match):
    ok(staff.reopen_match(match["id"], body["revision"]))
    return staff.read_bracket()


def _matches(body):
    return body["state"]["qualification"][0]["matches"]


def test_white_card_on_published_results_needs_a_reopen_first(setup):
    staff, body = _draft(setup)
    body = _publish(staff, body["revision"])
    for match in _matches(body):
        body = _save(staff, body, match)
    body = ok(staff.close_round(staff.round_id(), body["revision"]))
    body = ok(staff.finish_qualification(body["revision"], confirm_early_finish=True))
    body = ok(staff.publish_results(body["revision"]))
    match = _matches(body)[0]
    rejected = _card(staff, body["revision"], "white", match["a"], match["id"])
    assert rejected.status_code == 409
    assert rejected.json()["detail"] == (
        "The result is confirmed. Reopen the match before changing a penalty."
    )
    body = _reopen(staff, body, match)
    ok(_card(staff, body["revision"], "white", match["a"], match["id"]))
    assert staff.read_bracket()["state"]["completed"] is False


def test_match_card_is_rejected_on_an_unpublished_round(setup):
    staff, body = _draft(setup)
    match = _matches(body)[0]
    response = _card(staff, body["revision"], "black", match["a"], match["id"])
    assert response.status_code == 409


def test_pairing_edit_keeps_a_black_card_from_a_removed_draft_match(
    setup, db_session
):
    from app.tournaments.models import Penalty

    staff, body = _draft(setup)
    first, second = _matches(body)
    # A card linked to a draft match can predate the publication check.
    body = ok(_card(staff, body["revision"], "black", first["a"]))
    db_session.get(Penalty, body["state"]["penalties"][0]["id"]).match_id = first["id"]
    db_session.commit()
    body = ok(staff.replace_pairings(
        staff.round_id(),
        body["revision"],
        pairs=[[first["b"], second["a"]]],
        bye=second["b"],
    ))
    assert [(p["color"], p["match_id"]) for p in body["state"]["penalties"]] == [
        ("black", None)
    ]


@pytest.mark.parametrize("card_removed", [True, False])
def test_reopened_walkover_follows_the_current_black_card(setup, card_removed):
    staff, body = _draft(setup)
    body = _publish(staff, body["revision"])
    match = _matches(body)[0]
    body = ok(_card(staff, body["revision"], "black", match["b"]))
    if card_removed:
        penalty_id = body["state"]["penalties"][0]["id"]
        body = ok(staff.delete_penalty(penalty_id, body["revision"]))
        assert _matches(body)[0]["confirmed"]
    body = _reopen(staff, body, match)
    expected = "normal" if card_removed else "b_walkover"
    assert _matches(body)[0]["outcome"] == expected


def test_yellow_after_a_continued_deciding_match_still_saves():
    s = create_bracket_state({"head": 3, "torso": 2, "limbs": 1})
    m = {**create_match_state(1, 2), "id": 1}
    exchanges = [
        {"side": side, "kind": "head"}
        for n, side in enumerate("ababab", 1)
    ]
    exchanges += [{"side": "none", "kind": "none"} for n in (7, 130)]
    s["penalties"] = [
        {
            "id": 1,
            "competitor_id": 2,
            "color": "yellow",
            "deduction": 1,
            "match_id": 1,
        }
    ]
    match_scoring.score_match_exchanges(
        {**s, "deciding_match": True, "max_exchanges_per_match": 7},
        m,
        {
            "exchanges": exchanges,
            "confirmed": True,
            "outcome": "normal",
        },
    )
    assert (m["score_a"], m["score_b"]) == (9, 8)


def test_tag_used_by_a_tie_break_cannot_be_deleted(setup, db_session):
    from app.tournaments.models import Bracket, Phase, TieBreak, TournamentTag

    staff, _session, tournament_id, revision = _open_discipline(setup)
    staff.draw_round(revision, "tag-delete")
    tag = TournamentTag(
        tournament_id=tournament_id, name="Veteran", eligibility_description=""
    )
    db_session.add(tag)
    db_session.flush()
    bracket = db_session.query(Bracket).order_by(Bracket.id.desc()).first()
    phase = Phase(bracket_id=bracket.id, kind="tag_ties")
    db_session.add(phase)
    db_session.flush()
    db_session.add(
        TieBreak(bracket_id=bracket.id, phase_id=phase.id, tag_id=tag.id, set_number=1)
    )
    db_session.commit()
    response = staff.client.delete(
        f"/api/staff/tournaments/{tournament_id}/tags/{tag.id}", headers=staff.headers
    )
    assert response.status_code == 409, response.text


def test_outside_black_card_is_rejected_during_a_match_in_progress(setup):
    staff, body = _draft(setup)
    body = _publish(staff, body["revision"])
    match = _matches(body)[0]
    body = _save(staff, body, match, confirmed=False)
    rejected = _card(staff, body["revision"], "black", match["a"])
    assert rejected.status_code == 409
    accepted = _card(staff, body["revision"], "black", match["a"], match["id"])
    assert accepted.status_code == 200, accepted.text
