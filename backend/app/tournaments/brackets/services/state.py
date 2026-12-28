"""Factories for bracket and match state."""

from app.tournaments.brackets.schemas.state import BracketState, CompetitorId, MatchState


def create_bracket_state(points: dict[str, int]) -> BracketState:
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


def create_match_state(competitor_a_id: CompetitorId, competitor_b_id: CompetitorId) -> MatchState:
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
