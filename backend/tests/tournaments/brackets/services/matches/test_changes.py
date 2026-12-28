"""Guards on match changes that reject before changing state."""

from copy import deepcopy
from types import SimpleNamespace

import pytest

from app.tournaments.brackets.exceptions import BracketError
from app.tournaments.exceptions import RegistrationResourceNotFoundError
from app.tournaments.brackets.schemas.matches import MatchResultWrite, MatchVideoWrite
from app.tournaments.brackets.schemas.revisions import RevisionedWrite
from app.tournaments.brackets.services.matches import changes
from app.tournaments.brackets.services.state import create_bracket_state, create_match_state


def make_state(phase="qualification", **round_values):
    state = create_bracket_state({"limbs": 1, "torso": 3, "head": 3})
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


@pytest.fixture(name="assert_rejected")
def rejection_check(monkeypatch):
    def check(state, change, message, *, payload=None, phase="qualification", number=1, match_id=10):
        monkeypatch.setattr(changes, "load_visible_match_context", lambda *a, **k: (None, ("longsword", phase, number)))
        monkeypatch.setattr(
            changes,
            "apply_bracket_change",
            lambda _session, _tid, _discipline, _admin, _revision, apply, **k: apply(SimpleNamespace(state=state, option={})),
        )
        before = deepcopy(state)
        with pytest.raises((BracketError, RegistrationResourceNotFoundError), match=message):
            change(None, 1, match_id, payload or RevisionedWrite(revision=0), None)
        assert state == before

    return check


@pytest.mark.parametrize(
    "video,authorized,message",
    [
        ("https://youtu.be/x", False, "publish the video"),
        ("http://youtu.be/x", True, "HTTPS YouTube"),
        ("https://example.com/x", True, "HTTPS YouTube"),
    ],
)
def test_invalid_video_is_rejected_without_changes(assert_rejected, video, authorized, message):
    payload = MatchVideoWrite(revision=0, video=video, publication_authorized=authorized)
    assert_rejected(make_state(), changes.save_match_video, message, payload=payload)


@pytest.mark.parametrize(
    "change,round_values,match_id,message",
    [
        (changes.start_match, {}, 99, "Match not found"),
        (changes.start_match, {"published": False}, 10, "published and open"),
        (changes.restart_match, {"closed": True}, 10, "published and open"),
        (changes.reopen_match, {}, 10, "Only a confirmed match"),
    ],
)
def test_invalid_match_change_is_rejected_without_changes(
    assert_rejected, change, round_values, match_id, message
):
    assert_rejected(make_state(**round_values), change, message, match_id=match_id)


@pytest.mark.parametrize(
    "change,payload,message",
    [
        (changes.start_match, None, "locked"),
        (changes.save_match_result, MatchResultWrite(revision=0), "locked"),
        (changes.restart_match, None, "Reopen the match"),
    ],
)
def test_confirmed_match_rejects_changes(assert_rejected, change, payload, message):
    state = make_state()
    state["qualification"][0]["matches"][0]["confirmed"] = True

    assert_rejected(state, change, message, payload=payload)


def test_final_round_waits_for_the_previous_round(assert_rejected):
    state = make_state("finals")
    state["finals"].append({**deepcopy(state["finals"][0]), "number": 2})

    assert_rejected(state, changes.start_match, "previous final round", phase="finals", number=2)
