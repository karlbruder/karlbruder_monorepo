"""A person who competes, kept across tournaments.

The account and the identity document are optional. Each identifies one athlete.
"""

from uuid import UUID

from sqlalchemy import CheckConstraint, String, UniqueConstraint, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db.base import BaseModel


class Athlete(BaseModel):
    __tablename__ = "athletes"
    __table_args__ = (
        UniqueConstraint("user_id", name="uq_athletes_user_id"),
        UniqueConstraint(
            "identity_document_type",
            "identity_document_number_normalized",
            name="uq_athletes_identity_document",
        ),
        CheckConstraint(
            "identity_document_type IN ('cpf', 'passport')",
            name="ck_athletes_identity_document_type",
        ),
        CheckConstraint(
            "(identity_document_type IS NULL) = (identity_document_number_normalized IS NULL)",
            name="ck_athletes_identity_document_complete",
        ),
        {"schema": "public"},
    )

    user_id: Mapped[UUID | None] = mapped_column(Uuid(as_uuid=True))
    display_name: Mapped[str] = mapped_column(String(200), nullable=False)
    club: Mapped[str] = mapped_column(String(200), nullable=False)
    identity_document_type: Mapped[str | None] = mapped_column(String(10))
    identity_document_number_normalized: Mapped[str | None] = mapped_column(String(100))
