"""Allocate completed pairings to balanced arena queues without changing opponents."""

from functools import lru_cache

from app.tournaments.brackets.exceptions import BracketError, BracketInputError
from app.tournaments.brackets.services.club_names import normalize_club_name, are_club_names_similar
from app.tournaments.configuration.schemas.bracket_settings import (
    ArenaRecord,
    BracketSettingsRecord,
)
from app.tournaments.brackets.schemas.state import SIDES, BracketState, Participant, RoundState


def select_arenas(
    settings: BracketSettingsRecord,
    count: int | None,
    numbers: list[int] | None = None,
) -> list[ArenaRecord]:
    """Select configured arenas and retain count-only requests for existing clients."""
    configured = settings.get("arenas") or []
    if numbers is not None:
        if count is not None:
            raise BracketInputError("arena_selection_conflict")
        available = {arena["number"]: arena for arena in configured}
        if (
            not numbers
            or len(numbers) != len(set(numbers))
            or any(
                not isinstance(number, int)
                or isinstance(number, bool)
                or number not in available
                for number in numbers
            )
        ):
            raise BracketInputError("invalid_arena_selection")
        return [arena.copy() for arena in configured if arena["number"] in numbers]
    if not configured:
        if count is not None:
            raise BracketError("arenas_not_configured")
        return []
    if (
        not isinstance(count, int)
        or isinstance(count, bool)
        or not 1 <= count <= len(configured)
    ):
        raise BracketInputError("invalid_arena_count")
    return [arena.copy() for arena in configured[:count]]


def assign_arenas_and_judges_to_round(
    round_data: RoundState,
    participants: list[Participant],
    arenas: list[ArenaRecord] | None,
    *,
    avoid_club_judges: bool = False,
) -> None:
    """Minimize the number of conflicting matches, then conflicting athletes.

    Every arena gets floor(M/K) or ceil(M/K) matches. Dummy assignments
    consume only optional slots, leaving all mandatory slots occupied. A
    cyclic preference breaks equivalent costs without sacrificing either
    conflict objective. The match order remains the original pairing order.
    """
    if not arenas:
        return

    from scipy.optimize import linear_sum_assignment

    matches = round_data["matches"]
    total, count = len(matches), len(arenas)
    snapshot: list[ArenaRecord] = []
    for arena in arenas:
        record: ArenaRecord = {
            "number": arena["number"],
            "club": arena.get("club") or "",
            "judge_name": arena.get("judge_name") or "",
        }
        if arena.get("name"):
            record["name"] = arena["name"]
        snapshot.append(record)
    round_data["arenas"] = snapshot
    if not total:
        return

    normal = lru_cache(maxsize=None)(normalize_club_name)
    clubs = {p["id"]: normal(p.get("club") or "") for p in participants}
    judges = [normal(arena["club"]) for arena in snapshot]
    conflicts = [
        [
            sum(are_club_names_similar(clubs.get(m[side], ""), judge) for side in SIDES)
            for judge in judges
        ]
        for m in matches
    ]

    base, extra = divmod(total, count)
    slots = [(j, False) for j in range(count) for _ in range(base)]
    if extra:
        slots.extend((j, True) for j in range(count))

    # One conflict-free match dominates any possible change in athlete
    # conflicts, and one athlete conflict dominates all cyclic tie costs.
    tie_scale = total * max(0, count - 1) + 1

    def calculate_judge_conflict_cost(i: int, j: int) -> int:
        hits = conflicts[i][j] if avoid_club_judges else 0
        return (int(hits > 0) * (2 * total + 1) + hits) * tie_scale + (
            j - i % count
        ) % count

    costs = [[calculate_judge_conflict_cost(i, j) for j, _ in slots] for i in range(total)]
    forbidden = total * max(max(row) for row in costs) + 1
    costs.extend(
        [
            [0 if optional else forbidden for _, optional in slots]
            for _ in range(len(slots) - total)
        ]
    )
    rows, columns = linear_sum_assignment(costs)

    for i, slot in zip(rows, columns):
        if i >= total:
            continue
        j, _ = slots[slot]
        m = matches[i]
        m["arena_number"] = snapshot[j]["number"]
        m["judge_club_conflict_count"] = conflicts[i][j]
        m["judge_or_competitor_club_missing"] = not judges[j] or any(
            not clubs.get(m[side], "") for side in SIDES
        )


def reassign_draft_round_arenas(
    draft: RoundState,
    state: BracketState,
    settings: BracketSettingsRecord,
) -> None:
    """Keep the selected numbers while applying current judges to a draft."""
    selected = {arena["number"] for arena in draft.get("arenas", [])}
    if not selected:
        return
    arenas = [
        arena for arena in settings.get("arenas", []) if arena["number"] in selected
    ]
    if arenas:
        assign_arenas_and_judges_to_round(
            draft,
            state["participants"],
            arenas,
            avoid_club_judges=state.get("avoid_club_judges", False),
        )
    else:
        draft.pop("arenas", None)
        for match in draft["matches"]:
            match.pop("arena_number", None)
            match.pop("judge_club_conflict_count", None)
            match.pop("judge_or_competitor_club_missing", None)
