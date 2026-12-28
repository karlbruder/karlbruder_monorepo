"""Bounded delivery of application mail."""

import smtplib
import ssl
from dataclasses import dataclass, field
from email.errors import HeaderParseError
from email.headerregistry import Address, AddressHeader, HeaderRegistry
from email.message import EmailMessage, MIMEPart
from email.policy import SMTP
from typing import Protocol


class MailDeliveryError(Exception):
    """A mail delivery attempt failed with sanitized diagnostic details."""

    def __init__(self, message: str, *, stage: str = "unknown", smtp_code: int | None = None):
        super().__init__(message)
        self.stage = stage
        self.smtp_code = smtp_code


class MailUnavailableError(MailDeliveryError):
    """Application mail is disabled or unavailable."""


def validate_email_address(value: str) -> str:
    try:
        address = Address(addr_spec=value)
    except (ValueError, HeaderParseError) as error:
        raise ValueError("Invalid email address") from error
    if not address.username or not address.domain or any(c.isspace() for c in value):
        raise ValueError("Invalid email address")
    return value


def validate_sender_address(value: str) -> str:
    if not value.strip() or "\r" in value or "\n" in value:
        raise ValueError("Invalid sender address")
    header = HeaderRegistry()("From", value)
    assert isinstance(header, AddressHeader)
    if header.defects or len(header.addresses) != 1:
        raise ValueError("Invalid sender address")
    validate_email_address(header.addresses[0].addr_spec)
    return value


@dataclass(frozen=True)
class MailFile:
    name: str
    content_type: str
    body: bytes
    cid: str | None = None


class MailSender(Protocol):
    def send(
        self, *, from_address: str, recipient: str, subject: str, body: str,
        html_body: str | None = None, files: tuple[MailFile, ...] = (),
    ) -> None: ...


MAX_MIME_BYTES = 40_000_000


def build_mail(*, from_address: str, recipient: str, subject: str, body: str,
               html_body: str | None = None, files: tuple[MailFile, ...] = ()) -> EmailMessage:
    validate_email_address(recipient)
    message = EmailMessage(policy=SMTP)
    message["From"] = validate_sender_address(from_address)
    message["To"] = recipient
    message["Subject"] = subject
    message.set_content(body)
    if html_body is not None:
        message.add_alternative(html_body, subtype="html")
    html_part = message.get_body(preferencelist=("html",)) if html_body is not None else None
    for file in files:
        if file.cid is not None:
            if html_part is None:
                raise ValueError("Inline media needs an HTML part")
            _add_mail_file(html_part, file)
    for file in files:
        if file.cid is None:
            _add_mail_file(message, file)
    return message


def validate_mail_size(*, from_address: str, subject: str, body: str, html_body: str | None,
                       files: tuple[MailFile, ...]) -> None:
    # Reserve enough header space for a maximum-length recipient and SMTP dot-stuffing.
    recipient = f"{'a' * 64}@{'b' * 63}.{'c' * 63}.{'d' * 63}.example"
    message = build_mail(from_address=from_address, recipient=recipient, subject=subject,
                         body=body, html_body=html_body, files=files)
    wire = message.as_bytes(policy=SMTP)
    dot_stuffing = wire.count(b"\r\n.") + int(wire.startswith(b"."))
    if len(wire) + dot_stuffing >= MAX_MIME_BYTES:
        raise ValueError("Email exceeds the mail provider size limit")


@dataclass(frozen=True)
class SmtpMailSender:
    enabled: bool
    host: str | None
    port: int
    username: str | None
    password: str | None = field(repr=False)
    timeout: float
    starttls_enabled: bool = True

    def send(
        self, *, from_address: str, recipient: str, subject: str, body: str,
        html_body: str | None = None, files: tuple[MailFile, ...] = (),
    ) -> None:
        if not self.enabled:
            raise MailUnavailableError("Application mail is disabled")
        stage = "validate"
        try:
            message = build_mail(from_address=from_address, recipient=recipient, subject=subject,
                                 body=body, html_body=html_body, files=files)
            stage = "connect"
            with smtplib.SMTP(self.host or "", self.port, timeout=self.timeout) as smtp:
                if self.starttls_enabled:
                    stage = "starttls"
                    smtp.starttls(context=ssl.create_default_context())
                if self.username is not None:
                    stage = "authenticate"
                    assert self.password is not None
                    smtp.login(self.username, self.password)
                stage = "send"
                refused = smtp.send_message(message)
                if refused:
                    raise smtplib.SMTPRecipientsRefused(refused)
        except (smtplib.SMTPException, OSError, ValueError) as error:
            code = error.smtp_code if isinstance(error, smtplib.SMTPResponseException) else None
            raise MailDeliveryError(
                "Application mail delivery failed", stage=stage, smtp_code=code
            ) from error



def _add_mail_file(part: MIMEPart, file: MailFile) -> None:
    maintype, subtype = file.content_type.split("/", 1)
    if file.cid is not None:
        part.add_related(file.body, maintype=maintype, subtype=subtype, cid=f"<{file.cid}>",
                         disposition="inline", filename=file.name)
    else:
        part.add_attachment(file.body, maintype=maintype, subtype=subtype, filename=file.name)
