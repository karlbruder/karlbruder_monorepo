"""Build single-discipline fixtures through the same setup as the staff form."""

from sqlalchemy.orm import Session

from app.tournaments.models import Tournament, TournamentProduct
from app.tournaments.configuration.services.bracket_settings import replace_bracket_settings
from app.tournaments.offerings.services.discipline_configuration import replace_offering_disciplines


def seed_tournament(session: Session, *, competitor_capacity=None, **values) -> Tournament:
    tournament = Tournament(**values)
    session.add(tournament)
    session.flush()
    replace_bracket_settings(session, tournament, {
        "disciplines": [{"discipline": "longsword", "competitor_capacity": competitor_capacity}],
    })
    return tournament


def seed_offering(session: Session, **values) -> TournamentProduct:
    offering = TournamentProduct(**values)
    session.add(offering)
    replace_offering_disciplines(session, offering)
    return offering
