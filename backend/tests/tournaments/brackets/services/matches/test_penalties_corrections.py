"""Penalty corrections keep results, cards and outcomes consistent (TC-020, TC-033)."""

import pytest

from app.tournaments.brackets.services.state import create_bracket_state, create_match_state
from app.tournaments.brackets.services.matches import scoring as match_scoring
from tests.tournaments.brackets.services.test_store_persistence import (
    bracket_setup as persistence_setup,
)
from tests.tournaments.brackets.services.phases.test_invalidation_black_card import (
    _generate_round,
    _open_discipline,
    _post,
)


@pytest.fixture(name="setup")
def corrections_setup(monkeypatch, db_session):
    yield from persistence_setup.__wrapped__(monkeypatch, db_session)


def _draft(setup):
    client, _session, _tid, path, headers, revision = _open_discipline(
        setup, finals=False
    )
    body = _generate_round(client, path, headers, revision, "corrections")

    def act(**payload):
        return _post(client, path, headers, payload)

    def card(revision, **payload):
        return client.post(
            path + "/penalties",
            headers=headers,
            json={"revision": revision, **payload},
        )

    def uncard(revision, penalty_id):
        response = client.request(
            "DELETE",
            f"{path}/penalties/{penalty_id}",
            headers=headers,
            json={"revision": revision},
        )
        assert response.status_code == 200, response.text
        return response.json()

    return act, card, uncard, body


def _round_args(body, **extra):
    return {
        "revision": body["revision"],
        "phase": "qualification",
        "round_number": 1,
        **extra,
    }


def _publish(act, body):
    return act(
        action="publish_round", publication_authorized=True, **_round_args(body)
    )


def _save(act, body, match, **extra):
    started = act(action="start_match", **_round_args(body, match_id=match["id"]))
    payload = {
        "match_id": match["id"],
        "exchanges": [{"side": "b", "kind": "head"}],
        "time_expired": True,
        "confirmed": True,
        **extra,
    }
    return act(action="save_match", **_round_args(started, **payload))


def _matches(body):
    return body["state"]["qualification"][0]["matches"]


def test_warning_on_published_results_needs_a_reopen_first(setup):
    act, card, uncard, body = _draft(setup)
    body = _publish(act, body)
    for match in _matches(body):
        body = _save(act, body, match)
    body = act(action="close_round", **_round_args(body))
    body = act(
        action="finish_qualification_early",
        revision=body["revision"],
        confirm_early_finish=True,
    )
    body = act(action="publish_results", revision=body["revision"])
    match = _matches(body)[0]
    rejected = card(
        body["revision"],
        competitor_id=match["a"],
        color="warning",
        match_id=match["id"],
    )
    assert rejected.status_code == 409
    assert rejected.json()["detail"] == (
        "The result is confirmed. Reopen the match before changing a penalty."
    )
    body = act(**_round_args(body, action="reopen_match", match_id=match["id"]))
    body = card(
        body["revision"],
        competitor_id=match["a"],
        color="warning",
        match_id=match["id"],
    ).json()
    assert body["state"]["completed"] is False


def test_match_card_is_rejected_on_an_unpublished_round(setup):
    _act, card, _uncard, body = _draft(setup)
    match = _matches(body)[0]
    response = card(
        body["revision"], competitor_id=match["a"], color="black", match_id=match["id"]
    )
    assert response.status_code == 409


def test_pairing_edit_keeps_a_black_card_from_a_removed_draft_match(
    setup, db_session
):
    from app.tournaments.models import Penalty

    act, card, _uncard, body = _draft(setup)
    first, second = _matches(body)
    # A card linked to a draft match can predate the publication check.
    body = card(body["revision"], competitor_id=first["a"], color="black").json()
    db_session.get(Penalty, body["state"]["penalties"][0]["id"]).match_id = first["id"]
    db_session.commit()
    body = act(
        action="edit_pairing",
        **_round_args(body, pairs=[[first["b"], second["a"]]], bye=second["b"]),
    )
    assert [(p["color"], p["match_id"]) for p in body["state"]["penalties"]] == [
        ("black", None)
    ]


@pytest.mark.parametrize("card_removed", [True, False])
def test_reopened_walkover_follows_the_current_black_card(setup, card_removed):
    act, card, uncard, body = _draft(setup)
    body = _publish(act, body)
    match = _matches(body)[0]
    body = card(body["revision"], competitor_id=match["b"], color="black").json()
    if card_removed:
        body = uncard(body["revision"], body["state"]["penalties"][0]["id"])
        assert _matches(body)[0]["confirmed"]
    body = act(action="reopen_match", **_round_args(body, match_id=match["id"]))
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
    match_scoring.score_match(
        {**s, "deciding_match": True, "max_exchanges_per_match": 7},
        m,
        {
            "exchanges": exchanges,
            "time_expired": False,
            "confirmed": True,
            "outcome": "normal",
        },
    )
    assert (m["score_a"], m["score_b"]) == (9, 8)


def test_tag_used_by_a_tie_break_cannot_be_deleted(setup, db_session):
    from app.tournaments.models import Bracket, Phase, TieBreak, TournamentTag

    client, _session, tournament_id, path, headers, revision = _open_discipline(setup)
    _generate_round(client, path, headers, revision, "tag-delete")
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
    response = client.delete(
        f"/api/staff/tournaments/{tournament_id}/tags/{tag.id}", headers=headers
    )
    assert response.status_code == 409, response.text


def test_outside_black_card_is_rejected_during_a_match_in_progress(setup):
    act, card, _uncard, body = _draft(setup)
    body = _publish(act, body)
    match = _matches(body)[0]
    body = _save(act, body, match, confirmed=False)
    rejected = card(body["revision"], competitor_id=match["a"], color="black")
    assert rejected.status_code == 409
    accepted = card(
        body["revision"], competitor_id=match["a"], color="black", match_id=match["id"]
    )
    assert accepted.status_code == 200, accepted.text
