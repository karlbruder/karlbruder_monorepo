"""Shared tie-break ranking and round construction."""

from itertools import combinations

from app.tournaments.brackets.services.arena_allocation import assign_arenas_and_judges_to_round
from app.tournaments.brackets.exceptions import fail
from app.tournaments.brackets.services.state import create_match_state
from app.tournaments.brackets.services.standings import calculate_standings
from app.tournaments.configuration.schemas.bracket_settings import ArenaRecord
from app.tournaments.brackets.schemas.state import (
    BracketState,
    CompetitorId,
    MatchState,
    PhaseName,
    RoundState,
    TieGroup,
)
from collections.abc import Iterable


def find_tied_groups(state: BracketState, phase: PhaseName) -> list[TieGroup]:
    rows = [
        r for r in calculate_standings(state, phase) if r["active"] and not r.get("disqualified")
    ]
    grouped: dict[int, TieGroup] = {}
    for i, row in enumerate(rows):
        grouped.setdefault(row["units"], []).append((i, row["id"]))
    if phase == "qualification":
        return []
    return [group for group in grouped.values() if len(group) > 1]


def find_tag_tie_groups(state: BracketState) -> list[TieGroup]:
    groups: list[TieGroup] = []
    tag_names = sorted(
        {
            tag
            for person in state.get("participants") or []
            for tag in person.get("tags") or []
        }
    )
    qualification_rows = {
        row["id"]: row
        for row in calculate_standings(state, "qualification")
        if row["active"] and not row.get("disqualified")
    }
    for tag in tag_names:
        tagged = [
            qualification_rows[person["id"]]
            for person in state.get("participants") or []
            if tag in (person.get("tags") or []) and person["id"] in qualification_rows
        ]
        tagged.sort(key=lambda row: (-row["units"], -row["first_bloods"], row["id"]))
        if len(tagged) > 1 and tagged[0]["units"] == tagged[1]["units"]:
            groups.append(
                [
                    (index, row["id"])
                    for index, row in enumerate(tagged)
                    if row["units"] == tagged[0]["units"]
                ]
            )
    return groups


def rank_tie_set_groups(
    state: BracketState,
    phase: PhaseName,
    competitor_ids: Iterable[CompetitorId],
    matches: list[MatchState],
) -> list[list[CompetitorId]]:
    """Rank a single complete set without adding its points to other phases."""
    competitor_ids = list(competitor_ids)
    if len(competitor_ids) < 2 or len(set(competitor_ids)) != len(competitor_ids):
        fail("A tie-break requires at least two distinct athletes.")
    expected = {frozenset(pair) for pair in combinations(competitor_ids, 2)}
    actual = [frozenset((match["a"], match["b"])) for match in matches]
    if len(actual) != len(expected) or set(actual) != expected:
        fail("The tie-break matches do not match the tied athletes.")
    if not all(match.get("confirmed") for match in matches):
        fail("Complete all matches in the tie-break first.")
    single = state.copy()
    single[phase] = [{"number": 1, "matches": matches, "bye": None, "closed": False, "published": False}]
    result = calculate_standings(single, phase)
    groups: list[list[CompetitorId]] = []
    last_units = None
    for row in result:
        if not groups or row["units"] != last_units:
            groups.append([])
            last_units = row["units"]
        groups[-1].append(row["id"])
    return groups


def build_tie_rounds_from_groups(
    state: BracketState,
    groups: list[TieGroup],
    arenas: list[ArenaRecord] | None,
) -> list[RoundState]:
    rounds: list[RoundState] = []
    for group in groups:
        ids: list[CompetitorId | None] = [i for _, i in group]
        if len(ids) % 2:
            ids.append(None)
        for n in range(len(ids) - 1):
            if n >= len(rounds):
                rounds.append(
                    {
                        "number": n + 1,
                        "matches": [],
                        "bye": None,
                        "closed": False,
                        "published": False,
                    }
                )
            for a, b in zip(ids[: len(ids) // 2], reversed(ids[len(ids) // 2 :])):
                if a is not None and b is not None:
                    rounds[n]["matches"].append(create_match_state(a, b))
            ids = [ids[0], ids[-1], *ids[1:-1]]
    for draft in rounds:
        assign_arenas_and_judges_to_round(
            draft,
            state["participants"],
            arenas,
            avoid_club_judges=state.get("avoid_club_judges", False),
        )
    return rounds
