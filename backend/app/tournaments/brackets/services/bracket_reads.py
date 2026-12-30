"""Read a tournament's brackets as the caller is permitted to see them."""

from app.tournaments.brackets.services.store import load_bracket_state
from app.tournaments.brackets.services.views import (
    build_bracket_view,
    get_discipline_points,
    list_bracket_discipline_options,
)
from app.tournaments.configuration.services.bracket_settings import load_bracket_settings
from app.tournaments.configuration.services.catalog import load_visible_tournament, require_internal_tournament_started
from app.auth.models import AnonymousUser, User
from app.tournaments.brackets.schemas.views import BracketOverview, BracketView
from sqlalchemy.orm import Session


def read_bracket_overview(
    session: Session,
    tournament_id: int,
    user: User | AnonymousUser,
) -> BracketOverview:
    tournament = load_visible_tournament(session, tournament_id, user)
    settings = load_bracket_settings(session, tournament)
    return {
        "id": tournament.id,
        "name": tournament.name,
        "description": tournament.description,
        "location": tournament.location,
        "starts_at": tournament.starts_at,
        "disciplines": list_bracket_discipline_options(settings),
    }


def read_discipline_bracket(
    session: Session,
    tournament_id: int,
    discipline: str,
    user: User | AnonymousUser,
    *,
    staff: bool = False,
) -> BracketView:
    tournament = load_visible_tournament(session, tournament_id, user)
    if not staff:
        require_internal_tournament_started(tournament)
    settings = load_bracket_settings(session, tournament)
    bracket, state = load_bracket_state(
        session, tournament, discipline, get_discipline_points(settings, discipline)
    )
    return build_bracket_view(tournament, settings, bracket, state, staff)
