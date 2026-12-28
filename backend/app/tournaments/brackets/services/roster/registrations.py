"""Select confirmed registrations for a tournament's brackets."""

from sqlalchemy import select

from app.karlmart.catalog.models.product import Product
from app.tournaments.configuration.models import TournamentDiscipline, Discipline
from app.tournaments.registrations.models import TournamentDisciplineEntry
from app.tournaments.offerings.models.tournament_product import TournamentProduct
from app.tournaments.registrations.models.tournament_registration import TournamentRegistration
from app.tournaments.brackets.services.roster.competitors import calculate_practice_years_from_start
from app.tournaments.configuration.services.catalog import load_visible_tournament
from app.tournaments.brackets.schemas.competitors import (
    CompetitorCandidate,
    CompetitorEntry,
    CompetitorRegistrationRow,
)
from sqlalchemy.orm import Session
from app.tournaments.models import Tournament
from app.auth.models import User

def list_competitor_candidates(
    session: Session,
    tournament_id: int,
    actor: User,
    *,
    discipline: str | None = None,
) -> list[CompetitorCandidate]:
    tournament = load_visible_tournament(session, tournament_id, actor)
    rows = load_competitor_registration_rows(session, tournament, discipline=discipline)
    # Registration rows hold more than staff need to pick a competitor.
    return [
        {
            "id": row["id"],
            "name": row["name"],
            "club": row["club"],
            "pass_id": row["pass_id"],
            "pass_name": row["pass_name"],
            "registration_status": row["registration_status"],
            "source_tournament_id": row["source_tournament_id"],
            "source_tournament_name": row["source_tournament_name"],
        }
        for row in rows
    ]


def load_competitor_registration_rows(
    session: Session,
    tournament: Tournament,
    registration_ids: list[int] | None = None,
    pass_ids: list[int] | None = None,
    discipline: str | None = None,
) -> list[CompetitorRegistrationRow]:
    query = (
        select(TournamentRegistration, TournamentProduct.id, Product.name)
        .join(
            TournamentProduct,
            TournamentRegistration.tournament_product_id == TournamentProduct.id,
        )
        .join(
            TournamentDisciplineEntry,
            TournamentDisciplineEntry.registration_id == TournamentRegistration.id,
        )
        .join(
            TournamentDiscipline,
            TournamentDiscipline.id
            == TournamentDisciplineEntry.tournament_discipline_id,
        )
        .join(Discipline, Discipline.id == TournamentDiscipline.discipline_id)
        .join(Product, TournamentProduct.product_id == Product.id)
        .where(
            TournamentRegistration.tournament_id == tournament.id,
            TournamentRegistration.registration_status.in_(("confirmed", "waitlist")),
            TournamentDiscipline.tournament_id == tournament.id,
            TournamentDisciplineEntry.status == "confirmed",
            TournamentProduct.consumes_capacity.is_(True),
            TournamentProduct.tournament_id == tournament.id,
        )
    )
    if discipline is not None:
        query = query.where(Discipline.slug == discipline)
    if registration_ids is not None:
        query = query.where(
            TournamentRegistration.id.in_(registration_ids),
            TournamentProduct.id.in_(pass_ids or []),
        )
    return [
        {
            "id": registration.id,
            "name": (registration.social_name or "").strip() or registration.full_name,
            "club": registration.club or "",
            "pass_id": pass_id,
            "pass_name": pass_name,
            "registration_status": "confirmed" if discipline else registration.registration_status,
            "hema_started_year": registration.hema_started_year,
            "source_tournament_id": tournament.id,
            "source_tournament_name": tournament.name,
        }
        for registration, pass_id, pass_name in session.execute(
            query.order_by(TournamentRegistration.id)
        )
        .unique()
        .all()
    ]


def build_competitor_entries_from_registrations(
    rows: list[CompetitorRegistrationRow],
) -> list[CompetitorEntry]:
    return [
        (
            row["id"],
            row["name"],
            row["club"],
            calculate_practice_years_from_start(row["hema_started_year"]),
        )
        for row in rows
    ]
