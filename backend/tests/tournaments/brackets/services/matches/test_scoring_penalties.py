"""Independent scoring checks for yellow deductions and interrupting cards."""

from app.tournaments.brackets.services.state import create_bracket_state
from app.tournaments.brackets.services.matches import scoring as match_scoring
from app.tournaments.brackets.services.standings import calculate_standings


def _state():
    state = create_bracket_state({"limbs": 1, "torso": 3, "head": 3})
    state["participants"] = [
        {"id": 1, "name": "Athlete 1", "club": "Club 1", "active": True},
        {"id": 2, "name": "Athlete 2", "club": "Club 2", "active": True},
    ]
    state["qualification"] = [
        {
            "number": 1,
            "bye": None,
            "closed": True,
            "published": True,
            "matches": [
                {
                    "id": 10,
                    "a": 1,
                    "b": 2,
                    "exchanges": [],
                    "score_a": 0,
                    "score_b": 0,
                    "confirmed": False,
                    "video": "",
                    "outcome": "normal",
                    "first_blood": None,
                }
            ],
        }
    ]
    state["penalties"] = []
    state["phase_ids"] = {"qualification": 7}
    return state


def _confirm(state, score_a, score_b, penalties):
    match = next(
        match
        for round_data in state["qualification"]
        for match in round_data["matches"]
    )
    match["score_a"] = score_a
    match["score_b"] = score_b
    match["confirmed"] = True
    state["penalties"] = penalties
    return {row["id"]: row for row in calculate_standings(state)}


def test_three_yellow_cards_of_three_leave_a_gross_eight_at_minus_one():
    state = _state()
    match = state["qualification"][0]["matches"][0]
    match["exchanges"] = [
        {"side": "a", "kind": "head"},
        {"side": "a", "kind": "head"},
        {"side": "a", "kind": "limbs"},
        {"side": "a", "kind": "limbs"},
    ]
    state["penalties"] = [
        {"id": 1, "competitor_id": 1, "match_id": 10, "color": "yellow", "deduction": 3},
        {"id": 2, "competitor_id": 1, "match_id": 10, "color": "yellow", "deduction": 3},
        {"id": 3, "competitor_id": 1, "match_id": 10, "color": "yellow", "deduction": 3},
    ]
    match_scoring.score_match_exchanges(
        state,
        match,
        {
            "exchanges": match["exchanges"],
            "confirmed": False,
            "outcome": "normal",
            "video": "",
        },
    )
    assert match["score_a"] == -1
    assert match["first_blood"] == 1


def test_yellow_deduction_of_three_turns_eight_five_into_a_draw():
    rows = _confirm(
        _state(),
        5,
        5,
        [{"id": 1, "competitor_id": 1, "match_id": 10, "color": "yellow", "deduction": 3}],
    )
    assert rows[1]["units"] == 21
    assert rows[2]["units"] == 21


def test_yellow_deduction_of_nine_turns_eight_five_into_minus_one_five():
    rows = _confirm(_state(), -1, 5, [])
    assert rows[1]["units"] == 0
    assert rows[2]["units"] == 62


def test_normal_ten_to_minus_one_awards_forty_one_over_twenty_one():
    rows = _confirm(_state(), 10, -1, [])
    assert rows[1]["units"] == 82
    assert rows[2]["units"] == 0


def test_leading_red_offender_with_prior_point_and_deduction_three_ends_at_minus_two():
    state = _state()
    state["qualification"].insert(
        0,
        {
            "number": 0,
            "bye": 1,
            "closed": True,
            "published": True,
            "matches": [],
        },
    )
    _confirm(
        state,
        8,
        5,
        [{"id": 1, "competitor_id": 1, "match_id": 10, "color": "red", "deduction": 3}],
    )
    recomputed = {row["id"]: row for row in calculate_standings(state)}
    assert recomputed[1]["units"] == -84
    assert recomputed[2]["units"] == 42


def test_interrupted_remaining_athlete_credits_follow_the_partial_score():
    for remaining_score, offender_score, expected in ((7, 4, 54), (4, 4, 42), (4, 7, 42)):
        rows = _confirm(
            _state(),
            offender_score,
            remaining_score,
            [{"id": 1, "competitor_id": 1, "match_id": 10, "color": "red", "deduction": 1}],
        )
        assert rows[2]["units"] == expected
        assert rows[1]["units"] == -42


def test_outside_qualification_red_does_not_change_final_points():
    state = _state()
    state["finals"] = [
        {
            "number": 1,
            "bye": None,
            "closed": True,
            "published": True,
            "matches": [
                {
                    "id": 11,
                    "a": 1,
                    "b": 2,
                    "exchanges": [],
                    "score_a": 3,
                    "score_b": 0,
                    "confirmed": True,
                    "video": "",
                    "outcome": "normal",
                    "first_blood": 1,
                }
            ],
        }
    ]
    state["phase_ids"]["finals"] = 8
    state["penalties"] = [
        {
            "id": 1,
            "competitor_id": 1,
            "match_id": None,
            "phase_id": 7,
            "color": "red",
            "deduction": 2,
        }
    ]
    qualification = {row["id"]: row for row in calculate_standings(state, "qualification")}
    finals = {row["id"]: row for row in calculate_standings(state, "finals")}
    assert qualification[1]["units"] == -84
    assert finals[1]["units"] == 54
