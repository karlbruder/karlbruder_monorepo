"""Admin-only bracket and penalty operations."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.auth.dependencies import require_admin
from app.auth.models import User
from app.core.db.session import get_session
from app.tournaments.brackets.exceptions import BracketError, PairingAuthorizationRequired
from app.tournaments.brackets.schemas.actions import Action, PenaltyDelete, PenaltyWrite
from app.tournaments.brackets.services.actions import apply_bracket_action
from app.tournaments.brackets.services.matches.penalties import (
    create_penalty,
    delete_penalty,
    update_penalty,
)
from app.tournaments.brackets.services.roster.registrations import competitor_registration_rows
from app.tournaments.brackets.services.matches.details import (
    apply_match_action,
    apply_match_penalty,
    match_details,
)
from app.tournaments.brackets.services.store import load_bracket_state
from app.tournaments.brackets.services.views import points_for, projection
from app.tournaments.configuration.services.bracket_settings import load_bracket_settings
from app.tournaments.configuration.services.catalog import load_visible_tournament

router = APIRouter(prefix="/api/staff/tournaments")
DB = Annotated[Session, Depends(get_session)]
Admin = Annotated[User, Depends(require_admin)]


@router.get("/{tournament_id}/brackets/{discipline}")
def staff_bracket(tournament_id: int, discipline: str, session: DB, admin: Admin):
    t = load_visible_tournament(session, tournament_id, admin)
    settings = load_bracket_settings(session, t)
    row, state = load_bracket_state(
        session, t, discipline, points_for(settings, discipline)
    )
    return projection(t, settings, row, state, True)


@router.get("/{tournament_id}/competitor-candidates")
def eligible_registrations(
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
        for row in competitor_registration_rows(session, tournament, discipline=discipline)
    ]


@router.post("/{tournament_id}/brackets/{discipline}/actions")
def mutate(
    tournament_id: int, discipline: str, payload: Action, session: DB, admin: Admin
):
    try:
        return apply_bracket_action(
            tournament_id, discipline, payload, session, admin
        )
    except PairingAuthorizationRequired as error:
        raise HTTPException(
            409,
            {
                "code": "PAIRING_AUTHORIZATION_REQUIRED",
                "message": "Pairing authorization required",
            },
        ) from error
    except BracketError as error:
        raise HTTPException(409, str(error)) from error


@router.post("/{tournament_id}/brackets/{discipline}/penalties")
def create(
    tournament_id: int,
    discipline: str,
    payload: PenaltyWrite,
    session: DB,
    admin: Admin,
):
    try:
        return create_penalty(session, tournament_id, discipline, payload, admin)
    except BracketError as error:
        raise HTTPException(409, str(error)) from error


@router.patch(
    "/{tournament_id}/brackets/{discipline}/penalties/{penalty_id}"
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
    except BracketError as error:
        raise HTTPException(409, str(error)) from error


@router.delete(
    "/{tournament_id}/brackets/{discipline}/penalties/{penalty_id}"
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
    except BracketError as error:
        raise HTTPException(409, str(error)) from error


@router.get("/{tournament_id}/matches/{match_id}")
def staff_match(tournament_id: int, match_id: int, session: DB, admin: Admin):
    return match_details(session, tournament_id, match_id, admin, staff=True)


@router.post("/{tournament_id}/matches/{match_id}/actions")
def mutate_match(tournament_id: int, match_id: int, payload: Action, session: DB, admin: Admin):
    if payload.action not in {"start_match", "save_match", "video", "reopen_match", "restart_match"}:
        raise HTTPException(422, "Not a match action")
    try:
        return apply_match_action(session, tournament_id, match_id, payload, admin)
    except BracketError as error:
        raise HTTPException(409, str(error)) from error


@router.post("/{tournament_id}/matches/{match_id}/penalties")
def create_match_penalty(tournament_id: int, match_id: int, payload: PenaltyWrite, session: DB, admin: Admin):
    try:
        return apply_match_penalty(session, tournament_id, match_id, payload, admin)
    except BracketError as error:
        raise HTTPException(409, str(error)) from error


@router.patch("/{tournament_id}/matches/{match_id}/penalties/{penalty_id}")
def update_match_penalty(tournament_id: int, match_id: int, penalty_id: int, payload: PenaltyWrite, session: DB, admin: Admin):
    try:
        return apply_match_penalty(session, tournament_id, match_id, payload, admin, penalty_id=penalty_id)
    except BracketError as error:
        raise HTTPException(409, str(error)) from error


@router.delete("/{tournament_id}/matches/{match_id}/penalties/{penalty_id}")
def delete_match_penalty(tournament_id: int, match_id: int, penalty_id: int, payload: PenaltyDelete, session: DB, admin: Admin):
    try:
        return apply_match_penalty(session, tournament_id, match_id, payload, admin, penalty_id=penalty_id, delete=True)
    except BracketError as error:
        raise HTTPException(409, str(error)) from error
