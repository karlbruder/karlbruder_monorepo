"""A registration's place in one discipline, independent of roster selection."""

from sqlalchemy import CheckConstraint, ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db.base import BaseModel


class TournamentDisciplineEntry(BaseModel):
    __tablename__ = "tournament_discipline_entries"
    __table_args__ = (
        UniqueConstraint(
            "registration_id",
            "tournament_discipline_id",
            name="uq_registration_discipline",
        ),
        CheckConstraint(
            "status IN ('pending','confirmed','waitlist','cancelled')",
            name="ck_discipline_entry_status",
        ),
        {"schema": "public"},
    )

    registration_id: Mapped[int] = mapped_column(
        ForeignKey("public.tournament_registrations.id", ondelete="CASCADE")
    )
    tournament_discipline_id: Mapped[int] = mapped_column(
        ForeignKey("public.tournament_disciplines.id", ondelete="RESTRICT")
    )
    status: Mapped[str] = mapped_column(String(16), default="pending")
