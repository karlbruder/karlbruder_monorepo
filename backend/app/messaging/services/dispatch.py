"""Confirm reviewed messages and retain one outcome per recipient."""

from collections.abc import Callable
from datetime import UTC, datetime
from html import escape, unescape
from uuid import UUID

import jwt
from app.core.db.bulk import bulk_create_objects
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.db.counters import object_exists
from app.core.db.crud import create_object, list_objects
from app.messaging.exceptions import MessageRejectedError
from app.auth.exceptions import AccountEmailReadError
from app.auth.services.account_email import AccountEmailReader
from app.auth.exceptions import AdminAccessRequiredException
from app.auth.models import User
from app.auth.supabase.roles import get_application_role
from app.core.files import FileStorage, FileStorageError, get_file_storage
from app.core.mail import MailDeliveryError, MailSender, validate_mail_size
from app.messaging.services.files import (
    load_files_by_message_id,
    build_message_file_read,
    load_mail_attachments,
    load_draft_files_for_message,
)
from app.messaging.exceptions import MessageConflictError, MessageNotFoundError
from app.messaging.models import Message, MessageFile, MessageRecipient
from app.messaging.services.messages import derive_review_token_key, validate_message_sender
from app.messaging.schemas import MessageRecord
from typing import overload


def _require_admin(actor: User) -> None:
    if get_application_role(actor) != "admin":
        raise AdminAccessRequiredException()


def _build_message_read(session: Session, message: Message, files: list[MessageFile]) -> MessageRecord:
    rows = list_objects(
        session, MessageRecipient, MessageRecipient.message_id == message.id, order_by=[MessageRecipient.id]
    ).all()
    return {"id": message.id, "author_id": str(message.author_id), "sender": message.sender,
            "subject": unescape(message.subject), "text": unescape(message.body_text),
            "html": message.body_html, "created_at": message.created_at,
            "files": [build_message_file_read(row) for row in files],
            "recipients": [{"user_id": str(r.user_id), "name": unescape(r.name),
                            "destination": r.destination, "outcome": r.outcome,
                            "attempted_at": r.attempted_at, "completed_at": r.completed_at}
                           for r in rows]}


@overload
def read_sent_messages(session: Session, actor: User) -> list[MessageRecord]: ...


@overload
def read_sent_messages(session: Session, actor: User, message_id: int) -> MessageRecord: ...


def read_sent_messages(
    session: Session, actor: User, message_id: int | None = None
) -> MessageRecord | list[MessageRecord]:
    _require_admin(actor)
    if message_id is not None:
        message = list_objects(session, Message, Message.id == message_id).one_or_none()
        if message is None:
            raise MessageNotFoundError("Message not found")
        files = load_files_by_message_id(session, [message_id])
        return _build_message_read(session, message, files.get(message_id, []))
    messages = list_objects(session, Message, order_by=[Message.id.desc()]).all()
    files = load_files_by_message_id(session, [message.id for message in messages])
    return [_build_message_read(session, message, files.get(message.id, [])) for message in messages]


def send_previewed_message(session: Session, actor: User, token: str,
            secret: str, accounts: AccountEmailReader, sender: MailSender,
            *, storage_factory: Callable[[], FileStorage] = get_file_storage) -> MessageRecord:
    _require_admin(actor)
    mail_files = None
    try:
        data = jwt.decode(token, derive_review_token_key(secret), algorithms=["HS256"],
                          options={"verify_exp": False, "require": ["exp"]})
        if data["actor"] != str(actor.id):
            raise ValueError("Review belongs to another user")
        existing = list_objects(
            session,
            Message,
            Message.confirmation_key == data["key"],
        ).one_or_none()
        if existing is None and data["exp"] <= datetime.now(UTC).timestamp():
            raise ValueError("Review expired")
        current_email = accounts.read_email(actor.id)
        if "actor_email" not in data or current_email != data["actor_email"]:
            raise ValueError("Sender changed; review the message again")
        validate_message_sender(actor, data["sender"], accounts, current_email=current_email)
        if existing is None:
            message = Message(confirmation_key=data["key"], author_id=actor.id, sender=data["sender"], subject=escape(data["subject"]),
                              body_text=escape(data["text"]), body_html=data["html"])
            create_object(session, message)
            rows = load_draft_files_for_message(
                session, actor, data.get("inline_ids", []), data.get("attachment_ids", []), lock=True,
            )
            snapshot = [{"id": row.id, "sha256": row.sha256,
                         "name": row.file.original_file_name, "content_type": row.file.content_type,
                         "size": row.file.size_bytes, "kind": row.kind} for row in rows]
            if snapshot != data.get("file_snapshot", []):
                raise ValueError("Files changed; review the message again")
            mail_files = load_mail_attachments(rows, storage_factory)
            validate_mail_size(from_address=data["sender"], subject=data["subject"], body=data["text"],
                               html_body=data["html"], files=mail_files)
            for row in rows:
                row.message_id = message.id
            bulk_create_objects(session, [
                MessageRecipient(message_id=message.id, user_id=UUID(item["user_id"]),
                                 name=escape(item["name"]), outcome="pending")
                for item in data["recipients"]
            ])
            session.commit()
        else:
            message = existing
    except jwt.PyJWTError as error:
        raise MessageRejectedError("Invalid review") from error
    except ValueError as error:
        session.rollback()
        raise MessageConflictError(str(error)) from error
    except FileStorageError:
        session.rollback()
        raise
    except IntegrityError as error:
        session.rollback()
        if getattr(getattr(error.orig, "diag", None), "constraint_name", None) != "messages_confirmation_key_key":
            raise
        existing = list_objects(
            session,
            Message,
            Message.confirmation_key == data["key"],
        ).one_or_none()
        if existing is None:
            raise
        message = existing

    message_id = message.id
    if mail_files is None:
        if object_exists(
            session,
            MessageRecipient,
            MessageRecipient.message_id == message_id,
            MessageRecipient.outcome == "pending",
        ):
            files = load_files_by_message_id(session, [message_id])
            mail_files = load_mail_attachments(files.get(message_id, []), storage_factory)
    file_options = {"files": mail_files} if mail_files else {}
    while True:
        # Keep the row locked until the lookup succeeds so an outage is retryable.
        row = session.scalar(select(MessageRecipient).where(
            MessageRecipient.message_id == message_id, MessageRecipient.outcome == "pending"
        ).order_by(MessageRecipient.id).with_for_update(skip_locked=True).limit(1))
        if row is None:
            if object_exists(
                session,
                MessageRecipient,
                MessageRecipient.message_id == message_id,
                MessageRecipient.outcome == "pending",
            ):
                raise AccountEmailReadError("Recipient lookup in progress")
            break
        try:
            address = accounts.read_emails([row.user_id]).get(row.user_id)
        except AccountEmailReadError:
            session.rollback()
            raise
        if address is None:
            row.outcome = "failed"
            row.completed_at = datetime.now(UTC)
            session.commit()
            continue
        row.destination = address
        row.attempted_at = datetime.now(UTC)
        row.outcome = "unresolved"
        session.commit()
        try:
            sender.send(from_address=data["sender"], recipient=address, subject=data["subject"],
                        body=data["text"], html_body=data["html"], **file_options)
            row.outcome = "accepted"
        except MailDeliveryError:
            row.outcome = "failed"
        row.completed_at = datetime.now(UTC)
        session.commit()
    files = load_files_by_message_id(session, [message_id])
    return _build_message_read(session, message, files.get(message_id, []))
