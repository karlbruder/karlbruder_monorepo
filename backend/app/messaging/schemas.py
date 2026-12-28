"""Contracts for composing staff messages."""

from typing import Annotated, Literal
from uuid import UUID
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from typing import TypedDict


FileKind = Literal["inline", "attachment"]


class MessageFilePrepare(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=1, max_length=255)
    content_type: str
    size_bytes: int = Field(gt=0, le=5 * 1024 * 1024)
    kind: FileKind


class MessageFileUpload(BaseModel):
    id: int
    upload_url: str
    expires_in_seconds: int
    required_headers: dict[str, str]


class MessageFileRead(BaseModel):
    id: int
    kind: FileKind
    file_name: str
    content_type: str
    size_bytes: int
    cid: str | None


class TextRun(BaseModel):
    model_config = ConfigDict(extra="forbid")
    text: str = Field(max_length=10000)
    bold: bool = False
    italic: bool = False
    size: Literal["small", "normal", "large"] = "normal"


class Paragraph(BaseModel):
    model_config = ConfigDict(extra="forbid")
    runs: list[TextRun] = Field(max_length=100)


class RecipientSelection(BaseModel):
    model_config = ConfigDict(extra="forbid")
    user_id: UUID
    name: str = Field(min_length=1, max_length=200)


class PreviewRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    sender: str | None = Field(default=None, max_length=320)
    subject: str = Field(min_length=1, max_length=200)
    paragraphs: list[Paragraph] | None = Field(default=None, min_length=1, max_length=100)
    html: str | None = Field(default=None, min_length=1, max_length=200000)
    attachment_ids: list[Annotated[int, Field(gt=0)]] = Field(default_factory=list, max_length=10)
    recipients: list[RecipientSelection] = Field(min_length=1, max_length=10000)

    @model_validator(mode="after")
    def validate_document_and_recipients(self):
        if (self.paragraphs is None) == (self.html is None):
            raise ValueError("Submit either HTML or paragraphs")
        if len(set(self.attachment_ids)) != len(self.attachment_ids):
            raise ValueError("Attachments must be unique")
        if sum(len(run.text) for paragraph in (self.paragraphs or []) for run in paragraph.runs) > 100000:
            raise ValueError("Message body is too long")
        ids = [recipient.user_id for recipient in self.recipients]
        if len(ids) != len(set(ids)):
            raise ValueError("Recipients must be unique")
        return self

    @field_validator("subject")
    @classmethod
    def valid_subject(cls, value: str) -> str:
        value = value.strip()
        if not value or "\n" in value or "\r" in value:
            raise ValueError("A single-line subject is required")
        return value


class ConfirmationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    token: str = Field(min_length=1)


class PreviewRecipient(BaseModel):
    user_id: UUID
    name: str
    email: str | None


class PreviewResponse(BaseModel):
    sender: str
    subject: str
    text: str
    html: str
    recipients: list[PreviewRecipient]
    token: str
    count: int
    files: list[MessageFileRead]


class MessageRecipientRead(BaseModel):
    user_id: UUID
    name: str
    destination: str | None
    outcome: Literal["pending", "unresolved", "accepted", "failed"]
    attempted_at: datetime | None
    completed_at: datetime | None


class MessageRead(BaseModel):
    id: int
    author_id: UUID
    sender: str
    subject: str
    text: str
    html: str
    created_at: datetime
    recipients: list[MessageRecipientRead]
    files: list[MessageFileRead]


class MessageRecipientRecord(TypedDict):
    user_id: str
    name: str
    destination: str | None
    outcome: str
    attempted_at: datetime | None
    completed_at: datetime | None


class MessageRecord(TypedDict):
    id: int
    author_id: str
    sender: str
    subject: str
    text: str
    html: str
    created_at: datetime
    files: list[MessageFileRead]
    recipients: list[MessageRecipientRecord]


class SelectedRecipientRecord(TypedDict):
    user_id: str
    name: str
    email: str | None


class ReviewedFileRecord(TypedDict):
    id: int
    sha256: str | None
    name: str
    content_type: str
    size: int
    kind: str


class ReviewedMessageRecord(TypedDict):
    """The content signed into a review token."""

    actor: str
    actor_email: str
    sender: str
    subject: str
    text: str
    html: str
    recipients: list[SelectedRecipientRecord]
    key: str
    inline_ids: list[int]
    attachment_ids: list[int]
    file_snapshot: list[ReviewedFileRecord]


class MessagePreviewRecord(ReviewedMessageRecord):
    token: str
    count: int
    files: list[MessageFileRead]
