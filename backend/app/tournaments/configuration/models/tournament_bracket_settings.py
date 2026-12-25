"""Formats and optional club preferences shared by every bracket in a tournament."""

from sqlalchemy import Boolean, CheckConstraint, ForeignKey, String, text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db.base import BaseModel


class TournamentBracketSettings(BaseModel):
    __tablename__ = "tournament_bracket_settings"
    __table_args__ = (
        CheckConstraint(
            "qualification_format IN ('none', 'swiss', 'round_robin', 'single_elimination', 'double_elimination')",
            name="ck_bracket_settings_qualification_format",
        ),
        CheckConstraint(
            "finals_format IN ('none', 'swiss', 'round_robin', 'single_elimination', 'double_elimination')",
            name="ck_bracket_settings_finals_format",
        ),
        CheckConstraint(
            "qualification_format <> 'none' OR finals_format <> 'none'",
            name="ck_bracket_settings_phase_configured",
        ),
        {"schema": "public"},
    )

    tournament_id: Mapped[int] = mapped_column(
        ForeignKey("public.tournaments.id", ondelete="CASCADE"), unique=True
    )
    qualification_format: Mapped[str] = mapped_column(String(32), nullable=False)
    finals_format: Mapped[str] = mapped_column(String(32), nullable=False)
    avoid_club_opponents: Mapped[bool] = mapped_column(
        Boolean, server_default=text("false")
    )
    avoid_club_judges: Mapped[bool] = mapped_column(
        Boolean, server_default=text("false")
    )
