"""Shared upload and download URL API contracts."""

from __future__ import annotations

from pydantic import BaseModel
from typing import TypedDict


class PaymentProofUploadUrlRead(BaseModel):
    storage_key: str
    upload_url: str
    expires_in_seconds: int
    required_headers: dict[str, str]


class PaymentProofDownloadUrlRead(BaseModel):
    download_url: str
    content_type: str
    expires_in_seconds: int


class UploadTicketRecord(TypedDict):
    storage_key: str
    upload_url: str
    expires_in_seconds: int
    required_headers: dict[str, str]


class SignedDownloadRecord(TypedDict):
    download_url: str
    content_type: str
    expires_in_seconds: int
