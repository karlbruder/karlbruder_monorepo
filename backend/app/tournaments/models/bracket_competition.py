"""Persist a sporting competition per tournament modality."""
from sqlalchemy import ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column
from app.core.db.base import BaseModel


class BracketCompetition(BaseModel):
    __tablename__ = "bracket_competitions"
    __table_args__ = (UniqueConstraint("tournament_id", "modality", name="uq_bracket_competition_modality"), {"schema": "public"})
    tournament_id: Mapped[int] = mapped_column(ForeignKey("public.tournaments.id", ondelete="CASCADE"), nullable=False)
    modality: Mapped[str] = mapped_column(String(40), nullable=False)
    revision: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    state: Mapped[dict] = mapped_column(JSONB, nullable=False)
