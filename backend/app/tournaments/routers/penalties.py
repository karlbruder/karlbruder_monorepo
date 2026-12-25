"""Staff penalty create, edit and delete routes."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.auth.dependencies import require_admin
from app.auth.models import User
from app.core.db.session import get_session
from app.tournaments.brackets.schemas import PenaltyDelete, PenaltyWrite
from app.tournaments.brackets.matches.penalties import (
    create_penalty,
    delete_penalty,
    update_penalty,
)
from app.tournaments.brackets.bracket_errors import CompetitionError

router = APIRouter()
DB = Annotated[Session, Depends(get_session)]
Admin = Annotated[User, Depends(require_admin)]


@router.post("/api/staff/tournaments/{tournament_id}/competition/{discipline}/penalties")
def create(
    tournament_id: int,
    discipline: str,
    payload: PenaltyWrite,
    session: DB,
    admin: Admin,
):
    try:
        return create_penalty(session, tournament_id, discipline, payload, admin)
    except CompetitionError as error:
        raise HTTPException(409, str(error)) from error


@router.patch(
    "/api/staff/tournaments/{tournament_id}/competition/{discipline}/penalties/{penalty_id}"
)
def update(
    tournament_id: int,
    discipline: str,
    penalty_id: int,
    payload: PenaltyWrite,
    session: DB,
    admin: Admin,
):
    try:
        return update_penalty(
            session, tournament_id, discipline, penalty_id, payload, admin
        )
    except CompetitionError as error:
        raise HTTPException(409, str(error)) from error


@router.delete(
    "/api/staff/tournaments/{tournament_id}/competition/{discipline}/penalties/{penalty_id}"
)
def delete(
    tournament_id: int,
    discipline: str,
    penalty_id: int,
    payload: PenaltyDelete,
    session: DB,
    admin: Admin,
):
    try:
        return delete_penalty(
            session, tournament_id, discipline, penalty_id, payload, admin
        )
    except CompetitionError as error:
        raise HTTPException(409, str(error)) from error
