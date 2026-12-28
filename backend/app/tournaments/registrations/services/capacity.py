"""Competitor seat accounting for registrations and tournament workflows."""

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.tournaments.configuration.models import Discipline, TournamentDiscipline
from app.tournaments.offerings.models import TournamentProduct
from app.tournaments.registrations.models import TournamentDisciplineEntry, TournamentRegistration
from app.tournaments.registrations.schemas import DisciplineCapacityRecord


def does_registration_consume_capacity(
    session: Session, registration: TournamentRegistration
) -> bool:
    return session.scalars(
        select(TournamentProduct.consumes_capacity).where(
            TournamentProduct.id == registration.tournament_product_id
        )
    ).one()


def list_discipline_capacities(session: Session, tournament_id: int) -> list[DisciplineCapacityRecord]:
    rows = session.execute(
        select(
            TournamentDiscipline.id,
            Discipline.slug,
            TournamentDiscipline.competitor_capacity,
            func.count(TournamentDisciplineEntry.id).filter(
                TournamentDisciplineEntry.status == "confirmed"
            ),
        )
        .join(Discipline, Discipline.id == TournamentDiscipline.discipline_id)
        .outerjoin(
            TournamentDisciplineEntry,
            TournamentDisciplineEntry.tournament_discipline_id
            == TournamentDiscipline.id,
        )
        .where(TournamentDiscipline.tournament_id == tournament_id)
        .group_by(TournamentDiscipline.id, Discipline.slug)
        .order_by(TournamentDiscipline.id)
    )
    return [
        {"id": id_, "discipline": slug, "capacity": limit, "occupied": occupied}
        for id_, slug, limit, occupied in rows
    ]
