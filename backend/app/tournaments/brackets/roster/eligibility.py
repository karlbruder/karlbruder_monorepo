"""Decide which competitors black cards remove from a bracket."""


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


def eligible_competitors(state):
    apply_disqualification_flags(state)
    return [
        person
        for person in state.get("participants") or []
        if person.get("active") and not person.get("disqualified")
    ]
