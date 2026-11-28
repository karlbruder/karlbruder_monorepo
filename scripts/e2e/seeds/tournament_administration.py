"""Seed isolated data for tournament administration journeys."""

from datetime import UTC, datetime, timedelta

from sqlalchemy.orm import Session

from app.tournaments.models import Tournament, TournamentPaymentSettings


def seed_tournament_administration(session: Session) -> dict:
    tournament = Tournament(
        name='E2E Administration Sentinel', slug='e2e-administration-sentinel',
        starts_at=datetime.now(UTC) + timedelta(days=60),
        location='Sentinel venue', description='Sentinel description',
    )
    session.add(tournament)
    session.flush()
    session.add(TournamentPaymentSettings(tournament_id=tournament.id, pix_key='sentinel@example.test'))
    session.commit()
    return {'sentinel_tournament_id': tournament.id}
