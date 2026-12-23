"""Seat decisions share the tournament lock held by registration workflows."""

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from app.tournaments.exceptions import RegistrationConflictError
from app.tournaments.models import (
    Discipline,
    TournamentDiscipline,
    TournamentDisciplineEntry,
    TournamentProduct,
    TournamentProductDiscipline,
    TournamentRegistration,
)


def configure_offering(
    session: Session, offering: TournamentProduct, choices=(), limit=1
) -> None:
    session.flush()
    session.execute(
        delete(TournamentProductDiscipline).where(
            TournamentProductDiscipline.tournament_product_id == offering.id
        )
    )
    if not offering.consumes_capacity:
        if choices:
            raise RegistrationConflictError(
                "An exempt offering cannot include disciplines."
            )
        offering.max_disciplines_per_registration = 0
        return
    available = dict(
        session.execute(
            select(Discipline.slug, TournamentDiscipline.id)
            .join(
                TournamentDiscipline,
                TournamentDiscipline.discipline_id == Discipline.id,
            )
            .where(TournamentDiscipline.tournament_id == offering.tournament_id)
        ).all()
    )
    selected = list(choices or available)
    if (
        not selected
        or len(set(selected)) != len(selected)
        or not set(selected) <= available.keys()
        or limit > len(selected)
    ):
        raise RegistrationConflictError("Invalid offering disciplines.")
    offering.max_disciplines_per_registration = limit
    session.add_all(
        TournamentProductDiscipline(
            tournament_product_id=offering.id, tournament_discipline_id=available[slug]
        )
        for slug in selected
    )


def offering_disciplines(
    session: Session, offering: TournamentProduct
) -> dict[str, TournamentDiscipline]:
    return dict(
        session.execute(
            select(Discipline.slug, TournamentDiscipline)
            .join(
                TournamentDiscipline,
                TournamentDiscipline.discipline_id == Discipline.id,
            )
            .join(
                TournamentProductDiscipline,
                TournamentProductDiscipline.tournament_discipline_id
                == TournamentDiscipline.id,
            )
            .where(
                TournamentProductDiscipline.tournament_product_id == offering.id,
                TournamentDiscipline.tournament_id == offering.tournament_id,
            )
        ).all()
    )


def select_entries(
    session: Session,
    registration: TournamentRegistration,
    offering: TournamentProduct,
    choices=(),
) -> None:
    if not offering.consumes_capacity:
        if choices:
            raise RegistrationConflictError(
                "An exempt offering cannot include disciplines."
            )
        return
    available = offering_disciplines(session, offering)
    selected = list(choices or (available if len(available) == 1 else ()))
    if (
        not selected
        or len(selected) > offering.max_disciplines_per_registration
        or len(set(selected)) != len(selected)
        or not set(selected) <= available.keys()
    ):
        raise RegistrationConflictError(
            "Select the disciplines included in the offering."
        )
    session.add_all(
        TournamentDisciplineEntry(
            registration_id=registration.id, tournament_discipline_id=available[slug].id
        )
        for slug in selected
    )


def occupied_seats(session: Session, discipline_id: int) -> int:
    return session.scalar(
        select(func.count())
        .select_from(TournamentDisciplineEntry)
        .where(
            TournamentDisciplineEntry.tournament_discipline_id == discipline_id,
            TournamentDisciplineEntry.status == "confirmed",
        )
    )


def allocate_entries(
    session: Session,
    registration: TournamentRegistration,
    *,
    require_space=False,
    discipline_id=None,
    waitlist_only=False,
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
        raise RegistrationConflictError("Missing competition entry.")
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
        if limit is not None and occupied_seats(session, discipline.id) >= limit:
            if require_space:
                raise RegistrationConflictError("No seat is available")
            entry.status = "waitlist"
        else:
            entry.status = "confirmed"
    registration.registration_status = (
        "waitlist" if any(e.status == "waitlist" for e, _ in rows) else "confirmed"
    )
