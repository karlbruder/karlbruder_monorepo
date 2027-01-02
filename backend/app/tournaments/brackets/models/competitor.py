"""A snapshot of an athlete entered in one bracket.

Display name, club, and experience belong to this entry. A later public
profile lives on the optional account, not on this snapshot.
"""

from uuid import UUID

from sqlalchemy import Boolean, CheckConstraint, ForeignKey, Index, Integer, String, Uuid, text
from sqlalchemy.orm import Mapped, mapped_column

from app.athletes.models import Athlete
from app.core.db.base import BaseModel


class Competitor(BaseModel):
    __tablename__ = "competitors"
    __table_args__ = (
        Index(
            "uq_competitor_entry",
            "bracket_id",
            "discipline_entry_id",
            unique=True,
            postgresql_where=text("discipline_entry_id IS NOT NULL"),
        ),
        Index(
            "uq_competitor_athlete",
            "bracket_id",
            "athlete_id",
            unique=True,
            postgresql_where=text("athlete_id IS NOT NULL"),
        ),
        CheckConstraint(
            "experience IS NULL OR experience BETWEEN 0 AND 100",
            name="ck_competitor_experience",
        ),
        CheckConstraint(
            "final_position IS NULL OR final_position >= 1",
            name="ck_competitor_final_position",
        ),
        Index(
            "uq_competitor_final_position",
            "bracket_id",
            "final_position",
            unique=True,
            postgresql_where=text("final_position IS NOT NULL"),
        ),
        {"schema": "public"},
    )

    bracket_id: Mapped[int] = mapped_column(
        ForeignKey("public.brackets.id", ondelete="CASCADE"), nullable=False
    )
    # Empty only for competitors that predate athletes and await the backfill.
    athlete_id: Mapped[int | None] = mapped_column(
        ForeignKey(Athlete.id, name="fk_competitors_athlete_id", ondelete="RESTRICT")
    )
    user_id: Mapped[UUID | None] = mapped_column(Uuid(as_uuid=True))
    discipline_entry_id: Mapped[int | None] = mapped_column(
        ForeignKey("public.tournament_discipline_entries.id", ondelete="RESTRICT")
    )
    display_name: Mapped[str] = mapped_column(String(200), nullable=False)
    club: Mapped[str] = mapped_column(String(200), nullable=False)
    experience: Mapped[int | None] = mapped_column(Integer)
    experience_known: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    active: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("true"))
    final_position: Mapped[int | None] = mapped_column(Integer)
