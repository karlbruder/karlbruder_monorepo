"""Contracts shared by tournament subdomains."""

from __future__ import annotations

from pydantic import BaseModel
from typing import Any, TypedDict

# Default of an update field that cannot be null. Pydantic does not validate
# defaults, so the field may be left out but an explicit null is rejected.
OMITTED: Any = None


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
