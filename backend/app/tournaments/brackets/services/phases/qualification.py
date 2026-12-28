"""Qualification round target, completion, and finalist cut."""

from datetime import datetime, timezone

from app.tournaments.brackets.exceptions import fail_input
from app.tournaments.brackets.exceptions import fail
from app.tournaments.brackets.services.matches.scoring import find_first_blood_competitor
from app.tournaments.brackets.services.pairing.monomachia import FINALIST_COUNT
from app.tournaments.brackets.services.standings import calculate_standings
from collections.abc import Sequence, Set as AbstractSet
from app.tournaments.brackets.schemas.state import BracketState, CompetitorId, StandingRow, TieGroup
from datetime import date


def update_qualification_round_target(state: BracketState) -> None:
    """Use the configured count, or calculate the default before qualification."""
    rounds = state["qualification"]
    if state["completed"] or state["finals"] or state.get("qualification_ties"):
        return
    if state.get("qualification_round_count") is not None:
        return
    size = state.get("capacity")
    if size is None or size < 2:
        state["qualification_round_count"] = None
        return
    state["qualification_round_count"] = max((size - 1).bit_length(), len(rounds))


def finish_qualification_early_in_state(
    state: BracketState,
    *,
    confirmed: bool,
    actor: str,
) -> None:
    if not confirmed:
        fail_input("Confirm the early end of qualification.")
    if (
        state["completed"]
        or state["finals"]
        or state.get("qualification_ties")
        or state.get("qualification_early_finish")
    ):
        fail("Qualification has already ended.")
    rounds = state["qualification"]
    if not rounds or not all(round_["closed"] for round_ in rounds):
        fail("Close the current round before ending qualification.")
    update_qualification_round_target(state)
    if (
        not state["qualification_round_count"]
        or len(rounds) >= state["qualification_round_count"]
    ):
        fail("Qualification has completed the planned rounds.")
    state["qualification_early_finish"] = {
        "actor": actor,
        "at": datetime.now(timezone.utc).isoformat(),
        "completed_rounds": len(rounds),
        "planned_rounds": state["qualification_round_count"],
    }
    state.pop("swiss_plan", None)


def is_qualification_complete(state: BracketState) -> bool:
    return (
        bool(state["qualification"])
        and all(round_["closed"] for round_ in state["qualification"])
        and (
            bool(state.get("qualification_early_finish"))
            or len(state["qualification"]) == state["qualification_round_count"]
        )
    )


def calculate_qualification_score_difference(
    state: BracketState,
    competitor_id: CompetitorId,
) -> int:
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


def count_qualification_first_bloods(state: BracketState, competitor_id: CompetitorId) -> int:
    total = 0
    for round_data in state.get("qualification") or []:
        for match_data in round_data.get("matches") or []:
            if (
                match_data.get("confirmed")
                and find_first_blood_competitor(match_data) == competitor_id
            ):
                total += 1
    return total


def _find_participant_birth_date(state: BracketState, competitor_id: CompetitorId) -> date | None:
    for person in state.get("participants") or []:
        if person["id"] == competitor_id:
            return person.get("birth_date")
    return None


def _order_tied_group_at_qualification_cut(
    state: BracketState,
    rows: list[StandingRow],
    group: TieGroup,
    resolved_ids: Sequence[CompetitorId],
) -> list[StandingRow]:
    ordered = sorted(
        (rows[index] for index, _ in group),
        key=lambda row: (
            -calculate_qualification_score_difference(state, row["id"]),
            -count_qualification_first_bloods(state, row["id"]),
        ),
    )
    remaining = []
    start = 0
    while start < len(ordered):
        end = start + 1
        current = (
            calculate_qualification_score_difference(state, ordered[start]["id"]),
            count_qualification_first_bloods(state, ordered[start]["id"]),
        )
        while (
            end < len(ordered)
            and (
                calculate_qualification_score_difference(state, ordered[end]["id"]),
                count_qualification_first_bloods(state, ordered[end]["id"]),
            )
            == current
        ):
            end += 1
        tied = ordered[start:end]
        if len(tied) == 1:
            remaining.extend(tied)
        else:
            dates = [_find_participant_birth_date(state, row["id"]) for row in tied]
            known = [born for born in dates if born]
            if len(known) == len(dates) and len(set(known)) == len(known):
                remaining.extend(row for _, row in sorted(zip(known, tied), key=lambda pair: pair[0]))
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


def order_competitors_for_qualification_cut(
    state: BracketState,
    resolved_ids: Sequence[CompetitorId] | None = None,
    *,
    keep_ids: AbstractSet[CompetitorId] = frozenset(),
) -> list[StandingRow]:
    """Order eligible athletes. ``keep_ids`` stay ranked despite a black card."""
    rows = [
        row
        for row in calculate_standings(state, "qualification")
        if row["active"] and (not row.get("disqualified") or row["id"] in keep_ids)
    ]
    grouped: dict[int, TieGroup] = {}
    for index, row in enumerate(rows):
        grouped.setdefault(row["units"], []).append((index, row["id"]))
    manual = list(resolved_ids or [])
    for group in grouped.values():
        if len(group) > 1 and group[0][0] < FINALIST_COUNT <= group[-1][0]:
            ordered = _order_tied_group_at_qualification_cut(state, rows, group, manual)
            for (index, _), row in zip(group, ordered):
                rows[index] = row
    return rows
