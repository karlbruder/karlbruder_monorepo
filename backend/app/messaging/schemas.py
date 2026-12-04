"""Contracts for composing tournament messages."""

from typing import Literal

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


class PreviewRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    subject: str = Field(min_length=1, max_length=200)
    paragraphs: list[Paragraph] = Field(min_length=1, max_length=100)
    recipient_ids: list[int] = Field(min_length=1, max_length=10000)

    @model_validator(mode="after")
    def limit_document_size(self):
        if sum(len(run.text) for paragraph in self.paragraphs for run in paragraph.runs) > 100000:
            raise ValueError("Message body is too long")
        return self

    @field_validator("subject")
    @classmethod
    def valid_subject(cls, value: str) -> str:
        value = value.strip()
        if not value or "\n" in value or "\r" in value:
            raise ValueError("A single-line subject is required")
        return value

    @field_validator("recipient_ids")
    @classmethod
    def unique_recipients(cls, value: list[int]) -> list[int]:
        if len(value) != len(set(value)):
            raise ValueError("Recipients must be unique")
        return value


class ConfirmationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    token: str = Field(min_length=1)
