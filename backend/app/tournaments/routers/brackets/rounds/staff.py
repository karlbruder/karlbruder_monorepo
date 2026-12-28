"""Bracket round operations requiring guild staff."""

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.auth.dependencies import require_admin
from app.auth.models import User
from app.core.db.session import get_session
from app.tournaments.brackets.schemas.revisions import RevisionedWrite
from app.tournaments.brackets.schemas.rounds import PairingsWrite, RoundPublication
from app.tournaments.brackets.services.phases import round_changes
from app.tournaments.brackets.schemas.views import BracketView

router = APIRouter(prefix="/api/staff/tournaments")
DB = Annotated[Session, Depends(get_session)]
Admin = Annotated[User, Depends(require_admin)]
ROUND = "/{tournament_id}/rounds/{round_id}"


@router.post(ROUND + "/edit-pairings", response_model=None)
def edit_bracket_round_pairings(tournament_id: int, round_id: int, payload: PairingsWrite, session: DB, admin: Admin) -> BracketView:
    return round_changes.replace_round_pairings(session, tournament_id, round_id, payload, admin)


@router.post(ROUND + "/publish", response_model=None)
def publish_bracket_round(tournament_id: int, round_id: int, payload: RoundPublication, session: DB, admin: Admin) -> BracketView:
    return round_changes.publish_round(session, tournament_id, round_id, payload, admin)


@router.post(ROUND + "/close", response_model=None)
def close_bracket_round(tournament_id: int, round_id: int, payload: RevisionedWrite, session: DB, admin: Admin) -> BracketView:
    return round_changes.close_round(session, tournament_id, round_id, payload, admin)
