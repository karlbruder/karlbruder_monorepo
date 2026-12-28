"""Sporting projections open to guests and signed-in users."""

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.auth.dependencies import get_current_user
from app.auth.models import AnonymousUser, User
from app.core.db.session import get_session
from app.core.files import FileStorage, get_file_storage
from app.tournaments.brackets.services import bracket_reads
from app.tournaments.brackets.services.matches.details import read_match_details
from app.tournaments.brackets.schemas.views import BracketOverview, BracketView, MatchDetails
from app.tournaments.configuration.schemas.tournaments import CoverUrlRecord

router = APIRouter(prefix="/api/tournaments")
DB = Annotated[Session, Depends(get_session)]
Viewer = Annotated[User | AnonymousUser, Depends(get_current_user)]


@router.get("/{tournament_id}/brackets", response_model=None)
def read_tournament_bracket_overview(tournament_id: int, session: DB, user: Viewer) -> BracketOverview:
    return bracket_reads.read_bracket_overview(session, tournament_id, user)


@router.get("/{tournament_id}/bracket-cover", response_model=None)
def read_tournament_bracket_cover_url(
    tournament_id: int,
    session: DB,
    user: Viewer,
    storage: Annotated[FileStorage, Depends(get_file_storage)],
) -> CoverUrlRecord:
    from app.tournaments.configuration.services import tournament_cover

    return {"url": tournament_cover.create_tournament_cover_download_url(session, storage, tournament_id, user)}


@router.get("/{tournament_id}/brackets/{discipline}", response_model=None)
def read_public_discipline_bracket(tournament_id: int, discipline: str, session: DB, user: Viewer) -> BracketView:
    return bracket_reads.read_discipline_bracket(session, tournament_id, discipline, user)


@router.get("/{tournament_id}/matches/{match_id}", response_model=None)
def read_public_match(tournament_id: int, match_id: int, session: DB, user: Viewer) -> MatchDetails:
    return read_match_details(session, tournament_id, match_id, user)
