"""Penalty operations requiring guild staff."""

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.auth.dependencies import require_admin
from app.auth.models import User
from app.core.db.session import get_session
from app.tournaments.brackets.schemas.penalties import (
    MatchPenaltyCreate,
    OutsidePenaltyCreate,
    PenaltyUpdate,
)
from app.tournaments.brackets.schemas.revisions import RevisionedWrite
from app.tournaments.brackets.services.matches import penalties
from app.tournaments.brackets.schemas.views import BracketView, MatchDetails

router = APIRouter(prefix="/api/staff/tournaments")
DB = Annotated[Session, Depends(get_session)]
Admin = Annotated[User, Depends(require_admin)]
BRACKET = "/{tournament_id}/brackets/{discipline}"
MATCH = "/{tournament_id}/matches/{match_id}"
PENALTY = "/{tournament_id}/penalties/{penalty_id}"


@router.post(MATCH + "/penalties", response_model=None)
def create_match_penalty(tournament_id: int, match_id: int, payload: MatchPenaltyCreate, session: DB, admin: Admin) -> MatchDetails:
    return penalties.create_match_penalty(session, tournament_id, match_id, payload, admin)


@router.post(BRACKET + "/penalties", response_model=None)
def create_penalty_outside_match(
    tournament_id: int, discipline: str, payload: OutsidePenaltyCreate, session: DB, admin: Admin
) -> BracketView:
    return penalties.create_outside_match_penalty(session, tournament_id, discipline, payload, admin)


@router.patch(PENALTY, response_model=None)
def update_penalty(tournament_id: int, penalty_id: int, payload: PenaltyUpdate, session: DB, admin: Admin) -> BracketView:
    return penalties.update_penalty(session, tournament_id, penalty_id, payload, admin)


@router.delete(PENALTY, response_model=None)
def delete_penalty(tournament_id: int, penalty_id: int, payload: RevisionedWrite, session: DB, admin: Admin) -> BracketView:
    return penalties.delete_penalty(session, tournament_id, penalty_id, payload, admin)
