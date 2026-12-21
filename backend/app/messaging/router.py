"""Staff endpoints for reusable message preparation and history."""

from collections.abc import Callable
from typing import Annotated
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy.orm import Session

from app.auth.dependencies import require_admin
from app.auth.models import User
from app.auth.account_email import AccountEmailReadError
from app.core.db.session import get_session
from app.core.files import FileStorage
from app.messaging import dispatch, services
from app.messaging.files import (
    file_storage_factory,
    prepare_message_file,
    complete_message_file,
    delete_draft_file,
    read_message_file,
)
from app.messaging.schemas import (
    ConfirmationRequest,
    MessageFileRead,
    MessageFilePrepare,
    MessageFileUpload,
    MessageRead,
    PreviewRequest,
    PreviewResponse,
)
from config import settings

router = APIRouter(prefix="/api/staff/messaging")


@router.post("/files", status_code=status.HTTP_201_CREATED, response_model=MessageFileUpload)
def upload_file(
    payload: MessageFilePrepare,
    actor: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
    storage_factory: Annotated[Callable[[], FileStorage], Depends(file_storage_factory)],
):
    return prepare_message_file(session, actor, storage_factory, payload)


@router.post("/files/{file_id}/complete", response_model=MessageFileRead)
def complete_file(
    file_id: int,
    actor: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
    storage_factory: Annotated[Callable[[], FileStorage], Depends(file_storage_factory)],
):
    return complete_message_file(session, actor, file_id, storage_factory)


@router.get("/files/{file_id}")
def get_file(
    file_id: int,
    actor: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
    storage_factory: Annotated[Callable[[], FileStorage], Depends(file_storage_factory)],
) -> Response:
    file, body = read_message_file(session, actor, file_id, storage_factory)
    disposition = "inline" if file.kind == "inline" else "attachment"
    return Response(body, media_type=file.content_type, headers={
        "Cache-Control": "private, no-store",
        "Content-Disposition": f"{disposition}; filename*=UTF-8''{quote(file.file_name, safe='')}",
        "X-Content-Type-Options": "nosniff",
    })


@router.delete("/files/{file_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_file(
    file_id: int,
    actor: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
    storage_factory: Annotated[Callable[[], FileStorage], Depends(file_storage_factory)],
) -> Response:
    delete_draft_file(session, actor, file_id, storage_factory)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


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
                    actor: Annotated[User, Depends(require_admin)],
                    session: Annotated[Session, Depends(get_session)]):
    try:
        return services.preview(actor, payload, request.app.state.account_email_reader,
                                settings.SUPABASE_SERVICE_ROLE_KEY, settings.SMTP_FROM, session=session)
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
    except AccountEmailReadError as error:
        raise HTTPException(status_code=503, detail="Account emails unavailable") from error


@router.post("/confirm", response_model=MessageRead)
def confirm_message(payload: ConfirmationRequest, request: Request,
                    actor: Annotated[User, Depends(require_admin)],
                    session: Annotated[Session, Depends(get_session)],
                    storage_factory: Annotated[Callable[[], FileStorage], Depends(file_storage_factory)]):
    try:
        return dispatch.confirm(session, actor, payload.token, settings.SUPABASE_SERVICE_ROLE_KEY,
                                request.app.state.account_email_reader, request.app.state.mail_sender,
                                storage_factory=storage_factory)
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
