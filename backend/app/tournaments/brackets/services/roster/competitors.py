"""Validate a complete roster import before changing the bracket state."""

from datetime import date
from uuid import uuid4
from app.tournaments.brackets.exceptions import BracketError, BracketInputError
from app.tournaments.brackets.schemas.competitors import CompetitorEntry
from app.tournaments.brackets.schemas.state import Participant


def calculate_practice_years_from_start(year: int | None) -> int | None:
    """Convert a registration or CSV start year without guessing missing data."""
    current_year = date.today().year
    if (
        isinstance(year, int)
        and not isinstance(year, bool)
        and current_year - 100 <= year <= current_year
    ):
        return current_year - year
    return None


def build_new_competitors(
    existing: list[Participant],
    entries: list[CompetitorEntry],
    capacity: int | None,
) -> list[Participant]:
    """Return additions atomically, deduplicating only known registration IDs."""
    if not entries:
        raise BracketInputError("No competitors selected.")
    active = sum(p.get("active", True) for p in existing)
    linked = {
        p["registration_id"] for p in existing if p.get("registration_id") is not None
    }
    additions: list[Participant] = []
    for registration_id, name, club, experience in entries:
        name, club = name.strip(), club.strip()
        if experience is not None and (
            not isinstance(experience, int)
            or isinstance(experience, bool)
            or not 0 <= experience <= 100
        ):
            raise BracketInputError(
                "Enter between 0 and 100 years of experience, or leave it blank."
            )
        if not name or (registration_id is None and not club):
            raise BracketInputError("Enter the name and club of each external competitor.")
        if len(name) > 200 or len(club) > 200:
            raise BracketInputError("Names and clubs must have at most 200 characters.")
        if registration_id is not None and registration_id in linked:
            continue
        if capacity is not None and active + len(additions) >= capacity:
            raise BracketError(
                "Capacity reached. No competitors from this batch were added."
            )
        additions.append(
            {
                "id": uuid4().hex,
                "registration_id": registration_id,
                "name": name,
                "club": club,
                "experience": experience,
                "experience_known": experience is not None,
                "active": True,
            }
        )
        if registration_id is not None:
            linked.add(registration_id)
    return additions
