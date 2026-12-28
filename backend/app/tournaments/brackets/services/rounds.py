"""Round lookups shared by round and match changes."""

from app.tournaments.exceptions import RegistrationResourceNotFoundError
from app.tournaments.brackets.exceptions import fail
from app.tournaments.brackets.schemas.state import BracketState, PhaseName, RoundState


def find_round_in_state(state: BracketState, phase: PhaseName, number: int) -> RoundState:
    round_data = next((item for item in state[phase] if item["number"] == number), None)
    if not round_data:
        raise RegistrationResourceNotFoundError("Round not found.")
    return round_data


def require_prior_rounds_closed(state: BracketState, phase: PhaseName, number: int) -> None:
    """Final and tie-break rounds run in order. Qualification is ordered at generation."""
    if phase != "qualification" and any(
        not prior["closed"] for prior in state[phase] if prior["number"] < number
    ):
        fail("Close the previous final round first.")
