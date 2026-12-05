"""Staff endpoints for reusable message preparation and history."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.auth.dependencies import require_admin
from app.auth.models import User
from app.auth.account_email import AccountEmailReadError
from app.core.db.session import get_session
from app.messaging import dispatch, services
from app.messaging.schemas import ConfirmationRequest, MessageRead, PreviewRequest, PreviewResponse
from config import settings

router = APIRouter(prefix="/api/staff/messaging")


@router.get("/default-sender")
def get_default_sender(request: Request, actor: Annotated[User, Depends(require_admin)]) -> dict[str, str]:
    try:
        accounts = request.app.state.account_email_reader
        email = accounts.read_email(actor.id)
        current_actor = actor.model_copy(update={"email": email})
        sender = services.default_sender(current_actor, settings.SMTP_FROM)
        return {"sender": services.validate_message_sender(current_actor, sender, accounts, current_email=email)}
    except ValueError as error:
        raise HTTPException(status_code=422, detail="Configured default sender is not eligible") from error
    except AccountEmailReadError as error:
        raise HTTPException(status_code=503, detail="Account emails unavailable") from error


@router.post("/preview", response_model=PreviewResponse)
def preview_message(payload: PreviewRequest, request: Request,
                    actor: Annotated[User, Depends(require_admin)]):
    try:
        return services.preview(actor, payload, request.app.state.account_email_reader,
                                settings.SUPABASE_SERVICE_ROLE_KEY, settings.SMTP_FROM)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    except AccountEmailReadError as error:
        raise HTTPException(status_code=503, detail="Account emails unavailable") from error


@router.post("/confirm", response_model=MessageRead)
def confirm_message(payload: ConfirmationRequest, request: Request,
                    actor: Annotated[User, Depends(require_admin)],
                    session: Annotated[Session, Depends(get_session)]):
    try:
        return dispatch.confirm(session, actor, payload.token, settings.SUPABASE_SERVICE_ROLE_KEY,
                                request.app.state.account_email_reader, request.app.state.mail_sender)
    except ValueError as error:
        raise HTTPException(status_code=409, detail=str(error)) from error
    except AccountEmailReadError as error:
        raise HTTPException(status_code=503, detail="Account emails unavailable") from error


@router.get("/messages", response_model=list[MessageRead])
def list_messages(actor: Annotated[User, Depends(require_admin)],
                  session: Annotated[Session, Depends(get_session)]):
    return dispatch.history(session, actor)


@router.get("/messages/{message_id}", response_model=MessageRead)
def read_message(message_id: int, actor: Annotated[User, Depends(require_admin)],
                 session: Annotated[Session, Depends(get_session)]):
    try:
        return dispatch.history(session, actor, message_id)
    except ValueError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
