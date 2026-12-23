"""Arena and judge snapshot selected for one round."""

from sqlalchemy import ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db.base import BaseModel


class RoundArena(BaseModel):
    __tablename__ = "round_arenas"
    __table_args__ = (
        UniqueConstraint("round_id", "number", name="uq_round_arena_number"),
        {"schema": "public"},
    )

    round_id: Mapped[int] = mapped_column(
        ForeignKey("public.rounds.id", ondelete="CASCADE"), nullable=False
    )
    number: Mapped[int] = mapped_column(Integer, nullable=False)
    club: Mapped[str] = mapped_column(String(200), nullable=False, default="")
    judge_name: Mapped[str] = mapped_column(String(200), nullable=False, default="")
    name: Mapped[str] = mapped_column(String(200), server_default="")
