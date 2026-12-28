"""Discard later phases and the penalties tied to removed matches."""

from sqlalchemy import select

from app.core.db.crud import delete_object
from app.tournaments.brackets.exceptions import fail
from app.tournaments.brackets.models import Penalty
from app.tournaments.brackets.services.publication import clear_published_results
from app.tournaments.brackets.schemas.state import BracketState, PhaseName
from sqlalchemy.orm import Session


LATER_PHASES: dict[str, tuple[PhaseName, ...]] = {
    "qualification_ties": ("qualification_ties", "finals", "final_ties", "tag_ties"),
    "tag_ties": ("tag_ties",),
    "finals": ("finals", "final_ties"),
    "final_ties": ("final_ties",),
}


def detach_penalties_from_discarded_matches(
    session: Session,
    state: BracketState,
    match_ids: set[int | None],
) -> None:
    """Keep black cards from removed matches. Other cards go with their match."""
    if not match_ids:
        return
    for record in session.scalars(
        select(Penalty).where(Penalty.match_id.in_(match_ids))
    ):
        if record.color == "black":
            record.match_id = None
        else:
            delete_object(session, record)
    session.flush()
    state["penalties"] = [
        penalty
        for penalty in state.get("penalties") or []
        if penalty.get("match_id") not in match_ids or penalty.get("color") == "black"
    ]
    for penalty in state["penalties"]:
        if penalty.get("match_id") in match_ids:
            penalty["match_id"] = None


def collect_discarded_match_ids(state: BracketState, phase: str) -> set[int | None]:
    if phase not in LATER_PHASES:
        return set()
    match_ids: set[int | None] = set()
    for kind in LATER_PHASES[phase]:
        for round_data in state[kind]:
            for match in round_data.get("matches") or []:
                if match.get("id") is not None:
                    match_ids.add(match["id"])
    return match_ids


def remove_later_phase_from_state(state: BracketState, phase: str) -> None:
    if phase not in LATER_PHASES:
        fail("Only a later phase can be invalidated.")
    if not any(state[kind] for kind in LATER_PHASES[phase]):
        fail("That later phase has not been generated.")
    for kind in LATER_PHASES[phase]:
        state[kind] = []
    if phase != "tag_ties":
        clear_published_results(state)
