"""Project staff drafts and audience-safe sporting results."""

from copy import deepcopy
from itertools import combinations
from app.tournaments.exceptions import RegistrationResourceNotFoundError
from app.tournaments.brackets.services.store import PHASE_KINDS
from app.tournaments.brackets.services.arena_allocation import reassign_draft_round_arenas
from app.tournaments.brackets.exceptions import BracketError
from app.tournaments.brackets.services.phases import finals, qualification, tie_break_calculations
from app.tournaments.brackets.services.phases.tie_break_sets import (
    rank_groups_for_tie_set,
    find_pending_tie_groups,
    find_resolved_group_order,
)
from app.tournaments.brackets.services.standings import calculate_standings


FIGHT_FIGURES = (
    "for",
    "against",
    "wins",
    "losses",
    "draws",
    "balance",
    "units",
    "first_bloods",
    "byes",
    "fights",
)


def list_bracket_discipline_options(settings):
    settings = settings or {}
    return [
        {
            **option,
            "match_time_limit_seconds": option.get("match_time_limit_seconds", 180),
        }
        for option in settings.get("disciplines", [])
    ]


def calculate_tag_standings(state, tag):
    rows = [
        row
        for row in calculate_standings(state, "qualification")
        if row["active"] and not row.get("disqualified") and tag in row.get("tags", [])
    ]
    if not rows:
        return rows
    top = [row for row in rows if row["units"] == rows[0]["units"]]
    roots = [item for item in state.get("tie_break_sets", []) if item.get("phase") == "tag_ties" and item.get("tag") == tag and item.get("previous_id") is None]
    if roots:
        matches = {match["id"]: match for round_data in state.get("tag_ties", []) for match in round_data["matches"]}
        expected = set(row["id"] for row in top) if len(top) > 1 else set()
        actual = [set(competitor_id for match_id in item["match_ids"] if match_id in matches for competitor_id in (matches[match_id]["a"], matches[match_id]["b"])) for item in roots]
        if len(actual) != 1 or actual[0] != expected:
            for row in rows:
                row["display_rank"] = None
                row["tie_needs_review"] = True
            return rows
    if len(top) < 2:
        return rows
    ids = {row["id"] for row in top}
    if any(item.get("phase") == "tag_ties" and item.get("tag") == tag for item in state.get("tie_break_sets", [])):
        try:
            resolved = find_resolved_group_order(state, "tag_ties", tag, ids)
        except BracketError as error:
            resolved = None
            if str(error).startswith("Current ties no longer match"):
                for row in rows:
                    row["display_rank"] = None
                    row["tie_needs_review"] = True
                return rows
        if resolved:
            by_id = {row["id"]: row for row in top}
            top = [by_id[competitor_id] for competitor_id in resolved]
            for index, row in enumerate(top, 1):
                row["display_rank"] = index
        else:
            for row in top:
                row["display_rank"] = 1
        return top + rows[len(top):]
    rounds = state.get("tag_ties") or []
    if not rounds or not all(round_data["closed"] for round_data in rounds):
        for row in top:
            row["display_rank"] = 1
        return rows
    matches = [
        match
        for round_data in rounds
        for match in round_data["matches"]
        if match["a"] in ids and match["b"] in ids
    ]
    expected = {frozenset(pair) for pair in combinations(ids, 2)}
    if (
        len(matches) != len(expected)
        or {frozenset((m["a"], m["b"])) for m in matches} != expected
        or not all(m.get("confirmed") for m in matches)
    ):
        for row in top:
            row["display_rank"] = 1
        return rows
    groups = tie_break_calculations.rank_tie_set_groups(state, "tag_ties", ids, matches)
    order = {competitor_id: index for index, group in enumerate(groups) for competitor_id in group}
    for row in top:
        row["display_rank"] = 1 + sum(len(group) for group in groups[:order[row["id"]]])
    return sorted(top, key=lambda row: order[row["id"]]) + rows[len(top) :]


def build_bracket_view(tournament, settings, row, state, staff=False):
    safe = deepcopy(state)
    tie_break_sets = safe.get("tie_break_sets", [])
    # The feasibility certificate is not an actual future fixture list.
    safe.pop("swiss_plan", None)
    if not staff:
        safe.pop("avoid_club_opponents", None)
        safe.pop("avoid_club_judges", None)
        safe.pop("tie_break_sets", None)
    if staff:
        # The reset control needs the explicit choice before we preview the default.
        if not safe["qualification"] and safe["qualification_round_count"] is not None:
            safe["configured_round_count"] = safe["qualification_round_count"]
        qualification.update_qualification_round_target(safe)
        option = get_discipline_settings(settings, state["discipline"])
        for phase in PHASE_KINDS:
            for draft in safe[phase]:
                if not draft["published"]:
                    reassign_draft_round_arenas(draft, safe, settings)
                    draft.update(
                        points=option["points"],
                        match_time_limit_seconds=option["match_time_limit_seconds"],
                        control_points=option["control_points"],
                        max_exchanges_per_match=option[
                            "max_exchanges_per_match_by_phase"
                        ].get(phase, option["max_exchanges_per_match"]),
                    )
    for phase in ("qualification_ties", "final_ties", "tag_ties"):
        safe.setdefault(phase, [])
    if not staff:
        if safe.get("qualification_early_finish"):
            safe["qualification_early_finish"].pop("actor", None)
        published_competitor_ids = set()
        for phase in (
            "qualification",
            "finals",
            "qualification_ties",
            "final_ties",
            "tag_ties",
        ):
            safe[phase] = [r for r in safe[phase] if r["published"]]
            for r in safe[phase]:
                if r.get("bye") is not None:
                    published_competitor_ids.add(r["bye"])
                r.pop("pairing_audit", None)
                if "arenas" in r:
                    r["arenas"] = [{"number": arena["number"]} for arena in r["arenas"]]
                for m in r["matches"]:
                    published_competitor_ids.update((m["a"], m["b"]))
                    m.pop("judge_club_conflict_count", None)
                    m.pop("judge_or_competitor_club_missing", None)
        safe["penalties"] = [
            {
                key: penalty[key]
                for key in (
                    "id",
                    "competitor_id",
                    "match_id",
                    "phase_id",
                    "color",
                    "deduction",
                    "issued_at",
                )
            }
            for penalty in safe.get("penalties") or []
            if penalty.get("competitor_id") in published_competitor_ids
        ]
        safe["participants"] = [
            {
                "id": p["id"],
                "name": p["name"],
                "club": p["club"],
                "active": p["active"],
                "disqualified": bool(p.get("disqualified")),
                "tags": list(p.get("tags") or []),
            }
            for p in safe["participants"]
            if p["id"] in published_competitor_ids
        ]
    else:
        for p in safe["participants"]:
            p.pop("publication_authorized", None)
            p.pop("birth_date", None)
    finals_configured = (settings or {}).get("finals_format") != "none"
    final_rows = calculate_standings(
        safe, "finals" if finals_configured else "qualification"
    )
    if safe["completed"] and safe.get("final_order"):
        if finals_configured:
            finalists = {row["id"] for row in final_rows}
            # Promoted athletes fought no final, so their final-phase figures are zero.
            final_rows += [
                {**row, **dict.fromkeys(FIGHT_FIGURES, 0)}
                for row in calculate_standings(safe, "qualification")
                if row["id"] in safe["final_order"] and row["id"] not in finalists
            ]
        published_order = {
            competitor_id: index
            for index, competitor_id in enumerate(safe["final_order"])
        }
        final_rows.sort(
            key=lambda row: (
                published_order.get(row["id"], len(published_order)),
                row["id"],
            )
        )
    final_rows = [row for row in final_rows if not row.get("disqualified")]
    projected = {
        "tournament": {
            "id": tournament.id,
            "name": tournament.name,
            "description": tournament.description,
            "location": tournament.location,
        },
        "disciplines": list_bracket_discipline_options(settings),
        "qualification_format": (settings or {}).get("qualification_format"),
        "finals_format": (settings or {}).get("finals_format"),
        "discipline": state.get("discipline"),
        "revision": row.revision if row else 0,
        **({"available_arenas": (settings or {}).get("arenas") or []} if staff else {}),
        "state": safe,
        "standings": calculate_standings(safe),
        "final_standings": final_rows,
        "round_standings": {
            f"{phase}-{r['number']}": [
                entry
                for entry in calculate_standings({**safe, phase: [r]}, phase)
                if entry["id"]
                in ({r["bye"]} | {i for m in r["matches"] for i in (m["a"], m["b"])})
            ]
            for phase in (
                "qualification",
                "finals",
                "qualification_ties",
                "final_ties",
                "tag_ties",
            )
            for r in safe[phase]
        },
    }
    if staff:
        manual_options = []
        can_generate = {"final_ties": False, "tag_ties": False}
        for phase in ("final_ties", "tag_ties"):
            try:
                pending = find_pending_tie_groups(safe, phase)
            except BracketError:
                continue
            can_generate[phase] = bool(pending)
            pending_ids = {previous_id for _, _, previous_id, _ in pending if previous_id is not None}
            for item in safe.get("tie_break_sets", []):
                if item["id"] in pending_ids:
                    groups = rank_groups_for_tie_set(safe, item)
                    manual_options.append({"id": item["id"], "phase": phase, "tag": item["tag"], "competitor_ids": [competitor_id for group in groups for competitor_id in group]})
        projected["manual_tie_options"] = manual_options
        finals_closed = safe["finals"] and all(r["closed"] for r in safe["finals"])
        groups = finals.find_finalist_promotion_groups(safe)[0] if finals_closed else []
        projected["promotion_tied_ids"] = [
            competitor_id
            for group in groups
            if len(group) > 1
            for competitor_id in group
        ]
        projected["tie_break_can_generate"] = can_generate
    tag_names = sorted(
        {
            tag
            for person in safe.get("participants") or []
            for tag in person.get("tags") or []
        }
    )
    public_match_ids = {match["id"] for round_data in safe["tag_ties"] for match in round_data["matches"]}
    visible_sets = [item for item in tie_break_sets if staff or set(item["match_ids"]) <= public_match_ids]
    tag_state = {**safe, "tie_break_sets": visible_sets}
    projected["tag_standings"] = {tag: calculate_tag_standings(tag_state, tag) for tag in tag_names}
    return projected


def get_discipline_settings(settings, discipline):
    for option in list_bracket_discipline_options(settings):
        if option["discipline"] == discipline:
            return option
    raise RegistrationResourceNotFoundError(
        "This discipline is not configured for the tournament."
    )


def get_discipline_points(settings, discipline):
    return get_discipline_settings(settings, discipline)["points"]
