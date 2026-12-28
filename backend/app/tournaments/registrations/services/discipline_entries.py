"""Seat decisions share the tournament lock held by registration workflows."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db.counters import count_objects
from app.core.db.bulk import bulk_create_objects
from app.tournaments.exceptions import RegistrationInvalidError
from app.tournaments.exceptions import RegistrationConflictError
from app.tournaments.configuration.models import TournamentDiscipline
from app.tournaments.offerings.models import TournamentProduct
from app.tournaments.registrations.models import TournamentDisciplineEntry, TournamentRegistration
from app.tournaments.offerings.services.discipline_configuration import load_offering_disciplines
from collections.abc import Sequence


def create_discipline_entries(
    session: Session,
    registration: TournamentRegistration,
    offering: TournamentProduct,
    choices: Sequence[str] = (),
) -> None:
    if not offering.consumes_capacity:
        if choices:
            raise RegistrationInvalidError(
                "An exempt offering cannot include disciplines."
            )
        return
    available = load_offering_disciplines(session, offering)
    selected = list(choices or (available if len(available) == 1 else ()))
    if (
        not selected
        or len(selected) > offering.max_disciplines_per_registration
        or len(set(selected)) != len(selected)
        or not set(selected) <= available.keys()
    ):
        raise RegistrationInvalidError(
            "Select the disciplines included in the offering."
        )
    bulk_create_objects(
        session,
        [
            TournamentDisciplineEntry(registration_id=registration.id, tournament_discipline_id=available[slug].id)
            for slug in selected
        ],
    )


def count_occupied_discipline_seats(session: Session, discipline_id: int) -> int:
    return count_objects(
        session,
        TournamentDisciplineEntry,
        TournamentDisciplineEntry.tournament_discipline_id == discipline_id,
        TournamentDisciplineEntry.status == "confirmed",
    )


def allocate_discipline_entry_seats(
    session: Session,
    registration: TournamentRegistration,
    *,
    require_space: bool = False,
    discipline_id: int | None = None,
    waitlist_only: bool = False,
) -> None:
    rows = session.execute(
        select(TournamentDisciplineEntry, TournamentDiscipline)
        .join(TournamentDiscipline)
        .where(
            TournamentDisciplineEntry.registration_id == registration.id,
            TournamentDiscipline.tournament_id == registration.tournament_id,
        )
    ).all()
    if not rows:
        raise RegistrationConflictError("Missing bracket entry.")
    if waitlist_only and discipline_id is None:
        waiting = [d.id for entry, d in rows if entry.status == "waitlist"]
        if len(waiting) != 1:
            raise RegistrationConflictError("Select one waitlisted discipline.")
        discipline_id = waiting[0]
    if discipline_id is not None and not any(
        d.id == discipline_id and entry.status == "waitlist" for entry, d in rows
    ):
        raise RegistrationConflictError(
            "Registration is not waitlisted for that discipline"
        )
    for entry, discipline in rows:
        if discipline_id is not None and discipline.id != discipline_id:
            continue
        if entry.status == "confirmed":
            continue
        limit = discipline.competitor_capacity
        if limit is not None and count_occupied_discipline_seats(session, discipline.id) >= limit:
            if require_space:
                raise RegistrationConflictError("No seat is available")
            entry.status = "waitlist"
        else:
            entry.status = "confirmed"
    registration.registration_status = (
        "waitlist" if any(e.status == "waitlist" for e, _ in rows) else "confirmed"
    )
