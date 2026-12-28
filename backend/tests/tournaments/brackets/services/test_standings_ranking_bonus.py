import pytest

from app.tournaments.brackets.services.standings import calculate_standings
from app.tournaments.brackets.services.state import create_bracket_state, create_match_state


@pytest.mark.parametrize(
    ("score_a", "score_b", "winner", "winner_units"),
    [
        (10, -1, "a", 82),
        (-1, 10, "b", 82),
        (0, -1, "a", 42),
        (-1, -2, "a", 42),
        (7, 4, "a", 54),
        (21, -1, "a", 126),
        (24, 0, "a", 126),
    ],
)
def test_victory_bonus_floors_negative_scores_and_is_capped(score_a, score_b, winner, winner_units):
    state = create_bracket_state({"limbs": 1, "torso": 3, "head": 3})
    state["participants"] = [
        {"id": player, "name": player, "club": "", "active": True}
        for player in ("a", "b")
    ]
    match = create_match_state("a", "b")
    match.update(confirmed=True, score_a=score_a, score_b=score_b)
    state["qualification"] = [{"matches": [match], "bye": None}]

    rows = {row["id"]: row for row in calculate_standings(state)}

    assert rows[winner]["units"] == winner_units
    assert rows[winner]["wins"] == 1
    assert rows["b" if winner == "a" else "a"]["losses"] == 1
    assert (rows["a"]["for"], rows["b"]["for"]) == (score_a, score_b)
    assert rows["a"]["balance"] == score_a - score_b
    assert (match["score_a"], match["score_b"]) == (score_a, score_b)


@pytest.mark.parametrize("score,units", [(0, 0), (1, 21), (5, 21), (-1, 21)])
def test_draw_credit_distinguishes_zero_from_other_equal_scores(score, units):
    """MONO-013 awards no ranking credit only for the scoreless draw."""
    state = create_bracket_state({"limbs": 1, "torso": 3, "head": 3})
    state["participants"] = [
        {"id": player, "name": player, "club": "", "active": True}
        for player in ("a", "b")
    ]
    match = create_match_state("a", "b")
    match.update(confirmed=True, score_a=score, score_b=score)
    state["qualification"] = [{"matches": [match], "bye": None}]
    for row in calculate_standings(state):
        assert row["units"] == units
        assert row["draws"] == 1
        assert row["wins"] == row["losses"] == 0
