"""Rank and schedule separate sets of deciding matches."""

from app.core.db.crud import list_objects
from app.core.db.bulk import bulk_delete_objects, bulk_update_objects
from app.tournaments.brackets.exceptions import BracketError, fail
from app.tournaments.brackets.services.roster.eligibility import find_disqualified_competitor_ids
from app.tournaments.brackets.services.standings import calculate_standings
from app.tournaments.brackets.services.phases.qualification import is_qualification_complete
from app.tournaments.brackets.services.phases.tie_break_calculations import (
    build_tie_rounds_from_groups,
    find_tied_groups,
    rank_tie_set_groups,
)
from app.tournaments.configuration.schemas.bracket_settings import ArenaRecord
from app.tournaments.brackets.schemas.state import (
    DECIDING_PHASES,
    BracketState,
    CompetitorId,
    MatchState,
    PendingTieGroup,
    PhaseName,
    SourceTieGroup,
    TieBreakPlan,
    TieBreakSet,
)
from collections.abc import Iterable
from sqlalchemy.orm import Session


def _find_source_tie_groups(state: BracketState, phase: PhaseName) -> list[SourceTieGroup]:
    if phase == "final_ties":
        if not state["finals"] or not all(r["closed"] for r in state["finals"]):
            fail("Close the regular matches first.")
        return [
            (None, [competitor_id for _, competitor_id in group])
            for group in find_tied_groups(state, "finals")
        ]
    if not is_qualification_complete(state):
        fail("Complete all qualification rounds.")
    rows = [
        row
        for row in calculate_standings(state, "qualification")
        if row["active"] and not row.get("disqualified")
    ]
    tags = sorted({tag for row in rows for tag in row.get("tags", [])})
    groups: list[SourceTieGroup] = []
    for tag in tags:
        tagged = [row for row in rows if tag in row.get("tags", [])]
        if len(tagged) > 1:
            first = [row["id"] for row in tagged if row["units"] == tagged[0]["units"]]
            if len(first) > 1:
                groups.append((tag, first))
    return groups


def _load_tie_set_matches(
    state: BracketState,
    tie_set: TieBreakSet,
    *,
    require_closed: bool = True,
) -> list[MatchState]:
    matches: dict[int | None, MatchState] = {}
    for round_data in state[tie_set["phase"]]:
        for match in round_data["matches"]:
            if match["id"] in tie_set["match_ids"]:
                if require_closed and not round_data["closed"]:
                    fail("Complete all matches in the tie-break first.")
                matches[match["id"]] = match
    if set(matches) != set(tie_set["match_ids"]):
        fail(
            "Current ties no longer match the generated tie-break. Invalidate the tie-break and generate it again."
        )
    return [matches[match_id] for match_id in tie_set["match_ids"]]


def rank_groups_for_tie_set(state: BracketState, tie_set: TieBreakSet) -> list[list[CompetitorId]]:
    matches = _load_tie_set_matches(state, tie_set)
    competitors = sorted(
        {competitor for match in matches for competitor in (match["a"], match["b"])}
    )
    groups = rank_tie_set_groups(state, tie_set["phase"], competitors, matches)
    order = tie_set.get("manual_order")
    if order is not None:
        if len(order) != len(competitors) or set(order) != set(competitors):
            fail(
                "Current ties no longer match the generated tie-break. Invalidate the tie-break and generate it again."
            )
        positions: dict[CompetitorId, int] = {competitor: index for index, competitor in enumerate(order)}
        if any(
            max(positions[i] for i in left) >= min(positions[i] for i in right)
            for left, right in zip(groups, groups[1:])
        ):
            fail(
                "Current ties no longer match the generated tie-break. Invalidate the tie-break and generate it again."
            )
        groups = [[competitor] for competitor in order]
    return groups


def _find_eligible_tie_set_members(
    state: BracketState,
    matches: list[MatchState],
) -> set[CompetitorId]:
    """Athletes of a set who can still be placed."""
    members = {c for match in matches for c in (match["a"], match["b"])}
    return members - find_disqualified_competitor_ids(state)


def validate_source_groups(
    state: BracketState,
    phase: PhaseName,
) -> tuple[list[SourceTieGroup], list[TieBreakSet]]:
    source_groups = _find_source_tie_groups(state, phase)
    sets = [item for item in state.get("tie_break_sets", []) if item["phase"] == phase]
    if not sets:
        if state[phase]:
            fail(
                "Current ties no longer match the generated tie-break. Invalidate the tie-break and generate it again."
            )
        return source_groups, sets
    roots = [item for item in sets if item["previous_id"] is None]
    actual: list[tuple[str | None, frozenset[CompetitorId]]] = []
    for item in roots:
        matches = _load_tie_set_matches(state, item, require_closed=False)
        ids = _find_eligible_tie_set_members(state, matches)
        if len(ids) > 1:
            actual.append((item["tag"], frozenset(ids)))
    if sorted(actual, key=str) != sorted(
        [(tag, frozenset(ids)) for tag, ids in source_groups], key=str
    ):
        fail(
            "Current ties no longer match the generated tie-break. Invalidate the tie-break and generate it again."
        )
    return source_groups, sets


def _find_pending_existing_tie_sets(
    state: BracketState,
    phase: PhaseName,
    sets: list[TieBreakSet],
) -> list[PendingTieGroup]:
    children = {item["previous_id"] for item in sets if item["previous_id"] is not None}
    pending: list[PendingTieGroup] = []
    closed_ids = {
        match["id"]
        for round_data in state[phase]
        if round_data["closed"]
        for match in round_data["matches"]
        if match.get("confirmed")
    }
    for item in sets:
        if not set(item["match_ids"]) <= closed_ids:
            continue
        blocked = find_disqualified_competitor_ids(state)
        groups = [
            [i for i in group if i not in blocked]
            for group in rank_groups_for_tie_set(state, item)
        ]
        if item["id"] in children:
            expected = {frozenset(group) for group in groups if len(group) > 1}
            child_groups = set()
            for child in sets:
                if child["previous_id"] == item["id"]:
                    matches = _load_tie_set_matches(state, child, require_closed=False)
                    members = _find_eligible_tie_set_members(state, matches)
                    if len(members) > 1:
                        child_groups.add(frozenset(members))
            if child_groups != expected:
                fail(
                    "Current ties no longer match the generated tie-break. Invalidate the tie-break and generate it again."
                )
        else:
            pending.extend(
                (item["tag"], group, item["id"], item["set_number"] + 1)
                for group in groups
                if len(group) > 1
            )
    return pending


def find_pending_tie_groups(state: BracketState, phase: PhaseName) -> list[PendingTieGroup]:
    if phase != "tag_ties":
        source_groups, sets = validate_source_groups(state, phase)
        if not sets:
            return [(tag, ids, None, 1) for tag, ids in source_groups]
        return _find_pending_existing_tie_sets(state, phase, sets)

    source_groups = _find_source_tie_groups(state, phase)
    sets = [item for item in state.get("tie_break_sets", []) if item["phase"] == phase]
    if not sets:
        if state[phase]:
            fail(
                "Current ties no longer match the generated tie-break. Invalidate the tie-break and generate it again."
            )
        return [(tag, ids, None, 1) for tag, ids in source_groups]
    pending: list[PendingTieGroup] = []
    for tag, ids in source_groups:
        tag_sets = [item for item in sets if item["tag"] == tag]
        if not tag_sets:
            pending.append((tag, ids, None, 1))
            continue
        roots = [item for item in tag_sets if item["previous_id"] is None]
        try:
            if len(roots) != 1:
                continue
            matches = _load_tie_set_matches(state, roots[0], require_closed=False)
            members = {
                competitor
                for match in matches
                for competitor in (match["a"], match["b"])
            }
            if members != set(ids):
                continue
            pending.extend(_find_pending_existing_tie_sets(state, phase, tag_sets))
        except BracketError:
            # A stale tag decision must not block an independent tag.
            continue
    return pending


def schedule_tie_break_matches(
    state: BracketState,
    phase: PhaseName,
    arenas: list[ArenaRecord] | None,
) -> list[TieBreakPlan]:
    pending = find_pending_tie_groups(state, phase)
    if not pending:
        fail("There is no deciding tie in this phase.")
    plans: list[TieBreakPlan] = []
    for tag, ids, previous_id, number in pending:
        rounds = build_tie_rounds_from_groups(state, [list(enumerate(ids))], arenas)
        matches = []
        for round_data in rounds:
            round_data["number"] = len(state[phase]) + 1
            state[phase].append(round_data)
            matches.extend(round_data["matches"])
        plans.append(
            {
                "tag": tag,
                "previous_id": previous_id,
                "set_number": number,
                "matches": matches,
            }
        )
    return plans


def find_resolved_group_order(
    state: BracketState,
    phase: PhaseName,
    tag: str | None,
    competitor_ids: Iterable[CompetitorId],
) -> list[CompetitorId] | None:
    """Return the decided order for one group, or None while it remains tied."""
    sets = [
        item
        for item in state.get("tie_break_sets", [])
        if item["phase"] == phase and item["tag"] == tag
    ]
    roots = [item for item in sets if item["previous_id"] is None]
    wanted = set(competitor_ids)
    matching = []
    for item in roots:
        matches = _load_tie_set_matches(state, item, require_closed=False)
        if _find_eligible_tie_set_members(state, matches) == wanted:
            matching.append(item)
    if len(matching) != 1:
        return None

    def resolve_tie_set_order(item: TieBreakSet) -> list[CompetitorId] | None:
        blocked = find_disqualified_competitor_ids(state)
        groups = [
            eligible
            for group in rank_groups_for_tie_set(state, item)
            if (eligible := [i for i in group if i not in blocked])
        ]
        children = [child for child in sets if child["previous_id"] == item["id"]]
        expected_children = {frozenset(group) for group in groups if len(group) > 1}
        actual_children = []
        for child in children:
            matches = _load_tie_set_matches(state, child, require_closed=False)
            members = _find_eligible_tie_set_members(state, matches)
            if len(members) > 1:
                actual_children.append(frozenset(members))
        if (
            len(actual_children) != len(set(actual_children))
            or not set(actual_children) <= expected_children
        ):
            fail(
                "Current ties no longer match the generated tie-break. Invalidate the tie-break and generate it again."
            )
        ordered = []
        for group in groups:
            if len(group) == 1:
                ordered.extend(group)
                continue
            candidates = []
            for child in children:
                matches = _load_tie_set_matches(state, child, require_closed=False)
                if _find_eligible_tie_set_members(state, matches) == set(group):
                    candidates.append(child)
            if len(candidates) != 1:
                return None
            subgroup = resolve_tie_set_order(candidates[0])
            if subgroup is None:
                return None
            ordered.extend(subgroup)
        return ordered

    return resolve_tie_set_order(matching[0])


def invalidate_manual_tie_orders(
    session: Session,
    state: BracketState,
    source_phase: str | None,
    competitor_ids: Iterable[CompetitorId],
    match_id: int | None = None,
) -> None:
    """Clear decisions whose inputs changed while retaining all matches."""
    from app.tournaments.brackets.models import TieBreak, TieBreakPlacement

    phases = {
        "qualification": {"final_ties", "tag_ties"},
        "qualification_ties": {"final_ties", "tag_ties"},
        "finals": {"final_ties"},
        "final_ties": {"final_ties"},
        "tag_ties": {"tag_ties"},
        "black": {"final_ties", "tag_ties"},
    }.get(source_phase or "", set())
    sets = [item for item in state.get("tie_break_sets", []) if item["phase"] in phases]
    match_map = {
        match["id"]: match
        for phase in DECIDING_PHASES
        for round_data in state[phase]
        for match in round_data["matches"]
    }
    affected = set()
    for item in sets:
        if source_phase in ("final_ties", "tag_ties") and match_id is not None:
            if match_id in item["match_ids"]:
                affected.add(item["id"])
        elif any(
            set(competitor_ids) & {match_map[match_id]["a"], match_map[match_id]["b"]}
            for match_id in item["match_ids"]
            if match_id in match_map
        ):
            affected.add(item["id"])
    while True:
        descendants = {item["id"] for item in sets if item["previous_id"] in affected}
        if descendants <= affected:
            break
        affected.update(descendants)
    if not affected:
        return
    bulk_delete_objects(session, TieBreakPlacement, TieBreakPlacement.tie_break_id.in_(affected))
    bulk_update_objects(
        session,
        list_objects(session, TieBreak, TieBreak.id.in_(affected)),
        {"manual_resolution_confirmed": False},
    )
    for item in sets:
        if item["id"] in affected:
            item["manual_order"] = None
