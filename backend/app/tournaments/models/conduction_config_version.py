"""Identifiable configuration snapshots owned by a conduction."""

from uuid import UUID

from sqlalchemy import CheckConstraint, ForeignKey, Integer, Uuid, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db.base import BaseModel


class ConductionConfigVersion(BaseModel):
    __tablename__ = "conduction_config_versions"
    __table_args__ = (
        UniqueConstraint("conduction_id", "version", name="uq_conduction_config_ordinal"),
        UniqueConstraint("conduction_id", "id", name="uq_conduction_config_scope"),
        CheckConstraint("version > 0", name="ck_conduction_config_version_positive"),
        {"schema": "public"},
    )

    conduction_id: Mapped[int] = mapped_column(ForeignKey("public.tournament_conductions.id"), nullable=False)
    version: Mapped[int] = mapped_column(Integer, nullable=False)
    configuration: Mapped[dict] = mapped_column(JSONB, nullable=False)
    created_by: Mapped[UUID] = mapped_column(Uuid, nullable=False)
