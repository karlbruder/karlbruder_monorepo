"""Withdraw published bracket results after a sporting change."""

from app.tournaments.brackets.schemas.state import BracketState


def clear_published_results(state: BracketState) -> None:
    state["completed"] = False
    state.pop("final_order", None)
