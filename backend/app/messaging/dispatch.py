"""Confirm reviewed messages and retain one outcome per recipient."""

from datetime import UTC, datetime
from html import escape, unescape
from uuid import UUID

import jwt
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth.account_email import AccountEmailReadError, AccountEmailReader
from app.auth.exceptions import AdminAccessRequiredException
from app.auth.models import User
from app.auth.supabase.roles import get_application_role
from app.core.mail import MailDeliveryError, MailSender
from app.messaging.models import Message, MessageRecipient
from app.messaging.services import token_key
from app.tournaments.services.messaging_recipients import list_messaging_recipients


def _authorize(actor: User):
    if get_application_role(actor) != "admin":
        raise AdminAccessRequiredException()


def _read(session: Session, message: Message) -> dict:
    rows = session.scalars(select(MessageRecipient).where(
        MessageRecipient.message_id == message.id).order_by(MessageRecipient.id)).all()
    return {"id": message.id, "tournament_id": message.tournament_id,
            "author_id": str(message.author_id), "sender": message.sender,
            "subject": unescape(message.subject), "text": unescape(message.body_text),
            "html": message.body_html, "created_at": message.created_at,
            "recipients": [{"registration_id": r.registration_id,
                            "registration_number": r.registration_number,
                            "user_id": str(r.user_id), "name": unescape(r.name),
                            "destination": r.destination, "outcome": r.outcome,
                            "attempted_at": r.attempted_at, "completed_at": r.completed_at}
                           for r in rows]}


def history(session: Session, actor: User, tournament_id: int, message_id: int | None = None):
    _authorize(actor)
    query = select(Message).where(Message.tournament_id == tournament_id)
    if message_id is not None:
        message = session.scalar(query.where(Message.id == message_id))
        if message is None:
            raise ValueError("Message not found")
        return _read(session, message)
    return [_read(session, message) for message in session.scalars(query.order_by(Message.id.desc())).all()]


def confirm(session: Session, actor: User, tournament_id: int, token: str,
            secret: str, accounts: AccountEmailReader, sender: MailSender):
    _authorize(actor)
    try:
        data = jwt.decode(token, token_key(secret), algorithms=["HS256"],
                          options={"verify_exp": False, "require": ["exp"]})
        if data["actor"] != str(actor.id) or data["tournament_id"] != tournament_id:
            raise ValueError("Review belongs to another user or tournament")
        existing = session.scalar(select(Message).where(Message.confirmation_key == data["key"]))
        if existing is not None:
            return _read(session, existing)
        if data["exp"] <= datetime.now(UTC).timestamp():
            raise ValueError("Review expired")
        if actor.email != data["sender"]:
            raise ValueError("Sender changed; review the message again")
        current = {r["registration_id"]: r for r in list_messaging_recipients(session, actor, tournament_id)}
        if any(r["registration_id"] not in current or
               current[r["registration_id"]]["user_id"] != r["user_id"] for r in data["recipients"]):
            raise ValueError("Recipients changed; review the message again")
        message = Message(confirmation_key=data["key"], tournament_id=tournament_id,
                          author_id=actor.id, sender=data["sender"], subject=escape(data["subject"]),
                          body_text=escape(data["text"]), body_html=data["html"])
        session.add(message)
        session.flush()
        for item in data["recipients"]:
            session.add(MessageRecipient(message_id=message.id, registration_id=item["registration_id"],
                        registration_number=item["registration_number"], user_id=UUID(item["user_id"]),
                        name=escape(item["name"]), outcome="pending"))
        session.commit()
    except jwt.PyJWTError as error:
        raise ValueError("Invalid review") from error
    except IntegrityError as error:
        session.rollback()
        if getattr(getattr(error.orig, "diag", None), "constraint_name", None) != "messages_confirmation_key_key":
            raise
        existing = session.scalar(select(Message).where(Message.confirmation_key == data["key"]))
        if existing is None:
            raise
        return _read(session, existing)

    message_id = message.id
    rows = session.scalars(select(MessageRecipient).where(MessageRecipient.message_id == message_id)
                           .order_by(MessageRecipient.id)).all()
    for row in rows:
        try:
            address = accounts.read_email(row.user_id)
        except AccountEmailReadError:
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
                        body=data["text"], html_body=data["html"])
            row.outcome = "accepted"
        except MailDeliveryError:
            row.outcome = "failed"
        row.completed_at = datetime.now(UTC)
        session.commit()
    return _read(session, message)
