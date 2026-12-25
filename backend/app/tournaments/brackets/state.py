"""Factories for competition and match state."""


def create_competition_state(points):
    return {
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


def create_match_state(competitor_a_id, competitor_b_id):
    return {
        "id": None,
        "a": competitor_a_id,
        "b": competitor_b_id,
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
