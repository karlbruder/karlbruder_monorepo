"""One discipline offered by a tournament, with its own roster capacity."""

from sqlalchemy import CheckConstraint, ForeignKey, Integer, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.db.base import BaseModel
from .tournament_discipline_rules import TournamentDisciplineRules


class TournamentDiscipline(BaseModel):
    __tablename__ = "tournament_disciplines"
    __table_args__ = (
        CheckConstraint("competitor_capacity >= 0", name="ck_discipline_capacity"),
        UniqueConstraint(
            "tournament_id", "discipline_id", name="uq_tournament_discipline"
        ),
        {"schema": "public"},
    )

    tournament_id: Mapped[int] = mapped_column(
        ForeignKey("public.tournaments.id", ondelete="CASCADE"), nullable=False
    )
    discipline_id: Mapped[int] = mapped_column(
        ForeignKey("public.disciplines.id", ondelete="RESTRICT"), nullable=False
    )
    competitor_capacity: Mapped[int | None] = mapped_column(Integer)

    rules: Mapped[TournamentDisciplineRules] = relationship(
        cascade="all, delete-orphan", passive_deletes=True, lazy="joined"
    )
