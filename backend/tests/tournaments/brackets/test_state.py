from app.tournaments.brackets.state import create_competition_state, create_match_state


def test_create_competition_state_preserves_defaults_and_points_reference():
    points = {"head": 3, "torso": 2, "limbs": 1}
    state = create_competition_state(points)

    assert state == {
        "points": points,
        "participants": [],
        "qualification": [],
        "finals": [],
        "qualification_ties": [],
        "final_ties": [],
        "tag_ties": [],
        "qualification_round_count": None,
        "completed": False,
        "published": False,
        "penalties": [],
        "phase_ids": {},
    }
    assert state["points"] is points
    assert state["participants"] is not create_competition_state(points)["participants"]


def test_create_match_state_preserves_defaults_and_separate_exchanges():
    match = create_match_state("a", "b")

    assert match == {
        "id": None,
        "a": "a",
        "b": "b",
        "exchanges": [],
        "score_a": 0,
        "score_b": 0,
        "confirmed": False,
        "video": "",
        "outcome": "normal",
        "first_blood": None,
        "started_at": None,
        "finished_at": None,
    }
    assert match["exchanges"] is not create_match_state("a", "b")["exchanges"]
