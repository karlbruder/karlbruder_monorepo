"""Sporting projections open to guests and signed-in users."""

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.auth.dependencies import get_current_user
from app.auth.models import AnonymousUser, User
from app.core.db.session import get_session
from app.core.files import FileStorage, get_file_storage
from app.tournaments.brackets.services.matches.details import match_details
from app.tournaments.brackets.services.store import load_bracket_state
from app.tournaments.brackets.services.views import bracket_options, points_for, projection
from app.tournaments.configuration.services.bracket_settings import load_bracket_settings
from app.tournaments.configuration.services.catalog import load_visible_tournament

router = APIRouter(prefix="/api/tournaments")
DB = Annotated[Session, Depends(get_session)]
Viewer = Annotated[User | AnonymousUser, Depends(get_current_user)]


@router.get("/{tournament_id}/brackets")
def overview(tournament_id: int, session: DB, user: Viewer):
    t = load_visible_tournament(session, tournament_id, user)
    settings = load_bracket_settings(session, t)
    return {
        "id": t.id,
        "name": t.name,
        "description": t.description,
        "location": t.location,
        "starts_at": t.starts_at,
        "disciplines": bracket_options(settings),
    }


@router.get("/{tournament_id}/bracket-cover")
def bracket_cover(
    tournament_id: int,
    session: DB,
    user: Viewer,
    storage: Annotated[FileStorage, Depends(get_file_storage)],
):
    from app.tournaments.configuration.services import tournament_cover

    return {"url": tournament_cover.cover_url(session, storage, tournament_id, user)}


@router.get("/{tournament_id}/brackets/{discipline}")
def public_bracket(tournament_id: int, discipline: str, session: DB, user: Viewer):
    t = load_visible_tournament(session, tournament_id, user)
    settings = load_bracket_settings(session, t)
    row, state = load_bracket_state(
        session, t, discipline, points_for(settings, discipline)
    )
    return projection(t, settings, row, state)


@router.get("/{tournament_id}/matches/{match_id}")
def public_match(tournament_id: int, match_id: int, session: DB, user: Viewer):
    return match_details(session, tournament_id, match_id, user)
