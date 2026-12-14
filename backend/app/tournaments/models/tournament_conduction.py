"""Tournament-scoped lifecycle and selected sporting configuration."""

from sqlalchemy import CheckConstraint, ForeignKey, ForeignKeyConstraint, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db.base import BaseModel


class TournamentConduction(BaseModel):
    __tablename__ = "tournament_conductions"
    __table_args__ = (
        UniqueConstraint("tournament_id", name="uq_conduction_tournament"),
        CheckConstraint("revision >= 0", name="ck_conduction_revision"),
        CheckConstraint("state IN ('preparing', 'running', 'completed', 'cancelled')", name="ck_conduction_state"),
        ForeignKeyConstraint(
            ["id", "draft_version_id"], ["public.conduction_config_versions.conduction_id", "public.conduction_config_versions.id"],
            name="fk_conduction_draft_version", use_alter=True,
        ),
        ForeignKeyConstraint(
            ["id", "bound_version_id"], ["public.conduction_config_versions.conduction_id", "public.conduction_config_versions.id"],
            name="fk_conduction_bound_version", use_alter=True,
        ),
        {"schema": "public"},
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement="ignore_fk", sort_order=-30)
    tournament_id: Mapped[int] = mapped_column(ForeignKey("public.tournaments.id"), nullable=False)
    state: Mapped[str] = mapped_column(String(16), nullable=False)
    revision: Mapped[int] = mapped_column(Integer, nullable=False)
    draft_version_id: Mapped[int | None] = mapped_column(Integer)
    bound_version_id: Mapped[int | None] = mapped_column(Integer)
