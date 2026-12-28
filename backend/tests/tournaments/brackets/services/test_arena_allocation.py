from collections import Counter
from copy import deepcopy
from itertools import product
from random import Random

import pytest

from app.tournaments.brackets.services.arena_allocation import assign_arenas_and_judges_to_round, select_arenas
from app.tournaments.brackets.services.club_names import normalize_club_name, are_club_names_similar


def example(schools):
    participants = [
        {"id": str(index), "club": school}
        for index, school in enumerate(schools)
    ]
    matches = [
        {"id": str(index // 2), "a": str(index), "b": str(index + 1), "confirmed": False}
        for index in range(0, len(schools) - 1, 2)
    ]
    return {"matches": matches, "bye": None}, participants


def arenas_for(*schools):
    return [
        {"number": number, "club": school, "judge_name": f"Juiz {number}"}
        for number, school in enumerate(schools, start=1)
    ]


def test_selection_limits_and_old_tournaments():
    configured = arenas_for("Karlbrüder", "Stahlfechter", "Grifo de Fogo")
    settings = {"arenas": configured}
    assert select_arenas({}, None) == []
    assert select_arenas(settings, 2) == configured[:2]
    assert select_arenas(settings, None, [3, 1]) == [configured[0], configured[2]]
    assert select_arenas(settings, None, [2]) == [configured[1]]
    for invalid_numbers in ([], [1, 1], [4], [True]):
        with pytest.raises(ValueError):
            select_arenas(settings, None, invalid_numbers)
    with pytest.raises(ValueError):
        select_arenas(settings, 1, [1])
    for invalid in (None, 0, -1, 4, True):
        with pytest.raises(ValueError):
            select_arenas(settings, invalid)
    with pytest.raises(ValueError):
        select_arenas({}, 1)


def test_assigns_real_matches_once_and_balances_even_with_more_arenas():
    for match_count, arena_count in ((14, 3), (8, 3), (30, 7), (2, 6), (1, 1)):
        round_data, participants = example(["Wolfsherz", "Gladius"] * match_count)
        original = deepcopy(round_data["matches"])
        arenas = arenas_for(*(["Karlbrüder"] * arena_count))
        assign_arenas_and_judges_to_round(round_data, participants, arenas)
        counts = Counter(m["arena_number"] for m in round_data["matches"])
        loads = [counts[a["number"]] for a in arenas]
        assert sum(loads) == match_count
        assert max(loads) - min(loads) <= 1
        assert [m["id"] for m in round_data["matches"]] == [m["id"] for m in original]
        for before, after in zip(original, round_data["matches"]):
            assert all(after[k] == v for k, v in before.items())


def test_avoids_club_aliases_and_preserves_judge_snapshot():
    round_data, participants = example([
        "Kalbruder", "Karlbrüder Itapira",
        "Stalhfechet", "Stahlfechter/Rosa del Pueblo",
        "A COMPAGNIA", "Compaginia de Marte",
    ])
    arenas = arenas_for("Karlbrüder", "Stahlfechter", "Compagnia Di Marte")
    assign_arenas_and_judges_to_round(round_data, participants, arenas, avoid_club_judges=True)
    assert [m["judge_club_conflict_count"] for m in round_data["matches"]] == [0, 0, 0]
    assert len({m["arena_number"] for m in round_data["matches"]}) == 3
    arenas[0]["judge_name"] = "Outro juiz"
    assert round_data["arenas"][0]["judge_name"] == "Juiz 1"


def test_reports_unavoidable_conflicts_and_missing_clubs():
    round_data, participants = example(["Grifo de Fogo Bauru", "Grifo de fogo", "", "Gladius"])
    assign_arenas_and_judges_to_round(round_data, participants, arenas_for("Grifo de Fogo"))
    first, second = round_data["matches"]
    assert first["judge_club_conflict_count"] == 2
    assert not first["judge_or_competitor_club_missing"]
    assert second["judge_club_conflict_count"] == 0
    assert second["judge_or_competitor_club_missing"]
    assign_arenas_and_judges_to_round(round_data, participants, arenas_for(""))
    assert all(m["judge_or_competitor_club_missing"] for m in round_data["matches"])
    assert all(m["judge_club_conflict_count"] == 0 for m in round_data["matches"])


def test_assignment_is_globally_minimal_among_balanced_solutions():
    rng = Random(7)
    options = ["Karlbruder", "Kalbruder", "Stalhfechet", "A COMPAGNIA", "Grifo de Fogo", ""]
    for n, k in ((3, 2), (4, 3), (5, 3), (2, 4)):
        for _ in range(16):
            round_data, participants = example([rng.choice(options) for _ in range(2 * n)])
            arenas = arenas_for(*(rng.choice(options) for _ in range(k)))
            clubs = {p["id"]: normalize_club_name(p["club"]) for p in participants}
            judges = [normalize_club_name(a["club"]) for a in arenas]
            hits = [
                [sum(are_club_names_similar(clubs[m[side]], judge) for side in ("a", "b")) for judge in judges]
                for m in round_data["matches"]
            ]

            def objective(assignment):
                chosen = [hits[i][j] for i, j in enumerate(assignment)]
                return sum(c > 0 for c in chosen), sum(chosen)

            balanced = (
                assignment for assignment in product(range(k), repeat=n)
                if max(assignment.count(j) for j in range(k)) - min(assignment.count(j) for j in range(k)) <= 1
            )
            expected = min(map(objective, balanced))
            assign_arenas_and_judges_to_round(round_data, participants, arenas, avoid_club_judges=True)
            actual = tuple(m["arena_number"] - 1 for m in round_data["matches"])
            assert objective(actual) == expected
            snapshot = deepcopy(round_data)
            assign_arenas_and_judges_to_round(round_data, participants, arenas, avoid_club_judges=True)
            assert round_data == snapshot


def test_legacy_without_arenas_remains_unchanged():
    round_data, participants = example(["A", "B"])
    original = deepcopy(round_data)
    assign_arenas_and_judges_to_round(round_data, participants, [])
    assert round_data == original


def test_arena_selection_returns_stable_error_identifiers():
    from app.tournaments.brackets.services.arena_allocation import select_arenas

    with pytest.raises(ValueError, match="^arena_selection_conflict$"):
        select_arenas({"arenas": [{"number": 1}]}, 1, [1])
    with pytest.raises(ValueError, match="^invalid_arena_selection$"):
        select_arenas({"arenas": [{"number": 1}]}, None, [2])
    with pytest.raises(ValueError, match="^arenas_not_configured$"):
        select_arenas({}, 1)
    with pytest.raises(ValueError, match="^invalid_arena_count$"):
        select_arenas({"arenas": [{"number": 1}]}, 2)


def test_disabled_judge_preference_keeps_balanced_queues_and_reports_conflicts():
    draft, players = example(["Karlbrüder", "Karlbrüder", "Stahlfechter", "Stahlfechter"])
    arenas = arenas_for("Karlbrüder", "Stahlfechter")
    assign_arenas_and_judges_to_round(draft, players, arenas, avoid_club_judges=True)
    assert [m["arena_number"] for m in draft["matches"]] == [2, 1]
    assign_arenas_and_judges_to_round(draft, players, arenas, avoid_club_judges=False)
    assert [m["arena_number"] for m in draft["matches"]] == [1, 2]
    assert [m["judge_club_conflict_count"] for m in draft["matches"]] == [2, 2]
