"""Sporting projection and admin-only competition operations."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session
from app.auth.dependencies import get_current_user, require_admin
from app.auth.models import AnonymousUser, User
from app.core.db.session import get_session
from app.core.files import FileStorage, get_file_storage
from app.tournaments.brackets.competition_actions import apply_competition_action
from app.tournaments.brackets.competition_views import (
    projection,
    competition_options,
    points_for,
)
from app.tournaments.brackets.schemas import Action
from app.tournaments.brackets.roster.registrations import (
    competition_registration_rows,
)
from app.tournaments.configuration.bracket_settings import load_bracket_settings
from app.tournaments.brackets.competition_store import (
    load_competition_state,
)
from app.tournaments.configuration.catalog import load_visible_tournament
from app.tournaments.brackets.bracket_errors import CompetitionError
from app.tournaments.brackets.phases.qualification_pairings import (
    PairingAuthorizationRequired,
)

router = APIRouter()
DB = Annotated[Session, Depends(get_session)]
Viewer = Annotated[User | AnonymousUser, Depends(get_current_user)]
Admin = Annotated[User, Depends(require_admin)]


@router.get("/api/tournaments/{tournament_id}/competition")
def overview(tournament_id: int, session: DB, user: Viewer):
    t = load_visible_tournament(session, tournament_id, user)
    settings = load_bracket_settings(session, t)
    return {
        "id": t.id,
        "name": t.name,
        "description": t.description,
        "location": t.location,
        "starts_at": t.starts_at,
        "disciplines": competition_options(settings),
    }


@router.get("/api/tournaments/{tournament_id}/competition-cover")
def competition_cover(
    tournament_id: int,
    session: DB,
    user: Viewer,
    storage: Annotated[FileStorage, Depends(get_file_storage)],
):
    from app.tournaments.configuration import tournament_cover

    return {"url": tournament_cover.cover_url(session, storage, tournament_id, user)}


@router.get("/api/tournaments/{tournament_id}/competition/{discipline}")
def public_competition(tournament_id: int, discipline: str, session: DB, user: Viewer):
    t = load_visible_tournament(session, tournament_id, user)
    settings = load_bracket_settings(session, t)
    row, state = load_competition_state(
        session, t, discipline, points_for(settings, discipline)
    )
    return projection(t, settings, row, state)


@router.get("/api/staff/tournaments/{tournament_id}/competition/{discipline}")
def staff_competition(tournament_id: int, discipline: str, session: DB, admin: Admin):
    t = load_visible_tournament(session, tournament_id, admin)
    settings = load_bracket_settings(session, t)
    row, state = load_competition_state(
        session, t, discipline, points_for(settings, discipline)
    )
    return projection(t, settings, row, state, True)


@router.get("/api/staff/tournaments/{tournament_id}/competition-registrations")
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
        for row in competition_registration_rows(session, tournament, discipline=discipline)
    ]


@router.post("/api/staff/tournaments/{tournament_id}/competition/{discipline}/actions")
def mutate(
    tournament_id: int, discipline: str, payload: Action, session: DB, admin: Admin
):
    try:
        return apply_competition_action(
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
    except CompetitionError as error:
        raise HTTPException(409, str(error)) from error
