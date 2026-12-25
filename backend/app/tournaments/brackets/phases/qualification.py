"""Qualification completion and finalist cut calculations."""

from ..bracket_errors import fail
from ..matches.scoring import first_blood_competitor
from ..pairing.monomachia import FINALIST_COUNT
from ..standings import standings


def qualification_complete(state):
    return (
        bool(state["qualification"])
        and all(round_["closed"] for round_ in state["qualification"])
        and (
            bool(state.get("qualification_early_finish"))
            or len(state["qualification"]) == state["qualification_round_count"]
        )
    )


def qualification_score_difference(state, competitor_id):
    total = 0
    for round_data in state.get("qualification") or []:
        for match_data in round_data.get("matches") or []:
            if not match_data.get("confirmed"):
                continue
            if match_data.get("outcome", "normal") != "normal":
                continue
            if competitor_id == match_data["a"]:
                total += match_data["score_a"] - match_data["score_b"]
            elif competitor_id == match_data["b"]:
                total += match_data["score_b"] - match_data["score_a"]
    return total


def qualification_first_bloods(state, competitor_id):
    total = 0
    for round_data in state.get("qualification") or []:
        for match_data in round_data.get("matches") or []:
            if (
                match_data.get("confirmed")
                and first_blood_competitor(match_data) == competitor_id
            ):
                total += 1
    return total


def _participant_birth_date(state, competitor_id):
    for person in state.get("participants") or []:
        if person["id"] == competitor_id:
            return person.get("birth_date")
    return None


def _order_qualification_cut_group(state, rows, group, resolved_ids):
    ordered = sorted(
        (rows[index] for index, _ in group),
        key=lambda row: (
            -qualification_score_difference(state, row["id"]),
            -qualification_first_bloods(state, row["id"]),
        ),
    )
    remaining = []
    start = 0
    while start < len(ordered):
        end = start + 1
        current = (
            qualification_score_difference(state, ordered[start]["id"]),
            qualification_first_bloods(state, ordered[start]["id"]),
        )
        while (
            end < len(ordered)
            and (
                qualification_score_difference(state, ordered[end]["id"]),
                qualification_first_bloods(state, ordered[end]["id"]),
            )
            == current
        ):
            end += 1
        tied = ordered[start:end]
        if len(tied) == 1:
            remaining.extend(tied)
        else:
            dates = [_participant_birth_date(state, row["id"]) for row in tied]
            if all(dates) and len(set(dates)) == len(dates):
                remaining.extend(
                    sorted(
                        tied, key=lambda row: _participant_birth_date(state, row["id"])
                    )
                )
            else:
                tied_ids = [row["id"] for row in tied]
                manual = [
                    competitor_id
                    for competitor_id in resolved_ids
                    if competitor_id in tied_ids
                ]
                if sorted(manual) != sorted(tied_ids) or len(manual) != len(tied_ids):
                    fail(
                        "The qualification cut is still tied. Staff must record the remaining order."
                    )
                remaining.extend(
                    next(row for row in tied if row["id"] == competitor_id)
                    for competitor_id in manual
                )
        start = end
    return remaining


def qualification_cut_order(state, resolved_ids=None, *, keep_ids=frozenset()):
    """Order eligible athletes. ``keep_ids`` stay ranked despite a black card."""
    rows = [
        row
        for row in standings(state, "qualification")
        if row["active"] and (not row.get("disqualified") or row["id"] in keep_ids)
    ]
    grouped = {}
    for index, row in enumerate(rows):
        grouped.setdefault(row["units"], []).append((index, row["id"]))
    manual = list(resolved_ids or [])
    for group in grouped.values():
        if len(group) > 1 and group[0][0] < FINALIST_COUNT <= group[-1][0]:
            ordered = _order_qualification_cut_group(state, rows, group, manual)
            for (index, _), row in zip(group, ordered):
                rows[index] = row
    return rows
