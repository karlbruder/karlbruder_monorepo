"""A competitor's position in a confirmed manual tie-break order."""

from sqlalchemy import CheckConstraint, ForeignKey, Integer, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db.base import BaseModel


class TieBreakPlacement(BaseModel):
    __tablename__ = "tie_break_placements"
    __table_args__ = (
        UniqueConstraint(
            "tie_break_id", "competitor_id", name="uq_tie_break_placement_competitor"
        ),
        UniqueConstraint(
            "tie_break_id", "position", name="uq_tie_break_placement_position"
        ),
        CheckConstraint("position >= 1", name="ck_tie_break_placement_position"),
        {"schema": "public"},
    )

    tie_break_id: Mapped[int] = mapped_column(
        ForeignKey("public.tie_breaks.id", ondelete="CASCADE"), nullable=False
    )
    competitor_id: Mapped[int] = mapped_column(
        ForeignKey("public.competitors.id", ondelete="RESTRICT"), nullable=False
    )
    position: Mapped[int] = mapped_column(Integer, nullable=False)
