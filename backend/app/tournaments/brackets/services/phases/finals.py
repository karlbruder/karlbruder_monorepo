"""Final generation, advancement, and result publication."""

from itertools import combinations, groupby

from app.tournaments.brackets.services.arena_allocation import assign_arenas_and_judges_to_round
from app.tournaments.brackets.exceptions import BracketError, fail
from app.tournaments.brackets.services.roster.eligibility import find_disqualified_competitor_ids
from app.tournaments.brackets.services.pairing.monomachia import (
    FINALIST_COUNT,
    build_four_finalist_round_robin_pairings,
)
from app.tournaments.brackets.services.state import create_match_state
from app.tournaments.brackets.services.standings import calculate_standings
from app.tournaments.brackets.services.phases.qualification import (
    is_qualification_complete,
    order_competitors_for_qualification_cut,
    update_qualification_round_target,
)
from app.tournaments.brackets.services.phases.tie_breaks import order_standings_with_resolved_ties
from app.tournaments.configuration.schemas.bracket_settings import ArenaRecord
from app.tournaments.brackets.schemas.state import BracketState, CompetitorId, PenaltyState
from collections.abc import Sequence


def add_finals_to_state(
    state: BracketState,
    *,
    arenas: list[ArenaRecord] | None = None,
    qualification_configured: bool = True,
    resolved_ids: Sequence[CompetitorId] | None = None,
) -> None:
    if state["finals"]:
        fail("The final phase has already been generated.")
    if qualification_configured:
        update_qualification_round_target(state)
        if not is_qualification_complete(state):
            fail("Complete all qualification rounds.")
        rows = order_standings_with_resolved_ties(state, "qualification", resolved_ids)
        rows = (
            sorted(
                rows[:FINALIST_COUNT],
                key=lambda row: (-row["units"], -row["first_bloods"], row["id"]),
            )
            + rows[FINALIST_COUNT:]
        )
    else:
        rows = [
            row
            for row in calculate_standings(state)
            if row["active"] and not row.get("disqualified")
        ]
    if len(rows) < FINALIST_COUNT:
        fail("The rules require four active finalists.")
    finals_pairings = build_four_finalist_round_robin_pairings(
        [row["id"] for row in rows[:FINALIST_COUNT]]
    )
    state["finals"] = [
        {
            "number": i + 1,
            "matches": [create_match_state(x, y) for x, y in pairs],
            "bye": None,
            "closed": False,
            "published": False,
        }
        for i, pairs in enumerate(finals_pairings)
    ]
    for draft in state["finals"]:
        assign_arenas_and_judges_to_round(
            draft,
            state["participants"],
            arenas,
            avoid_club_judges=state.get("avoid_club_judges", False),
        )


def collect_finalist_ids(state: BracketState) -> set[CompetitorId]:
    return {
        competitor_id
        for round_data in state["finals"]
        for match in round_data["matches"]
        for competitor_id in (match["a"], match["b"])
    }


def do_finalists_still_match_qualification(state: BracketState) -> bool:
    """Check the final against the cut. A finalist's black card changes nothing here.

    A card on a qualification match may predate the final or be recorded after it.
    Card timing is not stored, so accept the final if it matches the cut with or
    without each such card's effect on its match. The athlete stays disqualified.
    """
    penalties = state.get("penalties") or []
    linked = [
        index
        for index, penalty in enumerate(penalties)
        if penalty["color"] == "black" and penalty.get("match_id") is not None
    ]
    for count in range(len(linked) + 1):
        for ignored in combinations(linked, count):
            adjusted: list[PenaltyState] = [
                {**penalty, "match_id": None} if index in ignored else penalty
                for index, penalty in enumerate(penalties)
            ]
            if _are_finalists_matching_qualification_cut({**state, "penalties": adjusted}):
                return True
    return False


def _are_finalists_matching_qualification_cut(state: BracketState) -> bool:
    finalists = collect_finalist_ids(state)
    try:
        decided = order_competitors_for_qualification_cut(state, keep_ids=finalists)
        return {row["id"] for row in decided[: len(finalists)]} == finalists
    except BracketError:
        # The cut needs a staff order. Accept any choice among the tied athletes.
        rows = [
            row
            for row in calculate_standings(state, "qualification")
            if row["active"]
            and (not row.get("disqualified") or row["id"] in finalists)
        ]
        boundary_units = rows[len(finalists) - 1]["units"]
        must_qualify = {r["id"] for r in rows if r["units"] > boundary_units}
        tied = {r["id"] for r in rows if r["units"] == boundary_units}
        return must_qualify <= finalists <= must_qualify | tied


def find_finalist_promotion_groups(state: BracketState) -> tuple[list[list[CompetitorId]], int]:
    """Return the tied-on-points groups that can fill disqualified finalists' places."""
    finalists = collect_finalist_ids(state)
    vacancies = len(finalists & find_disqualified_competitor_ids(state))
    groups: list[list[CompetitorId]] = []
    if vacancies:
        rows = [
            row
            for row in calculate_standings(state, "qualification")
            if row["active"]
            and not row.get("disqualified")
            and row["id"] not in finalists
        ]
        for _, tied in groupby(rows, key=lambda row: row["units"]):
            if sum(map(len, groups)) >= vacancies:
                break
            groups.append([row["id"] for row in tied])
    return groups, vacancies


def order_promoted_finalists(
    state: BracketState,
    resolved_ids: Sequence[CompetitorId] | None = None,
) -> list[CompetitorId]:
    groups, vacancies = find_finalist_promotion_groups(state)
    promoted = []
    for group in groups:
        if len(group) > 1:
            selected = [i for i in resolved_ids or [] if i in group]
            if sorted(selected) != sorted(group):
                fail("Promoted places are tied. Staff must record the remaining order.")
            group = selected
        promoted.extend(group)
    return promoted[:vacancies]


def record_final_results_in_state(
    state: BracketState,
    *,
    finals_configured: bool = True,
    resolved_ids: Sequence[CompetitorId] | None = None,
) -> None:
    if finals_configured:
        if not state["finals"] or not all(r["closed"] for r in state["finals"]):
            fail("Close all three final rounds.")
        if state["qualification"] and not do_finalists_still_match_qualification(
            state
        ):
            fail(
                "Current qualifiers no longer match the generated final. Invalidate the final and generate it again."
            )
        rows = calculate_standings(state, "finals")
        if any(not r["active"] and not r.get("disqualified") for r in rows):
            fail(
                "A finalist is inactive or disqualified. Review their status before publication."
            )
        state["final_order"] = [
            row["id"] for row in order_standings_with_resolved_ties(state, "finals", resolved_ids)
        ] + order_promoted_finalists(state, resolved_ids)
    else:
        if not is_qualification_complete(state):
            fail("Complete all qualification rounds.")
        active_rows = order_standings_with_resolved_ties(state, "qualification", resolved_ids)
        inactive_rows = [
            row
            for row in calculate_standings(state, "qualification")
            if not row["active"] and not row.get("disqualified")
        ]
        state["final_order"] = [row["id"] for row in active_rows] + [
            row["id"] for row in inactive_rows
        ]
    state["completed"] = True
