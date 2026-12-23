"""A numbered group of matches and an optional bye inside a phase."""

from sqlalchemy import Boolean, CheckConstraint, ForeignKey, Integer, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db.base import BaseModel


class Round(BaseModel):
    __tablename__ = "rounds"
    __table_args__ = (
        UniqueConstraint("phase_id", "number", name="uq_phase_round_number"),
        CheckConstraint("number >= 1", name="ck_round_number"),
        {"schema": "public"},
    )

    phase_id: Mapped[int] = mapped_column(
        ForeignKey("public.phases.id", ondelete="CASCADE"), nullable=False
    )
    number: Mapped[int] = mapped_column(Integer, nullable=False)
    bye_competitor_id: Mapped[int | None] = mapped_column(
        ForeignKey("public.competitors.id", ondelete="RESTRICT")
    )
    closed: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    published: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    pairing_audit: Mapped[dict | None] = mapped_column(JSONB)
    points_limbs: Mapped[int | None] = mapped_column(Integer)
    points_torso: Mapped[int | None] = mapped_column(Integer)
    points_head: Mapped[int | None] = mapped_column(Integer)
    match_time_limit_seconds: Mapped[int | None] = mapped_column(Integer)
    control_points: Mapped[int | None] = mapped_column(Integer)
    max_exchanges_per_match: Mapped[int | None] = mapped_column(Integer)
    policy_version: Mapped[int | None] = mapped_column(Integer)
