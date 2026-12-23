"""One sporting run for a tournament discipline."""

from datetime import datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    String,
    UniqueConstraint,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db.base import BaseModel


class Bracket(BaseModel):
    __tablename__ = "brackets"
    __table_args__ = (
        UniqueConstraint(
            "tournament_discipline_id", name="uq_bracket_tournament_discipline"
        ),
        CheckConstraint("revision >= 0", name="ck_bracket_revision"),
        CheckConstraint(
            "(qualification_early_finish_at IS NULL AND qualification_early_finish_actor IS NULL) OR "
            "(qualification_early_finish_at IS NOT NULL AND qualification_early_finish_actor IS NOT NULL)",
            name="ck_bracket_early_finish_fields",
        ),
        {"schema": "public"},
    )

    tournament_discipline_id: Mapped[int] = mapped_column(
        ForeignKey("public.tournament_disciplines.id", ondelete="CASCADE"),
        nullable=False,
    )
    revision: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    completed: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("false")
    )
    published: Mapped[bool] = mapped_column(
        Boolean, nullable=False, server_default=text("false")
    )
    # The first draw freezes the plan. Later edits change only the current target.
    qualification_planned_round_count: Mapped[int | None] = mapped_column(Integer)
    qualification_round_count: Mapped[int | None] = mapped_column(Integer)
    qualification_field_size: Mapped[int | None] = mapped_column(Integer)
    qualification_early_finish_actor: Mapped[str | None] = mapped_column(String(64))
    qualification_early_finish_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True)
    )
