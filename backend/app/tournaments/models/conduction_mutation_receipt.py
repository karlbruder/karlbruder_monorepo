"""Accepted mutation response and request identity for safe retries."""

from uuid import UUID

from sqlalchemy import ForeignKey, String, Uuid, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db.base import BaseModel


class ConductionMutationReceipt(BaseModel):
    __tablename__ = "conduction_mutation_receipts"
    __table_args__ = (
        UniqueConstraint("actor_subject", "operation_scope", "idempotency_key", name="uq_conduction_receipt_key"),
        {"schema": "public"},
    )

    conduction_id: Mapped[int] = mapped_column(ForeignKey("public.tournament_conductions.id"), nullable=False)
    actor_subject: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    operation_scope: Mapped[str] = mapped_column(String(100), nullable=False)
    idempotency_key: Mapped[str] = mapped_column(String(200), nullable=False)
    request_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    response: Mapped[dict] = mapped_column(JSONB, nullable=False)
