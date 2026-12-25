"""Associate an existing match with a tie-break set."""

from sqlalchemy import ForeignKey, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db.base import BaseModel


class TieBreakMatch(BaseModel):
    __tablename__ = "tie_break_matches"
    __table_args__ = (
        UniqueConstraint("tie_break_id", "match_id", name="uq_tie_break_match"),
        {"schema": "public"},
    )

    tie_break_id: Mapped[int] = mapped_column(
        ForeignKey("public.tie_breaks.id", ondelete="CASCADE"), nullable=False
    )
    match_id: Mapped[int] = mapped_column(
        ForeignKey("public.matches.id", ondelete="CASCADE"), nullable=False
    )
