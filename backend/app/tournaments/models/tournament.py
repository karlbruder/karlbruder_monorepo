"""Tournament catalog row."""

from __future__ import annotations

from datetime import date, datetime
from typing import TYPE_CHECKING

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.db.base import BaseModel
from app.core.files.models import ArchivedFile

if TYPE_CHECKING:
    from .tournament_bracket_settings import TournamentBracketSettings
    from .tournament_discipline import TournamentDiscipline
    from app.tournaments.registrations.models.tournament_registration import TournamentRegistration


class Tournament(BaseModel):
    __tablename__ = "tournaments"
    __table_args__ = (
        UniqueConstraint("slug", name="uq_tournaments_slug"),
        CheckConstraint(
            "registration_opens_on IS NULL OR registration_closes_on IS NULL "
            "OR registration_opens_on <= registration_closes_on",
            name="ck_tournaments_registration_window_order",
        ),
        CheckConstraint(
            "ends_at IS NULL OR ends_at >= starts_at",
            name="ck_tournaments_event_dates_order",
        ),
        CheckConstraint(
            "next_registration_number BETWEEN 1 AND 1000000",
            name="ck_tournaments_next_serial_range",
        ),
        {"schema": "public"},
    )

    name: Mapped[str] = mapped_column(String(200), nullable=False)
    slug: Mapped[str] = mapped_column(String(100), nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    ends_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    is_internal: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("false")
    )
    competition_started_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True)
    )
    location: Mapped[str | None] = mapped_column(String(300))
    schedule: Mapped[str | None] = mapped_column(Text)
    equipment_requirements: Mapped[str | None] = mapped_column(Text)

    registration_opens_on: Mapped[date | None] = mapped_column(Date)
    registration_closes_on: Mapped[date | None] = mapped_column(Date)
    is_registration_closed: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("false")
    )
    payment_due_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    refunds_allowed: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("false")
    )
    next_registration_number: Mapped[int] = mapped_column(
        Integer, nullable=False, server_default=text("1")
    )
    cover_archive_id: Mapped[int | None] = mapped_column(
        ForeignKey("public.archived_files.id", ondelete="RESTRICT")
    )

    bracket_settings: Mapped["TournamentBracketSettings | None"] = relationship(
        cascade="all, delete-orphan", passive_deletes=True
    )
    disciplines: Mapped[list["TournamentDiscipline"]] = relationship(
        passive_deletes="all", order_by="TournamentDiscipline.id"
    )

    cover_archive: Mapped[ArchivedFile | None] = relationship()

    registrations: Mapped[list["TournamentRegistration"]] = relationship(
        back_populates="tournament"
    )
