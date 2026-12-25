"""One editable disciplinary card for a competitor in a bracket."""

from datetime import datetime
from uuid import UUID

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Integer, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db.base import BaseModel

PENALTY_COLORS = ("warning", "yellow", "red", "black")


class Penalty(BaseModel):
    __tablename__ = "penalties"
    __table_args__ = (
        CheckConstraint(
            "color IN ('warning', 'yellow', 'red', 'black')",
            name="ck_penalty_color",
        ),
        CheckConstraint(
            "("
            "color IN ('warning', 'black') AND deduction IS NULL"
            ") OR ("
            "color IN ('yellow', 'red') AND deduction BETWEEN 1 AND 3"
            ")",
            name="ck_penalty_deduction",
        ),
        CheckConstraint(
            "(color IN ('warning', 'yellow') AND match_id IS NOT NULL) OR "
            "(color = 'red' AND (match_id IS NOT NULL OR phase_id IS NOT NULL)) OR "
            "(color = 'black')",
            name="ck_penalty_scope",
        ),
        CheckConstraint(
            "match_id IS NULL OR phase_id IS NULL",
            name="ck_penalty_match_or_phase",
        ),
        {"schema": "public"},
    )

    competitor_id: Mapped[int] = mapped_column(
        ForeignKey("public.competitors.id", ondelete="CASCADE"), nullable=False
    )
    match_id: Mapped[int | None] = mapped_column(
        ForeignKey("public.matches.id", ondelete="CASCADE")
    )
    phase_id: Mapped[int | None] = mapped_column(
        ForeignKey("public.phases.id", ondelete="CASCADE")
    )
    color: Mapped[str] = mapped_column(String(16), nullable=False)
    deduction: Mapped[int | None] = mapped_column(Integer)
    context: Mapped[str | None] = mapped_column(Text)
    issued_by_user_id: Mapped[UUID | None] = mapped_column(Uuid(as_uuid=True))
    occurred_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
