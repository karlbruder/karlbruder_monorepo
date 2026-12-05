"""Contracts for composing staff messages."""

from typing import Literal
from uuid import UUID
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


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
    paragraphs: list[Paragraph] = Field(min_length=1, max_length=100)
    recipients: list[RecipientSelection] = Field(min_length=1, max_length=10000)

    @model_validator(mode="after")
    def validate_document_and_recipients(self):
        if sum(len(run.text) for paragraph in self.paragraphs for run in paragraph.runs) > 100000:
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
