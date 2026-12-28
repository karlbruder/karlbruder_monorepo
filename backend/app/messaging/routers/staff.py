"""Staff endpoints for reusable message preparation and history."""

from collections.abc import Callable
from typing import Annotated
from urllib.parse import quote

from fastapi import APIRouter, Depends, Request, Response, status
from sqlalchemy.orm import Session

from app.auth.dependencies import require_admin
from app.auth.models import User
from app.core.db.session import get_session
from app.core.files import FileStorage
from app.messaging.services import dispatch, messages as services
from app.messaging.services.files import (
    provide_file_storage_factory,
    prepare_message_file_upload,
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
from app.messaging.schemas import MessagePreviewRecord, MessageRecord

router = APIRouter(prefix="/api/staff/messaging")


@router.post("/files", status_code=status.HTTP_201_CREATED, response_model=MessageFileUpload)
def create_message_file_upload(
    payload: MessageFilePrepare,
    actor: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
    storage_factory: Annotated[Callable[[], FileStorage], Depends(provide_file_storage_factory)],
) -> MessageFileUpload:
    return prepare_message_file_upload(session, actor, storage_factory, payload)


@router.post("/files/{file_id}/complete", response_model=MessageFileRead)
def complete_message_file_upload(
    file_id: int,
    actor: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
    storage_factory: Annotated[Callable[[], FileStorage], Depends(provide_file_storage_factory)],
) -> MessageFileRead:
    return complete_message_file(session, actor, file_id, storage_factory)


@router.get("/files/{file_id}")
def download_message_file(
    file_id: int,
    actor: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
    storage_factory: Annotated[Callable[[], FileStorage], Depends(provide_file_storage_factory)],
) -> Response:
    file, body = read_message_file(session, actor, file_id, storage_factory)
    disposition = "inline" if file.kind == "inline" else "attachment"
    return Response(body, media_type=file.content_type, headers={
        "Cache-Control": "private, no-store",
        "Content-Disposition": f"{disposition}; filename*=UTF-8''{quote(file.file_name, safe='')}",
        "X-Content-Type-Options": "nosniff",
    })


@router.delete("/files/{file_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_draft_message_file(
    file_id: int,
    actor: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
    storage_factory: Annotated[Callable[[], FileStorage], Depends(provide_file_storage_factory)],
) -> Response:
    delete_draft_file(session, actor, file_id, storage_factory)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/default-sender")
def read_default_message_sender(request: Request, actor: Annotated[User, Depends(require_admin)]) -> dict[str, str]:
    accounts = request.app.state.account_email_reader
    return {"sender": services.read_default_sender_address(actor, accounts, settings.SMTP_FROM)}


@router.post("/preview", response_model=PreviewResponse)
def preview_staff_message(payload: PreviewRequest, request: Request,
                    actor: Annotated[User, Depends(require_admin)],
                    session: Annotated[Session, Depends(get_session)]) -> MessagePreviewRecord:
    return services.create_message_preview(actor, payload, request.app.state.account_email_reader,
                            settings.SUPABASE_SERVICE_ROLE_KEY, settings.SMTP_FROM, session=session)


@router.post("/messages", response_model=MessageRead)
def send_previewed_staff_message(payload: ConfirmationRequest, request: Request,
                    actor: Annotated[User, Depends(require_admin)],
                    session: Annotated[Session, Depends(get_session)],
                    storage_factory: Annotated[Callable[[], FileStorage], Depends(provide_file_storage_factory)]) -> MessageRecord:
    return dispatch.send_previewed_message(session, actor, payload.token, settings.SUPABASE_SERVICE_ROLE_KEY,
                            request.app.state.account_email_reader, request.app.state.mail_sender,
                            storage_factory=storage_factory)


@router.get("/messages", response_model=list[MessageRead])
def list_sent_staff_messages(actor: Annotated[User, Depends(require_admin)],
                  session: Annotated[Session, Depends(get_session)]) -> list[MessageRecord]:
    return dispatch.read_sent_messages(session, actor)


@router.get("/messages/{message_id}", response_model=MessageRead)
def read_sent_staff_message(message_id: int, actor: Annotated[User, Depends(require_admin)],
                 session: Annotated[Session, Depends(get_session)]) -> MessageRecord:
    return dispatch.read_sent_messages(session, actor, message_id)
