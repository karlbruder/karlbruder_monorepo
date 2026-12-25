"""One set of matches or a manual decision for a tied group.

The referenced phase can be qualification, finals, or a tie-break phase.
Monomachia resolves qualification cuts without extra matches. Other formats
may use these records for qualification tie-break matches.
"""

from sqlalchemy import Boolean, CheckConstraint, ForeignKey, Integer, text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db.base import BaseModel


class TieBreak(BaseModel):
    __tablename__ = "tie_breaks"
    __table_args__ = (
        CheckConstraint("set_number >= 1", name="ck_tie_break_set_number"),
        CheckConstraint(
            "previous_tie_break_id IS NULL OR previous_tie_break_id <> id",
            name="ck_tie_break_previous_distinct",
        ),
        {"schema": "public"},
    )

    bracket_id: Mapped[int] = mapped_column(
        ForeignKey("public.brackets.id", ondelete="CASCADE"), nullable=False
    )
    phase_id: Mapped[int] = mapped_column(
        ForeignKey("public.phases.id", ondelete="CASCADE"), nullable=False
    )
    tag_id: Mapped[int | None] = mapped_column(
        ForeignKey("public.tournament_tags.id", ondelete="RESTRICT")
    )
    previous_tie_break_id: Mapped[int | None] = mapped_column(
        ForeignKey("public.tie_breaks.id")
    )
    set_number: Mapped[int] = mapped_column(Integer, nullable=False)
    manual_resolution_confirmed: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("false")
    )
