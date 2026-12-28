"""Match operations requiring guild staff."""

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.auth.dependencies import require_admin
from app.auth.models import User
from app.core.db.session import get_session
from app.tournaments.brackets.schemas.matches import MatchResultWrite, MatchVideoWrite
from app.tournaments.brackets.schemas.revisions import RevisionedWrite
from app.tournaments.brackets.services.matches import changes as match_changes
from app.tournaments.brackets.services.matches.details import read_match_details
from app.tournaments.brackets.schemas.views import MatchDetails

router = APIRouter(prefix="/api/staff/tournaments")
DB = Annotated[Session, Depends(get_session)]
Admin = Annotated[User, Depends(require_admin)]
MATCH = "/{tournament_id}/matches/{match_id}"


@router.get(MATCH, response_model=None)
def read_staff_match(tournament_id: int, match_id: int, session: DB, admin: Admin) -> MatchDetails:
    return read_match_details(session, tournament_id, match_id, admin, staff=True)


@router.post(MATCH + "/start", response_model=None)
def start_match(tournament_id: int, match_id: int, payload: RevisionedWrite, session: DB, admin: Admin) -> MatchDetails:
    return match_changes.start_match(session, tournament_id, match_id, payload, admin)


@router.put(MATCH + "/result", response_model=None)
def replace_match_result(tournament_id: int, match_id: int, payload: MatchResultWrite, session: DB, admin: Admin) -> MatchDetails:
    return match_changes.save_match_result(session, tournament_id, match_id, payload, admin)


@router.put(MATCH + "/video", response_model=None)
def replace_match_video(tournament_id: int, match_id: int, payload: MatchVideoWrite, session: DB, admin: Admin) -> MatchDetails:
    return match_changes.save_match_video(session, tournament_id, match_id, payload, admin)


@router.post(MATCH + "/reopen", response_model=None)
def reopen_match(tournament_id: int, match_id: int, payload: RevisionedWrite, session: DB, admin: Admin) -> MatchDetails:
    return match_changes.reopen_match(session, tournament_id, match_id, payload, admin)


@router.post(MATCH + "/restart", response_model=None)
def restart_match(tournament_id: int, match_id: int, payload: RevisionedWrite, session: DB, admin: Admin) -> MatchDetails:
    return match_changes.restart_match(session, tournament_id, match_id, payload, admin)
