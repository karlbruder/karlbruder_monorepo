"""A numbered competition area configured for one tournament."""

from sqlalchemy import CheckConstraint, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db.base import BaseModel


class TournamentArena(BaseModel):
    __tablename__ = "tournament_arenas"
    __table_args__ = (
        UniqueConstraint("tournament_id", "number", name="uq_tournament_arena_number"),
        CheckConstraint("number BETWEEN 1 AND 60", name="ck_tournament_arena_number"),
        {"schema": "public"},
    )

    tournament_id: Mapped[int] = mapped_column(
        ForeignKey("public.tournaments.id", ondelete="CASCADE"), nullable=False
    )
    number: Mapped[int] = mapped_column(Integer, nullable=False)
    club: Mapped[str] = mapped_column(String(200), nullable=False, default="")
    judge_name: Mapped[str] = mapped_column(String(200), nullable=False, default="")
    name: Mapped[str] = mapped_column(String(200), server_default="")
