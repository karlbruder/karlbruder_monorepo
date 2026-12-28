"""Guards on round changes that reject before changing state."""

from copy import deepcopy
from types import SimpleNamespace

import pytest

from app.tournaments.brackets.exceptions import BracketError
from app.tournaments.exceptions import RegistrationResourceNotFoundError
from app.tournaments.brackets.schemas.revisions import RevisionedWrite
from app.tournaments.brackets.schemas.rounds import RoundPublication
from app.tournaments.brackets.services.phases import round_changes
from app.tournaments.brackets.services.state import create_bracket_state, create_match_state


@pytest.mark.parametrize(
    "change,payload,number,message",
    [
        (round_changes.publish_round, RoundPublication(revision=0), 1, "publish names"),
        (round_changes.close_round, RevisionedWrite(revision=0), 2, "Round not found"),
        (round_changes.close_round, RevisionedWrite(revision=0), 1, "confirm all matches"),
    ],
)
def test_invalid_round_change_is_rejected_without_changes(monkeypatch, change, payload, number, message):
    state = create_bracket_state({"limbs": 1, "torso": 3, "head": 3})
    state["qualification"] = [
        {"number": 1, "matches": [create_match_state(1, 2)], "published": True, "closed": False}
    ]
    monkeypatch.setattr(round_changes, "find_round_location", lambda *a: ("longsword", "qualification", number))
    monkeypatch.setattr(
        round_changes,
        "apply_bracket_change",
        lambda _session, _tid, _discipline, _admin, _revision, apply, **k: apply(
            SimpleNamespace(state=state, option={}, settings={})
        ),
    )
    before = deepcopy(state)

    with pytest.raises((BracketError, RegistrationResourceNotFoundError), match=message):
        change(None, 1, 1, payload, None)

    assert state == before
