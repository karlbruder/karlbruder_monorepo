"""Generate tie-break rounds and resolve phase rankings."""

from app.tournaments.brackets.exceptions import fail
from app.tournaments.brackets.services.standings import calculate_standings
from app.tournaments.brackets.services.phases.tie_break_sets import (
    find_resolved_group_order,
    validate_source_groups,
)
from app.tournaments.brackets.services.phases.qualification import (
    is_qualification_complete,
    order_competitors_for_qualification_cut,
)
from app.tournaments.brackets.services.phases.tie_break_calculations import (
    build_tie_rounds_from_groups,
    find_tag_tie_groups,
    find_tied_groups,
)
from app.tournaments.configuration.schemas.bracket_settings import ArenaRecord
from app.tournaments.brackets.schemas.state import (
    BracketState,
    CompetitorId,
    PhaseName,
    StandingRow,
)
from collections.abc import Sequence


def add_tie_rounds_to_state(
    state: BracketState,
    phase: PhaseName,
    *,
    arenas: list[ArenaRecord] | None = None,
) -> None:
    if phase == "qualification":
        fail("Qualification-cut ties are decided without extra matches.")
    if phase == "tag_ties":
        if state.get("tag_ties"):
            fail("Tie-break matches have already been generated.")
        if not is_qualification_complete(state):
            fail("Complete all qualification rounds.")
        groups = find_tag_tie_groups(state)
        if not groups:
            fail("There is no deciding tie in this phase.")
        state["tag_ties"] = build_tie_rounds_from_groups(state, groups, arenas)
        return
    key: PhaseName = "final_ties"
    if state[key]:
        fail("Tie-break matches have already been generated.")
    if not state[phase] or not all(r["closed"] for r in state[phase]):
        fail("Close the regular matches first.")
    groups = find_tied_groups(state, phase)
    if any(item.get("phase") == "final_ties" for item in state.get("tie_break_sets", [])):
        validate_source_groups(state, "final_ties")
    if not groups:
        fail("There is no deciding tie in this phase.")
    state[key] = build_tie_rounds_from_groups(state, groups, arenas)


def order_standings_with_resolved_ties(
    state: BracketState,
    phase: PhaseName,
    resolved_ids: Sequence[CompetitorId] | None = None,
) -> list[StandingRow]:
    if phase == "qualification":
        return order_competitors_for_qualification_cut(state, resolved_ids)
    rows = [
        r for r in calculate_standings(state, phase) if r["active"] and not r.get("disqualified")
    ]
    groups = find_tied_groups(state, phase)
    if not groups:
        return rows
    if any(item.get("phase") == "final_ties" for item in state.get("tie_break_sets", [])):
        for group in groups:
            ids = [competitor_id for _, competitor_id in group]
            ordered_ids = find_resolved_group_order(state, "final_ties", None, ids)
            if ordered_ids is None:
                fail("The tie-break is still tied. Resolve it before publication.")
            ordered = [next(row for row in rows if row["id"] == competitor_id) for competitor_id in ordered_ids]
            for (index, _), row in zip(group, ordered):
                rows[index] = row
        return rows
    key: PhaseName = "final_ties"
    if not state[key] or not all(r["closed"] for r in state[key]):
        fail(
            "There is a deciding tie. Generate and complete the tie-break matches first."
        )
    current_ids = {competitor_id for group in groups for _, competitor_id in group}
    generated_ids = {
        competitor_id
        for round_data in state[key]
        for match in round_data["matches"]
        for competitor_id in (match["a"], match["b"])
    }
    if current_ids != generated_ids:
        fail(
            "Current ties no longer match the generated tie-break. Invalidate the tie-break and generate it again."
        )
    tie_rows = {r["id"]: r for r in calculate_standings(state, key)}
    manual = list(resolved_ids or [])
    for group in groups:
        ids = [i for _, i in group]
        # Separate sporting ranking, never credits in the regular phase.
        if any(i not in tie_rows for i in ids):
            fail("The tie-break is incomplete.")
        ordered = []
        for units in sorted({tie_rows[i]["units"] for i in ids}, reverse=True):
            tied = [i for i in ids if tie_rows[i]["units"] == units]
            if len(tied) > 1:
                selected = [i for i in manual if i in tied]
                if sorted(selected) != sorted(tied) or len(selected) != len(tied):
                    fail(
                        "The tie-break ended in a tie. Staff must record the remaining order."
                    )
                tied = selected
            ordered.extend(next(row for row in rows if row["id"] == i) for i in tied)
        for (idx, _), row in zip(group, ordered):
            rows[idx] = row
    return rows
