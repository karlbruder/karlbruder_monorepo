"""One recorded sporting action inside a match."""

from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db.base import BaseModel


class MatchExchange(BaseModel):
    __tablename__ = "match_exchanges"
    __table_args__ = (
        UniqueConstraint("match_id", "number", name="uq_match_exchange_number"),
        CheckConstraint("number >= 1", name="ck_match_exchange_number"),
        CheckConstraint("side IN ('a', 'b', 'none')", name="ck_match_exchange_side"),
        CheckConstraint(
            "kind IN ('limbs', 'torso', 'head', 'control', 'none', 'inconclusive', 'double', 'afterblow', 'ringout')",
            name="ck_match_exchange_kind",
        ),
        {"schema": "public"},
    )

    match_id: Mapped[int] = mapped_column(
        ForeignKey("public.matches.id", ondelete="CASCADE"), nullable=False
    )
    number: Mapped[int] = mapped_column(Integer, nullable=False)
    side: Mapped[str] = mapped_column(String(8), nullable=False)
    kind: Mapped[str] = mapped_column(String(16), nullable=False)
    occurred_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    points: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
