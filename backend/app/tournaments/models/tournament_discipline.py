"""A tournament's use of one catalog discipline, including its scoring setup."""

from sqlalchemy import Boolean, CheckConstraint, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db.base import BaseModel


class TournamentDiscipline(BaseModel):
    __tablename__ = "tournament_disciplines"
    __table_args__ = (
        UniqueConstraint("tournament_id", "discipline_id", name="uq_tournament_discipline"),
        CheckConstraint("points_limbs BETWEEN 0 AND 3", name="ck_tournament_discipline_limbs"),
        CheckConstraint("points_torso BETWEEN 0 AND 3", name="ck_tournament_discipline_torso"),
        CheckConstraint("points_head BETWEEN 0 AND 3", name="ck_tournament_discipline_head"),
        CheckConstraint(
            "points_limbs > 0 OR points_torso > 0 OR points_head > 0",
            name="ck_tournament_discipline_points_present",
        ),
        CheckConstraint("match_time_limit_seconds > 0", name="ck_tournament_discipline_duration"),
        CheckConstraint(
            "qualification_format IN ('none', 'swiss', 'round_robin', 'single_elimination', 'double_elimination')",
            name="ck_tournament_discipline_qualification_format",
        ),
        CheckConstraint(
            "finals_format IN ('none', 'swiss', 'round_robin', 'single_elimination', 'double_elimination')",
            name="ck_tournament_discipline_finals_format",
        ),
        CheckConstraint(
            "qualification_format <> 'none' OR finals_format <> 'none'",
            name="ck_tournament_discipline_phase_configured",
        ),
        {"schema": "public"},
    )

    tournament_id: Mapped[int] = mapped_column(
        ForeignKey("public.tournaments.id", ondelete="CASCADE"), nullable=False
    )
    discipline_id: Mapped[int] = mapped_column(
        ForeignKey("public.disciplines.id", ondelete="RESTRICT"), nullable=False
    )
    points_limbs: Mapped[int] = mapped_column(Integer, nullable=False)
    points_torso: Mapped[int] = mapped_column(Integer, nullable=False)
    points_head: Mapped[int] = mapped_column(Integer, nullable=False)
    match_time_limit_seconds: Mapped[int] = mapped_column(Integer, nullable=False)
    qualification_format: Mapped[str] = mapped_column(String(32), nullable=False)
    finals_format: Mapped[str] = mapped_column(String(32), nullable=False)
    scoring_method: Mapped[str] = mapped_column(String(32), nullable=False)
    scoring_double_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False)
    control_points_mode: Mapped[str] = mapped_column(String(16), nullable=False)
    control_points_value: Mapped[int | None] = mapped_column(Integer)
