"""One sporting run for a tournament discipline."""

from sqlalchemy import Boolean, CheckConstraint, ForeignKey, Integer, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db.base import BaseModel


class Bracket(BaseModel):
    __tablename__ = "brackets"
    __table_args__ = (
        UniqueConstraint("tournament_discipline_id", name="uq_bracket_tournament_discipline"),
        CheckConstraint("revision >= 0", name="ck_bracket_revision"),
        {"schema": "public"},
    )

    tournament_discipline_id: Mapped[int] = mapped_column(
        ForeignKey("public.tournament_disciplines.id", ondelete="CASCADE"), nullable=False
    )
    revision: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    completed: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    published: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("false"))
    round_count: Mapped[int | None] = mapped_column(Integer)
    configured_round_count: Mapped[int | None] = mapped_column(Integer)
    qualification_field_size: Mapped[int | None] = mapped_column(Integer)
    swiss_plan: Mapped[list | None] = mapped_column(JSONB)
    qualification_early_finish: Mapped[dict | None] = mapped_column(JSONB)
    final_order: Mapped[list | None] = mapped_column(JSONB)
