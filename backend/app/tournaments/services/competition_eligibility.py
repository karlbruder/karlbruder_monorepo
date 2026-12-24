"""Black-card eligibility, published walkovers and later-phase discard."""

PHASES = ("qualification", "finals", "qualification_ties", "final_ties", "tag_ties")
LATER_PHASES = {
    "qualification_ties": ("qualification_ties", "finals", "final_ties", "tag_ties"),
    "tag_ties": ("tag_ties", "finals", "final_ties"),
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
                walkover = match.get("outcome") in ("a_walkover", "b_walkover")
                if match.get("confirmed") and not walkover:
                    continue
                if match.get("exchanges"):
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
                elif walkover and not match.get("exchanges"):
                    match["outcome"] = "normal"
                    match["confirmed"] = False


def clear_publication(state):
    state["completed"] = False
    state.pop("final_order", None)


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
    from .sporting_errors import fail

    if phase not in LATER_PHASES:
        fail("Only a later phase can be invalidated.")
    if not any(state.get(kind) for kind in LATER_PHASES[phase]):
        fail("That later phase has not been generated.")
    for kind in LATER_PHASES[phase]:
        state[kind] = []
    clear_publication(state)
