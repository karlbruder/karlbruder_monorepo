"""A reserved Swiss pairing that is not an official match.

Each row belongs to one hypothetical remaining qualification round.
A null opponent means that competitor is reserved for the bye.
"""

from sqlalchemy import CheckConstraint, ForeignKey, Index, Integer, text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db.base import BaseModel


class SwissPlanPairing(BaseModel):
    __tablename__ = "swiss_plan_pairings"
    __table_args__ = (
        CheckConstraint("sequence >= 1", name="ck_swiss_plan_pairing_sequence"),
        CheckConstraint(
            "competitor_b_id IS NULL OR competitor_a_id <> competitor_b_id",
            name="ck_swiss_plan_pairing_distinct_competitors",
        ),
        Index(
            "uq_swiss_plan_pairing_bye",
            "bracket_id",
            "sequence",
            unique=True,
            postgresql_where=text("competitor_b_id IS NULL"),
        ),
        {"schema": "public"},
    )

    bracket_id: Mapped[int] = mapped_column(
        ForeignKey("public.brackets.id", ondelete="CASCADE"), nullable=False
    )
    sequence: Mapped[int] = mapped_column(Integer, nullable=False)
    competitor_a_id: Mapped[int] = mapped_column(
        ForeignKey("public.competitors.id", ondelete="RESTRICT"), nullable=False
    )
    competitor_b_id: Mapped[int | None] = mapped_column(
        ForeignKey("public.competitors.id", ondelete="RESTRICT")
    )
