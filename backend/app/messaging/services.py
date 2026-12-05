"""Prepare a side-effect-free, signed message review."""

import hashlib
import hmac
from datetime import UTC, datetime, timedelta
from email.headerregistry import HeaderRegistry
from html import escape
from uuid import uuid4

import jwt

from app.auth.account_email import AccountEmailReader
from app.auth.exceptions import AdminAccessRequiredException
from app.auth.models import User
from app.auth.supabase.roles import get_application_role
from app.core.mail import validate_email_address
from app.messaging.schemas import PreviewRequest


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
    return hmac.new(secret.encode(), b"messaging-review-v1", hashlib.sha256).digest()


def default_sender(actor: User, smtp_from: str) -> str:
    if actor.email:
        try:
            address = validate_email_address(actor.email)
            if address.rsplit("@", 1)[1].casefold() == "karlbruder.com":
                return address
        except ValueError:
            pass
    return HeaderRegistry()("From", smtp_from).addresses[0].addr_spec


def validate_message_sender(actor: User, sender: str, accounts: AccountEmailReader, *, current_email: str | None = None) -> str:
    address = validate_email_address(sender)
    if current_email is None:
        current_email = accounts.read_email(actor.id)
    if address.casefold() == current_email.casefold():
        return address
    if address.rsplit("@", 1)[1].casefold() != "karlbruder.com":
        raise ValueError("Alternate sender must use the karlbruder.com domain")
    if accounts.email_owned_by_another_user(address, actor.id):
        raise ValueError("Alternate sender belongs to another account")
    return address


def preview(actor: User, payload: PreviewRequest, accounts: AccountEmailReader, secret: str, smtp_from: str) -> dict:
    if get_application_role(actor) != "admin":
        raise AdminAccessRequiredException()
    current_email = accounts.read_email(actor.id)
    current_actor = actor.model_copy(update={"email": current_email})
    sender = validate_message_sender(current_actor, payload.sender if payload.sender is not None else default_sender(current_actor, smtp_from), accounts, current_email=current_email)
    plain, html = render_content(payload)
    emails = accounts.read_emails([recipient.user_id for recipient in payload.recipients])
    selected = [{"user_id": str(recipient.user_id), "name": recipient.name,
                 "email": emails.get(recipient.user_id)} for recipient in payload.recipients]
    data = {"actor": str(actor.id), "actor_email": current_email, "sender": sender, "subject": payload.subject,
            "text": plain, "html": html, "recipients": selected, "key": str(uuid4())}
    token = jwt.encode({**data, "exp": datetime.now(UTC) + timedelta(minutes=30)},
                       token_key(secret), algorithm="HS256")
    return {**data, "token": token, "count": len(selected)}
