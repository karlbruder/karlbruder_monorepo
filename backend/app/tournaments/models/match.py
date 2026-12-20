"""An encounter between two competitors in one round."""

from sqlalchemy import Boolean, CheckConstraint, ForeignKey, Integer, String, Text, UniqueConstraint, text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db.base import BaseModel


class Match(BaseModel):
    __tablename__ = "matches"
    __table_args__ = (
        UniqueConstraint("round_id", "public_id", name="uq_match_public_id"),
        CheckConstraint("competitor_a_id <> competitor_b_id", name="ck_match_distinct_competitors"),
        CheckConstraint(
            "outcome IN ('normal', 'a_absent', 'b_absent', 'both_absent')",
            name="ck_match_outcome",
        ),
        {"schema": "public"},
    )

    round_id: Mapped[int] = mapped_column(
        ForeignKey("public.competition_rounds.id", ondelete="CASCADE"), nullable=False
    )
    public_id: Mapped[str] = mapped_column(String(32), nullable=False)
    competitor_a_id: Mapped[int] = mapped_column(
        ForeignKey("public.competitors.id", ondelete="RESTRICT"), nullable=False
    )
    competitor_b_id: Mapped[int] = mapped_column(
        ForeignKey("public.competitors.id", ondelete="RESTRICT"), nullable=False
    )
    score_a: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    score_b: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    confirmed: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    video: Mapped[str] = mapped_column(Text, nullable=False, default="")
    outcome: Mapped[str] = mapped_column(String(16), nullable=False, default="normal")
    first_blood_competitor_id: Mapped[int | None] = mapped_column(
        ForeignKey("public.competitors.id", ondelete="RESTRICT")
    )
    yellow_a: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    yellow_b: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    red_a: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    red_b: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    time_expired: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    arena_number: Mapped[int | None] = mapped_column(Integer)
    judge_school_conflict_count: Mapped[int | None] = mapped_column(Integer)
    judge_or_competitor_school_missing: Mapped[bool | None] = mapped_column(Boolean)
