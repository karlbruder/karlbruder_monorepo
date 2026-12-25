"""Guards on round and match actions that reject before changing state."""

from copy import deepcopy
from types import SimpleNamespace

import pytest

from app.tournaments.brackets.bracket_errors import CompetitionError
from app.tournaments.brackets.matches.round_actions import (
    apply_round_or_match_action,
    reopen_match,
)
from app.tournaments.brackets.state import (
    create_competition_state,
    create_match_state,
)


def make_state(phase="qualification", **round_values):
    state = create_competition_state({"limbs": 1, "torso": 3, "head": 3})
    state[phase] = [
        {
            "number": 1,
            "matches": [{**create_match_state(1, 2), "id": 10}],
            "published": True,
            "closed": False,
            **round_values,
        }
    ]
    return state


def make_payload(action, **values):
    return SimpleNamespace(
        **{
            "action": action,
            "phase": "qualification",
            "round_number": 1,
            "match_id": 10,
            "publication_authorized": False,
            "video": "",
            **values,
        }
    )


def assert_rejected(state, payload, message):
    before = deepcopy(state)
    with pytest.raises(CompetitionError, match=message):
        apply_round_or_match_action(None, state, payload, {}, {}, {})
    assert state == before


@pytest.mark.parametrize(
    "action,values,round_values,message",
    [
        ("publish_round", {}, {}, "publish names"),
        ("close_round", {"round_number": 2}, {}, "Round not found"),
        ("close_round", {}, {}, "confirm all matches"),
        ("start_match", {"match_id": 99}, {}, "Match not found"),
        ("start_match", {}, {"published": False}, "published and open"),
        ("restart_match", {}, {"closed": True}, "published and open"),
        ("video", {"video": "https://youtu.be/x"}, {}, "publish the video"),
        (
            "video",
            {"video": "http://youtu.be/x", "publication_authorized": True},
            {},
            "HTTPS YouTube",
        ),
        (
            "video",
            {"video": "https://example.com/x", "publication_authorized": True},
            {},
            "HTTPS YouTube",
        ),
    ],
)
def test_invalid_round_action_is_rejected_without_changes(
    action, values, round_values, message
):
    assert_rejected(
        make_state(**round_values), make_payload(action, **values), message
    )


@pytest.mark.parametrize(
    "action,message",
    [
        ("start_match", "locked"),
        ("save_match", "locked"),
        ("restart_match", "Reopen the match"),
    ],
)
def test_confirmed_match_rejects_changes(action, message):
    state = make_state()
    state["qualification"][0]["matches"][0]["confirmed"] = True

    assert_rejected(state, make_payload(action), message)


def test_final_round_waits_for_the_previous_round():
    state = make_state("finals")
    state["finals"].append({**deepcopy(state["finals"][0]), "number": 2})

    assert_rejected(
        state,
        make_payload("start_match", phase="finals", round_number=2),
        "previous final round",
    )


def test_unconfirmed_match_cannot_be_reopened():
    with pytest.raises(CompetitionError, match="Only a confirmed match"):
        reopen_match(None, make_state(), make_payload("reopen_match"))
