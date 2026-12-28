"""Tournament tag routes requiring a signed-in account."""

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.auth.dependencies import AuthenticatedUser, require_authenticated_user
from app.core.db.session import get_session
from app.tournaments.configuration.schemas.tournaments import TagRead
from app.tournaments.configuration.services import tournament_tags
from app.tournaments.configuration.models import TournamentTag

router = APIRouter(
    prefix="/api", dependencies=[Depends(require_authenticated_user)]
)


@router.get("/tournaments/{tournament_id}/tags", response_model=list[TagRead])
def list_tournament_eligibility_tags(
    tournament_id: int,
    user: AuthenticatedUser,
    session: Annotated[Session, Depends(get_session)],
) -> list[TournamentTag]:
    return tournament_tags.list_tournament_tags(session, tournament_id, user)
