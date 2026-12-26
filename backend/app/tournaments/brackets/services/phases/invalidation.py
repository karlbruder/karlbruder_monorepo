"""Discard later phases and the penalties tied to removed matches."""

from sqlalchemy import select

from app.tournaments.brackets.exceptions import fail
from app.tournaments.brackets.models import Penalty
from app.tournaments.brackets.services.publication import clear_publication


LATER_PHASES = {
    "qualification_ties": ("qualification_ties", "finals", "final_ties", "tag_ties"),
    "tag_ties": ("tag_ties",),
    "finals": ("finals", "final_ties"),
    "final_ties": ("final_ties",),
}


def detach_discarded_penalties(session, state, match_ids):
    """Keep black cards from removed matches. Other cards go with their match."""
    if not match_ids:
        return
    for penalty in session.scalars(
        select(Penalty).where(Penalty.match_id.in_(match_ids))
    ):
        if penalty.color == "black":
            penalty.match_id = None
        else:
            session.delete(penalty)
    session.flush()
    state["penalties"] = [
        penalty
        for penalty in state.get("penalties") or []
        if penalty.get("match_id") not in match_ids or penalty.get("color") == "black"
    ]
    for penalty in state["penalties"]:
        if penalty.get("match_id") in match_ids:
            penalty["match_id"] = None


def discarded_match_ids(state, phase):
    if phase not in LATER_PHASES:
        return set()
    match_ids = set()
    for kind in LATER_PHASES[phase]:
        for round_data in state.get(kind) or []:
            for match in round_data.get("matches") or []:
                if match.get("id") is not None:
                    match_ids.add(match["id"])
    return match_ids


def invalidate_later_phase(state, phase):
    if phase not in LATER_PHASES:
        fail("Only a later phase can be invalidated.")
    if not any(state.get(kind) for kind in LATER_PHASES[phase]):
        fail("That later phase has not been generated.")
    for kind in LATER_PHASES[phase]:
        state[kind] = []
    if phase != "tag_ties":
        clear_publication(state)
