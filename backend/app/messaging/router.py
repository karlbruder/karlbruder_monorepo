"""Staff endpoints for tournament message preparation."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.auth.dependencies import require_admin
from app.auth.models import User
from app.core.db.session import get_session
from app.messaging import dispatch, services
from app.messaging.schemas import ConfirmationRequest, PreviewRequest
from config import settings

router = APIRouter(prefix="/api/staff/tournaments/{tournament_id}/messaging")


@router.get("/recipients")
def get_recipients(tournament_id: int, request: Request,
                   actor: Annotated[User, Depends(require_admin)],
                   session: Annotated[Session, Depends(get_session)]):
    return services.recipients(session, actor, tournament_id, request.app.state.account_email_reader)


@router.post("/preview")
def preview_message(tournament_id: int, payload: PreviewRequest, request: Request,
                    actor: Annotated[User, Depends(require_admin)],
                    session: Annotated[Session, Depends(get_session)]):
    try:
        return services.preview(session, actor, tournament_id, payload,
                                request.app.state.account_email_reader,
                                settings.SUPABASE_SERVICE_ROLE_KEY)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error


@router.post("/confirm")
def confirm_message(tournament_id: int, payload: ConfirmationRequest, request: Request,
                    actor: Annotated[User, Depends(require_admin)],
                    session: Annotated[Session, Depends(get_session)]):
    try:
        return dispatch.confirm(session, actor, tournament_id, payload.token,
                                settings.SUPABASE_SERVICE_ROLE_KEY,
                                request.app.state.account_email_reader, request.app.state.mail_sender)
    except ValueError as error:
        raise HTTPException(status_code=409, detail=str(error)) from error


@router.get("/messages")
def list_messages(tournament_id: int, actor: Annotated[User, Depends(require_admin)],
                  session: Annotated[Session, Depends(get_session)]):
    return dispatch.history(session, actor, tournament_id)


@router.get("/messages/{message_id}")
def read_message(tournament_id: int, message_id: int, actor: Annotated[User, Depends(require_admin)],
                 session: Annotated[Session, Depends(get_session)]):
    try:
        return dispatch.history(session, actor, tournament_id, message_id)
    except ValueError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
