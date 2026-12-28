"""Bracket competitor operations requiring guild staff."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.auth.dependencies import require_admin
from app.auth.models import User
from app.core.db.session import get_session
from app.tournaments.brackets.schemas.competitors import (
    CompetitorBatchCreate,
    CompetitorCreate,
    CompetitorRegistrationImport,
    CompetitorUpdate,
)
from app.tournaments.brackets.services.roster import changes as roster_changes
from app.tournaments.brackets.services.roster import registrations as roster_registrations
from app.tournaments.brackets.schemas.views import BracketView
from app.tournaments.brackets.schemas.competitors import CompetitorCandidate

router = APIRouter(prefix="/api/staff/tournaments")
DB = Annotated[Session, Depends(get_session)]
Admin = Annotated[User, Depends(require_admin)]
BRACKET = "/{tournament_id}/brackets/{discipline}"


@router.get("/{tournament_id}/competitor-candidates", response_model=None)
def list_competitor_candidates(
    tournament_id: int,
    session: DB,
    admin: Admin,
    request: Request,
    discipline: str | None = None,
) -> list[CompetitorCandidate]:
    if "modality" in request.query_params:
        raise HTTPException(422, "Use the discipline query parameter.")
    return roster_registrations.list_competitor_candidates(
        session, tournament_id, admin, discipline=discipline
    )


@router.post(BRACKET + "/competitors", response_model=None)
def add_bracket_competitor(tournament_id: int, discipline: str, payload: CompetitorCreate, session: DB, admin: Admin) -> BracketView:
    return roster_changes.create_single_competitor(session, tournament_id, discipline, payload, admin)


@router.post(BRACKET + "/competitors/batch", response_model=None)
def add_bracket_competitor_batch(tournament_id: int, discipline: str, payload: CompetitorBatchCreate, session: DB, admin: Admin) -> BracketView:
    return roster_changes.create_competitor_batch(session, tournament_id, discipline, payload, admin)


@router.post(BRACKET + "/competitors/import-registrations", response_model=None)
def import_registrations_as_competitors(
    tournament_id: int, discipline: str, payload: CompetitorRegistrationImport, session: DB, admin: Admin
) -> BracketView:
    return roster_changes.import_registered_competitors(session, tournament_id, discipline, payload, admin)


@router.patch("/{tournament_id}/competitors/{competitor_id}", response_model=None)
def update_bracket_competitor_attendance(tournament_id: int, competitor_id: int, payload: CompetitorUpdate, session: DB, admin: Admin) -> BracketView:
    return roster_changes.update_competitor_attendance(session, tournament_id, competitor_id, payload, admin)
