"""Round lookups shared by round and match changes."""

from app.tournaments.brackets.exceptions import fail


def find_round_in_state(state, phase, number):
    round_data = next((item for item in state[phase] if item["number"] == number), None)
    if not round_data:
        fail("Round not found.")
    return round_data


def require_prior_rounds_closed(state, phase, number):
    """Final and tie-break rounds run in order. Qualification is ordered at generation."""
    if phase != "qualification" and any(
        not prior["closed"] for prior in state[phase] if prior["number"] < number
    ):
        fail("Close the previous final round first.")
