"""Derive match deductions and imposed outcomes from current penalties."""

from app.tournaments.brackets.schemas.state import (
    BracketState,
    CompetitorId,
    MatchState,
    PenaltyState,
    PhaseName,
)

INTERRUPTING_COLORS = ("red", "black")


def require_card_deduction(penalty: PenaltyState) -> int:
    """Yellow and red cards always carry one. The database enforces it."""
    deduction = penalty["deduction"]
    assert deduction is not None
    return deduction


def list_match_penalties(state: BracketState, match_id: int | None) -> list[PenaltyState]:
    return [
        penalty
        for penalty in state.get("penalties") or []
        if penalty.get("match_id") == match_id
    ]


def sum_match_yellow_card_deductions(
    state: BracketState,
    match_id: int | None,
    competitor_id: CompetitorId,
) -> int:
    return sum(
        require_card_deduction(penalty)
        for penalty in list_match_penalties(state, match_id)
        if penalty["color"] == "yellow" and penalty["competitor_id"] == competitor_id
    )


def sum_match_red_card_deductions(
    state: BracketState,
    match_id: int | None,
    competitor_id: CompetitorId,
) -> int:
    return sum(
        require_card_deduction(penalty)
        for penalty in list_match_penalties(state, match_id)
        if penalty["color"] == "red" and penalty["competitor_id"] == competitor_id
    )


def sum_outside_match_red_card_deductions(
    state: BracketState,
    phase: PhaseName,
    competitor_id: CompetitorId,
) -> int:
    phase_id = (state.get("phase_ids") or {}).get(phase)
    if phase_id is None:
        return 0
    return sum(
        require_card_deduction(penalty)
        for penalty in state.get("penalties") or []
        if penalty["color"] == "red"
        and penalty["competitor_id"] == competitor_id
        and penalty.get("match_id") is None
        and penalty.get("phase_id") == phase_id
    )


def find_match_interrupting_competitors(
    state: BracketState,
    match: MatchState,
) -> set[CompetitorId]:
    return {
        penalty["competitor_id"]
        for penalty in list_match_penalties(state, match["id"])
        if penalty["color"] in INTERRUPTING_COLORS
        and penalty["competitor_id"] in (match["a"], match["b"])
    }


def apply_yellow_deductions(
    state: BracketState,
    match: MatchState,
    gross_a: int,
    gross_b: int,
) -> tuple[int, int]:
    match_id = match.get("id")
    if match_id is None:
        return gross_a, gross_b
    return (
        gross_a - sum_match_yellow_card_deductions(state, match_id, match["a"]),
        gross_b - sum_match_yellow_card_deductions(state, match_id, match["b"]),
    )
