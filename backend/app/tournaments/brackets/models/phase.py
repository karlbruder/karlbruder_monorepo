"""A qualification, final, or tie-break phase inside a bracket."""

from sqlalchemy import CheckConstraint, ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db.base import BaseModel


class Phase(BaseModel):
    __tablename__ = "phases"
    __table_args__ = (
        UniqueConstraint("bracket_id", "kind", name="uq_phase_bracket_kind"),
        CheckConstraint(
            "kind IN ('qualification', 'finals', 'qualification_ties', 'final_ties', 'tag_ties')",
            name="ck_phase_kind",
        ),
        {"schema": "public"},
    )

    bracket_id: Mapped[int] = mapped_column(
        ForeignKey("public.brackets.id", ondelete="CASCADE"), nullable=False
    )
    kind: Mapped[str] = mapped_column(String(32), nullable=False)
