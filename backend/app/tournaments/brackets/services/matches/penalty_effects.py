"""Derive match deductions and imposed outcomes from current penalties."""

INTERRUPTING_COLORS = ("red", "black")


def list_match_penalties(state, match_id):
    return [
        penalty
        for penalty in state.get("penalties") or []
        if penalty.get("match_id") == match_id
    ]


def sum_match_yellow_card_deductions(state, match_id, competitor_id):
    return sum(
        penalty["deduction"]
        for penalty in list_match_penalties(state, match_id)
        if penalty["color"] == "yellow" and penalty["competitor_id"] == competitor_id
    )


def sum_match_red_card_deductions(state, match_id, competitor_id):
    return sum(
        penalty["deduction"]
        for penalty in list_match_penalties(state, match_id)
        if penalty["color"] == "red" and penalty["competitor_id"] == competitor_id
    )


def sum_outside_match_red_card_deductions(state, phase, competitor_id):
    phase_id = (state.get("phase_ids") or {}).get(phase)
    if phase_id is None:
        return 0
    return sum(
        penalty["deduction"]
        for penalty in state.get("penalties") or []
        if penalty["color"] == "red"
        and penalty["competitor_id"] == competitor_id
        and penalty.get("match_id") is None
        and penalty.get("phase_id") == phase_id
    )


def find_match_interrupting_competitors(state, match):
    return {
        penalty["competitor_id"]
        for penalty in list_match_penalties(state, match["id"])
        if penalty["color"] in INTERRUPTING_COLORS
        and penalty["competitor_id"] in (match["a"], match["b"])
    }


def apply_yellow_deductions(state, match, gross_a, gross_b):
    match_id = match.get("id")
    if match_id is None:
        return gross_a, gross_b
    return (
        gross_a - sum_match_yellow_card_deductions(state, match_id, match["a"]),
        gross_b - sum_match_yellow_card_deductions(state, match_id, match["b"]),
    )
