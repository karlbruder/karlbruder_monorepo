"""Discipline scoring and match limits used when publishing rounds."""

from sqlalchemy import Boolean, CheckConstraint, ForeignKey, Integer, String
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db.base import BaseModel


class TournamentDisciplineRules(BaseModel):
    __tablename__ = "tournament_discipline_rules"
    __table_args__ = (
        CheckConstraint(
            "max_exchanges_per_match > 0", name="ck_discipline_max_exchanges_per_match"
        ),
        CheckConstraint(
            "points_limbs BETWEEN 0 AND 3", name="ck_tournament_discipline_limbs"
        ),
        CheckConstraint(
            "points_torso BETWEEN 0 AND 3", name="ck_tournament_discipline_torso"
        ),
        CheckConstraint(
            "points_head BETWEEN 0 AND 3", name="ck_tournament_discipline_head"
        ),
        CheckConstraint(
            "points_limbs > 0 OR points_torso > 0 OR points_head > 0",
            name="ck_tournament_discipline_points_present",
        ),
        CheckConstraint(
            "match_time_limit_seconds > 0", name="ck_tournament_discipline_duration"
        ),
        {"schema": "public"},
    )

    tournament_discipline_id: Mapped[int] = mapped_column(
        ForeignKey("public.tournament_disciplines.id", ondelete="CASCADE"), unique=True
    )
    points_limbs: Mapped[int] = mapped_column(Integer, nullable=False)
    points_torso: Mapped[int] = mapped_column(Integer, nullable=False)
    points_head: Mapped[int] = mapped_column(Integer, nullable=False)
    match_time_limit_seconds: Mapped[int] = mapped_column(Integer, nullable=False)
    scoring_method: Mapped[str] = mapped_column(String(32), nullable=False)
    scoring_double_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False)
    control_points_mode: Mapped[str] = mapped_column(String(16), nullable=False)
    control_points_value: Mapped[int | None] = mapped_column(Integer)
    max_exchanges_per_match: Mapped[int] = mapped_column(Integer, server_default="7")
    max_exchanges_per_match_by_phase: Mapped[dict] = mapped_column(
        JSONB, server_default="{}"
    )
