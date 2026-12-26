"""Rank and schedule separate sets of deciding matches."""

from app.tournaments.brackets.exceptions import BracketError, fail
from app.tournaments.brackets.services.roster.eligibility import disqualified_ids
from app.tournaments.brackets.services.standings import standings
from app.tournaments.brackets.services.phases.qualification import qualification_complete
from app.tournaments.brackets.services.phases.tie_break_calculations import (
    build_tie_rounds_from_groups,
    tie_groups,
    tie_set_groups,
)


def _source_groups(state, phase):
    if phase == "final_ties":
        if not state["finals"] or not all(r["closed"] for r in state["finals"]):
            fail("Close the regular matches first.")
        return [
            (None, [competitor_id for _, competitor_id in group])
            for group in tie_groups(state, "finals")
        ]
    if not qualification_complete(state):
        fail("Complete all qualification rounds.")
    rows = [
        row
        for row in standings(state, "qualification")
        if row["active"] and not row.get("disqualified")
    ]
    tags = sorted({tag for row in rows for tag in row.get("tags", [])})
    groups = []
    for tag in tags:
        tagged = [row for row in rows if tag in row.get("tags", [])]
        if len(tagged) > 1:
            first = [row["id"] for row in tagged if row["units"] == tagged[0]["units"]]
            if len(first) > 1:
                groups.append((tag, first))
    return groups


def _matches_for_set(state, tie_set, *, require_closed=True):
    matches = {}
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


def groups_for_set(state, tie_set):
    matches = _matches_for_set(state, tie_set)
    competitors = sorted(
        {competitor for match in matches for competitor in (match["a"], match["b"])}
    )
    groups = tie_set_groups(state, tie_set["phase"], competitors, matches)
    order = tie_set.get("manual_order")
    if order is not None:
        if len(order) != len(competitors) or set(order) != set(competitors):
            fail(
                "Current ties no longer match the generated tie-break. Invalidate the tie-break and generate it again."
            )
        positions = {competitor: index for index, competitor in enumerate(order)}
        if any(
            max(positions[i] for i in left) >= min(positions[i] for i in right)
            for left, right in zip(groups, groups[1:])
        ):
            fail(
                "Current ties no longer match the generated tie-break. Invalidate the tie-break and generate it again."
            )
        groups = [[competitor] for competitor in order]
    return groups


def _eligible_members(state, matches):
    """Athletes of a set who can still be placed."""
    members = {c for match in matches for c in (match["a"], match["b"])}
    return members - disqualified_ids(state)


def validate_source_groups(state, phase):
    source_groups = _source_groups(state, phase)
    sets = [item for item in state.get("tie_break_sets", []) if item["phase"] == phase]
    if not sets:
        if state[phase]:
            fail(
                "Current ties no longer match the generated tie-break. Invalidate the tie-break and generate it again."
            )
        return source_groups, sets
    roots = [item for item in sets if item["previous_id"] is None]
    actual = []
    for item in roots:
        matches = _matches_for_set(state, item, require_closed=False)
        ids = _eligible_members(state, matches)
        if len(ids) > 1:
            actual.append((item["tag"], frozenset(ids)))
    if sorted(actual, key=str) != sorted(
        [(tag, frozenset(ids)) for tag, ids in source_groups], key=str
    ):
        fail(
            "Current ties no longer match the generated tie-break. Invalidate the tie-break and generate it again."
        )
    return source_groups, sets


def _pending_existing(state, phase, sets):
    children = {item["previous_id"] for item in sets if item["previous_id"] is not None}
    pending = []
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
        blocked = disqualified_ids(state)
        groups = [
            [i for i in group if i not in blocked]
            for group in groups_for_set(state, item)
        ]
        if item["id"] in children:
            expected = {frozenset(group) for group in groups if len(group) > 1}
            child_groups = set()
            for child in sets:
                if child["previous_id"] == item["id"]:
                    matches = _matches_for_set(state, child, require_closed=False)
                    members = _eligible_members(state, matches)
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


def pending_groups(state, phase):
    if phase != "tag_ties":
        source_groups, sets = validate_source_groups(state, phase)
        if not sets:
            return [(tag, ids, None, 1) for tag, ids in source_groups]
        return _pending_existing(state, phase, sets)

    source_groups = _source_groups(state, phase)
    sets = [item for item in state.get("tie_break_sets", []) if item["phase"] == phase]
    if not sets:
        if state[phase]:
            fail(
                "Current ties no longer match the generated tie-break. Invalidate the tie-break and generate it again."
            )
        return [(tag, ids, None, 1) for tag, ids in source_groups]
    pending = []
    for tag, ids in source_groups:
        tag_sets = [item for item in sets if item["tag"] == tag]
        if not tag_sets:
            pending.append((tag, ids, None, 1))
            continue
        roots = [item for item in tag_sets if item["previous_id"] is None]
        try:
            if len(roots) != 1:
                continue
            matches = _matches_for_set(state, roots[0], require_closed=False)
            members = {
                competitor
                for match in matches
                for competitor in (match["a"], match["b"])
            }
            if members != set(ids):
                continue
            pending.extend(_pending_existing(state, phase, tag_sets))
        except BracketError:
            # A stale tag decision must not block an independent tag.
            continue
    return pending


def schedule(state, phase, arenas):
    pending = pending_groups(state, phase)
    if not pending:
        fail("There is no deciding tie in this phase.")
    plans = []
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


def resolved_group_order(state, phase, tag, competitor_ids):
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
        matches = _matches_for_set(state, item, require_closed=False)
        if _eligible_members(state, matches) == wanted:
            matching.append(item)
    if len(matching) != 1:
        return None

    def resolve(item):
        blocked = disqualified_ids(state)
        groups = [
            eligible
            for group in groups_for_set(state, item)
            if (eligible := [i for i in group if i not in blocked])
        ]
        children = [child for child in sets if child["previous_id"] == item["id"]]
        expected_children = {frozenset(group) for group in groups if len(group) > 1}
        actual_children = []
        for child in children:
            matches = _matches_for_set(state, child, require_closed=False)
            members = _eligible_members(state, matches)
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
                matches = _matches_for_set(state, child, require_closed=False)
                if _eligible_members(state, matches) == set(group):
                    candidates.append(child)
            if len(candidates) != 1:
                return None
            subgroup = resolve(candidates[0])
            if subgroup is None:
                return None
            ordered.extend(subgroup)
        return ordered

    return resolve(matching[0])


def invalidate_manual_orders(
    session, state, source_phase, competitor_ids, match_id=None
):
    """Clear decisions whose inputs changed while retaining all matches."""
    from sqlalchemy import delete, select
    from app.tournaments.brackets.models import TieBreak, TieBreakPlacement

    phases = {
        "qualification": {"final_ties", "tag_ties"},
        "qualification_ties": {"final_ties", "tag_ties"},
        "finals": {"final_ties"},
        "final_ties": {"final_ties"},
        "tag_ties": {"tag_ties"},
        "black": {"final_ties", "tag_ties"},
    }.get(source_phase, set())
    sets = [item for item in state.get("tie_break_sets", []) if item["phase"] in phases]
    match_map = {
        match["id"]: match
        for phase in ("final_ties", "tag_ties")
        for round_data in state.get(phase, [])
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
    session.execute(
        delete(TieBreakPlacement).where(TieBreakPlacement.tie_break_id.in_(affected))
    )
    for item in session.scalars(select(TieBreak).where(TieBreak.id.in_(affected))):
        item.manual_resolution_confirmed = False
    for item in sets:
        if item["id"] in affected:
            item["manual_order"] = None
