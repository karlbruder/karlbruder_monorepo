"""Staff selection from a tournament's waitlist."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.exceptions import AdminAccessRequiredException
from app.auth.models import User
from app.auth.supabase.roles import get_application_role
from app.tournaments.exceptions import (
    RegistrationConflictError,
)
from app.tournaments.models import Tournament
from app.tournaments.registrations.models import TournamentRegistration
from app.tournaments.registrations.services.discipline_entries import allocate_discipline_entry_seats
from app.tournaments.registrations.services.capacity import (
    list_discipline_capacities,
    does_registration_consume_capacity,
)
from app.tournaments.registrations.services.tournament_registrations import (
    list_tournament_registrations_for_staff,
    require_registration_eligibility,
)
from app.tournaments.registrations.schemas import RegistrationStatusRecord, WaitlistRecord


def _require_admin(actor: User) -> None:
    if get_application_role(actor) != "admin":
        raise AdminAccessRequiredException()


def read_waitlist(session: Session, tournament_id: int, actor: User) -> WaitlistRecord:
    _require_admin(actor)
    registrations = list_tournament_registrations_for_staff(session, tournament_id, actor)
    return {
        "disciplines": list_discipline_capacities(session, tournament_id),
        "registrations": [row for row in registrations if row["registration_status"] == "waitlist"],
    }


def confirm_waitlist_registration(
    session: Session, tournament_id: int, registration_number: str, actor: User, discipline_id: int | None = None,
) -> RegistrationStatusRecord:
    _require_admin(actor)
    tournament = session.scalar(
        select(Tournament).where(Tournament.id == tournament_id)
        .with_for_update(of=Tournament).execution_options(populate_existing=True)
    )
    registration = session.scalar(
        select(TournamentRegistration).where(
            TournamentRegistration.tournament_id == tournament_id,
            TournamentRegistration.registration_number == registration_number,
        ).with_for_update(of=TournamentRegistration).execution_options(populate_existing=True)
    ) if tournament else None
    if tournament is None or registration is None or registration.registration_status != "waitlist":
        raise RegistrationConflictError("Registration is no longer on the waitlist")
    require_registration_eligibility(session, tournament, registration)
    if does_registration_consume_capacity(session, registration):
        allocate_discipline_entry_seats(session, registration, require_space=True, discipline_id=discipline_id, waitlist_only=True)
    else:
        registration.registration_status = "confirmed"
    session.commit()
    return {"registration_status": registration.registration_status}
