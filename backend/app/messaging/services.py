"""Prepare a side-effect-free, signed tournament message review."""

import hashlib
import hmac
from datetime import UTC, datetime, timedelta
from html import escape
from uuid import UUID, uuid4

import jwt
from sqlalchemy.orm import Session

from app.auth.account_email import AccountEmailReader, AccountEmailReadError
from app.auth.exceptions import AdminAccessRequiredException
from app.auth.models import User
from app.auth.supabase.roles import get_application_role
from app.core.mail import validate_email_address
from app.messaging.schemas import PreviewRequest
from app.tournaments.services.messaging_recipients import list_messaging_recipients


def recipients(session: Session, actor: User, tournament_id: int, accounts: AccountEmailReader) -> list[dict]:
    rows = list_messaging_recipients(session, actor, tournament_id)
    for row in rows:
        try:
            row["email"] = accounts.read_email(UUID(row["user_id"]))
        except AccountEmailReadError:
            row["email"] = None
    return rows


def render_content(payload: PreviewRequest) -> tuple[str, str]:
    text_parts = []
    html_parts = []
    for paragraph in payload.paragraphs:
        text_parts.append("".join(run.text for run in paragraph.runs))
        runs = []
        for run in paragraph.runs:
            value = escape(run.text).replace("\n", "<br>")
            if run.bold:
                value = f"<strong>{value}</strong>"
            if run.italic:
                value = f"<em>{value}</em>"
            if run.size != "normal":
                size = "small" if run.size == "small" else "large"
                value = f'<span style="font-size: {size}">{value}</span>'
            runs.append(value)
        html_parts.append(f"<p>{''.join(runs)}</p>")
    plain = "\n\n".join(text_parts)
    if not plain.strip():
        raise ValueError("Message body is required")
    return plain, "".join(html_parts)


def token_key(secret: str) -> bytes:
    return hmac.new(secret.encode(), b"tournament-messaging-review-v1", hashlib.sha256).digest()


def preview(session: Session, actor: User, tournament_id: int, payload: PreviewRequest,
            accounts: AccountEmailReader, secret: str) -> dict:
    if get_application_role(actor) != "admin":
        raise AdminAccessRequiredException()
    sender = validate_email_address(actor.email or "")
    all_rows = recipients(session, actor, tournament_id, accounts)
    by_id = {row["registration_id"]: row for row in all_rows}
    if any(identifier not in by_id for identifier in payload.recipient_ids):
        raise ValueError("A recipient does not belong to this tournament")
    selected = [by_id[identifier] for identifier in payload.recipient_ids]
    plain, html = render_content(payload)
    data = {"actor": str(actor.id), "tournament_id": tournament_id, "sender": sender,
            "subject": payload.subject, "text": plain, "html": html,
            "recipients": selected, "key": str(uuid4())}
    token = jwt.encode({**data, "exp": datetime.now(UTC) + timedelta(minutes=30)},
                       token_key(secret), algorithm="HS256")
    return {**data, "token": token, "count": len(selected)}
