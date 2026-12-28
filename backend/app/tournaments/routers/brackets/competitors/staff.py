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
from app.tournaments.brackets.services.roster.registrations import load_competitor_registration_rows
from app.tournaments.configuration.services.catalog import load_visible_tournament

router = APIRouter(prefix="/api/staff/tournaments")
DB = Annotated[Session, Depends(get_session)]
Admin = Annotated[User, Depends(require_admin)]
BRACKET = "/{tournament_id}/brackets/{discipline}"


@router.get("/{tournament_id}/competitor-candidates")
def list_competitor_candidates(
    tournament_id: int,
    session: DB,
    admin: Admin,
    request: Request,
    discipline: str | None = None,
):
    if "modality" in request.query_params:
        raise HTTPException(422, "Use the discipline query parameter.")
    tournament = load_visible_tournament(session, tournament_id, admin)
    return [
        {
            key: row[key]
            for key in (
                "id",
                "name",
                "club",
                "pass_id",
                "pass_name",
                "registration_status",
                "source_tournament_id",
                "source_tournament_name",
            )
        }
        for row in load_competitor_registration_rows(session, tournament, discipline=discipline)
    ]


@router.post(BRACKET + "/competitors")
def add_bracket_competitor(tournament_id: int, discipline: str, payload: CompetitorCreate, session: DB, admin: Admin):
    return roster_changes.create_single_competitor(session, tournament_id, discipline, payload, admin)


@router.post(BRACKET + "/competitors/batch")
def add_bracket_competitor_batch(tournament_id: int, discipline: str, payload: CompetitorBatchCreate, session: DB, admin: Admin):
    return roster_changes.create_competitor_batch(session, tournament_id, discipline, payload, admin)


@router.post(BRACKET + "/competitors/import-registrations")
def import_registrations_as_competitors(
    tournament_id: int, discipline: str, payload: CompetitorRegistrationImport, session: DB, admin: Admin
):
    return roster_changes.import_registered_competitors(session, tournament_id, discipline, payload, admin)


@router.patch("/{tournament_id}/competitors/{competitor_id}")
def update_bracket_competitor_attendance(tournament_id: int, competitor_id: int, payload: CompetitorUpdate, session: DB, admin: Admin):
    return roster_changes.update_competitor_attendance(session, tournament_id, competitor_id, payload, admin)
