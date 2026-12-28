"""Prepare a side-effect-free, signed message review."""

import hashlib
import hmac
from datetime import UTC, datetime, timedelta
from email.headerregistry import AddressHeader, HeaderRegistry
from uuid import uuid4

import jwt
from sqlalchemy.orm import Session

from app.auth.services.account_email import AccountEmailReader
from app.auth.exceptions import AdminAccessRequiredException
from app.auth.models import User
from app.auth.supabase.roles import get_application_role
from app.core.mail import validate_email_address
from app.messaging.exceptions import MessageRejectedError
from app.messaging.services.content import render_legacy_content, render_rich_content
from app.messaging.services.files import build_message_file_read, load_draft_files_for_message
from app.messaging.schemas import PreviewRequest
from app.messaging.schemas import MessagePreviewRecord, ReviewedMessageRecord, SelectedRecipientRecord


def derive_review_token_key(secret: str) -> bytes:
    return hmac.new(secret.encode(), b"messaging-review-v1", hashlib.sha256).digest()


def derive_default_sender_address(actor: User, smtp_from: str) -> str:
    if actor.email:
        try:
            address = validate_email_address(actor.email)
            if address.rsplit("@", 1)[1].casefold() == "karlbruder.com":
                return address
        except ValueError:
            pass
    header = HeaderRegistry()("From", smtp_from)
    assert isinstance(header, AddressHeader)
    return header.addresses[0].addr_spec


def validate_message_sender(actor: User, sender: str, accounts: AccountEmailReader, *, current_email: str | None = None) -> str:
    address = validate_email_address(sender)
    if current_email is None:
        current_email = accounts.read_email(actor.id)
    if address.casefold() == current_email.casefold():
        return address
    if address.rsplit("@", 1)[1].casefold() != "karlbruder.com":
        raise ValueError("Alternate sender must use the karlbruder.com domain")
    if accounts.is_email_owned_by_another_user(address, actor.id):
        raise ValueError("Alternate sender belongs to another account")
    return address


def read_default_sender_address(actor: User, accounts: AccountEmailReader, smtp_from: str) -> str:
    email = accounts.read_email(actor.id)
    current_actor = actor.model_copy(update={"email": email})
    try:
        sender = derive_default_sender_address(current_actor, smtp_from)
        return validate_message_sender(current_actor, sender, accounts, current_email=email)
    except ValueError as error:
        raise MessageRejectedError("Configured default sender is not eligible") from error


def create_message_preview(
    actor: User, payload: PreviewRequest, accounts: AccountEmailReader, secret: str, smtp_from: str,
    *, session: Session | None = None,
) -> MessagePreviewRecord:
    try:
        if get_application_role(actor) != "admin":
            raise AdminAccessRequiredException()
        current_email = accounts.read_email(actor.id)
        current_actor = actor.model_copy(update={"email": current_email})
        sender = validate_message_sender(current_actor, payload.sender if payload.sender is not None else derive_default_sender_address(current_actor, smtp_from), accounts, current_email=current_email)
        if payload.html is None:
            plain, html = render_legacy_content(payload)
            inline_ids: list[int] = []
        else:
            plain, html, inline_ids = render_rich_content(payload.html)
        rows = []
        if inline_ids or payload.attachment_ids:
            if session is None:
                raise ValueError("Message file selection requires a database session")
            rows = load_draft_files_for_message(session, actor, inline_ids, payload.attachment_ids)
        emails = accounts.read_emails([recipient.user_id for recipient in payload.recipients])
        selected: list[SelectedRecipientRecord] = [{"user_id": str(recipient.user_id), "name": recipient.name,
                     "email": emails.get(recipient.user_id)} for recipient in payload.recipients]
        data: ReviewedMessageRecord = {"actor": str(actor.id), "actor_email": current_email, "sender": sender, "subject": payload.subject,
                "text": plain, "html": html, "recipients": selected, "key": str(uuid4()),
                "inline_ids": inline_ids, "attachment_ids": payload.attachment_ids,
                "file_snapshot": [{"id": row.id, "sha256": row.sha256,
                                   "name": row.file.original_file_name, "content_type": row.file.content_type,
                                   "size": row.file.size_bytes, "kind": row.kind} for row in rows]}
        token = jwt.encode({**data, "exp": datetime.now(UTC) + timedelta(minutes=30)},
                           derive_review_token_key(secret), algorithm="HS256")
        return {**data, "token": token, "count": len(selected), "files": [build_message_file_read(row) for row in rows]}
    except ValueError as error:
        raise MessageRejectedError(str(error)) from error
