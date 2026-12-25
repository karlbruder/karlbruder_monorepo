"""Black-card eligibility, published walkovers and later-phase discard."""

from sqlalchemy import delete, select

from app.tournaments.brackets.models import Penalty

PHASES = ("qualification", "finals", "qualification_ties", "final_ties", "tag_ties")
LATER_PHASES = {
    "qualification_ties": ("qualification_ties", "finals", "final_ties", "tag_ties"),
    "tag_ties": ("tag_ties",),
    "finals": ("finals", "final_ties"),
    "final_ties": ("final_ties",),
}


def disqualified_ids(state):
    return {
        penalty["competitor_id"]
        for penalty in state.get("penalties") or []
        if penalty.get("color") == "black"
    }


def apply_disqualification_flags(state):
    blocked = disqualified_ids(state)
    for person in state.get("participants") or []:
        person["disqualified"] = person["id"] in blocked
    return blocked


def eligible_participants(state):
    apply_disqualification_flags(state)
    return [
        person
        for person in state.get("participants") or []
        if person.get("active") and not person.get("disqualified")
    ]


def apply_published_walkovers(state):
    blocked = apply_disqualification_flags(state)
    for phase in PHASES:
        for round_data in state.get(phase) or []:
            if not round_data.get("published"):
                continue
            for match in round_data.get("matches") or []:
                if match.get("confirmed"):
                    continue
                if match.get("exchanges") or match.get("started_at") is not None:
                    continue
                a_blocked = match["a"] in blocked
                b_blocked = match["b"] in blocked
                if a_blocked and b_blocked:
                    continue
                if a_blocked:
                    match["outcome"] = "a_walkover"
                    match["confirmed"] = True
                elif b_blocked:
                    match["outcome"] = "b_walkover"
                    match["confirmed"] = True


def clear_publication(state):
    state["completed"] = False
    state.pop("final_order", None)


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


def restart_match(session, state, match):
    """Clear one fight's exchanges, cards and times. Other matches keep their cards."""
    session.execute(delete(Penalty).where(Penalty.match_id == match["id"]))
    session.flush()
    state["penalties"] = [
        penalty
        for penalty in state.get("penalties") or []
        if penalty.get("match_id") != match["id"]
    ]
    match.update(
        exchanges=[],
        score_a=0,
        score_b=0,
        first_blood=None,
        outcome="normal",
        started_at=None,
        finished_at=None,
    )
    match.pop("time_expired", None)
    apply_published_walkovers(state)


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
    from .bracket_errors import fail

    if phase not in LATER_PHASES:
        fail("Only a later phase can be invalidated.")
    if not any(state.get(kind) for kind in LATER_PHASES[phase]):
        fail("That later phase has not been generated.")
    for kind in LATER_PHASES[phase]:
        state[kind] = []
    if phase != "tag_ties":
        clear_publication(state)
