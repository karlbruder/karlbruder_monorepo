"""Catalog of contested disciplines with stable slugs."""

from sqlalchemy import String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db.base import BaseModel


class Discipline(BaseModel):
    __tablename__ = "disciplines"
    __table_args__ = (
        UniqueConstraint("slug", name="uq_disciplines_slug"),
        {"schema": "public"},
    )

    slug: Mapped[str] = mapped_column(String(40), nullable=False)
