"""Competitor seat accounting for registrations and tournament workflows."""

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.tournaments.models import TournamentProduct, TournamentRegistration


def count_occupied_seats(session: Session, tournament_id: int) -> int:
    return session.scalar(
        select(func.count(TournamentRegistration.id))
        .join(TournamentProduct, TournamentProduct.id == TournamentRegistration.tournament_product_id)
        .where(
            TournamentRegistration.tournament_id == tournament_id,
            TournamentRegistration.registration_status == "confirmed",
            TournamentProduct.consumes_capacity.is_(True),
        )
    ) or 0


def registration_consumes_capacity(session: Session, registration: TournamentRegistration) -> bool:
    return session.scalar(
        select(TournamentProduct.consumes_capacity)
        .where(TournamentProduct.id == registration.tournament_product_id)
    )
