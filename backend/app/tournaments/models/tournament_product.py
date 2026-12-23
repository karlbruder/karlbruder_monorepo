"""A catalog product offered for a tournament."""

from sqlalchemy import CheckConstraint, Integer, Boolean, ForeignKey, UniqueConstraint, text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db.base import BaseModel


class TournamentProduct(BaseModel):
    __tablename__ = "tournament_products"
    __table_args__ = (
        CheckConstraint("max_disciplines_per_registration >= 0", name="ck_offering_max_disciplines_per_registration"),
        UniqueConstraint(
            "tournament_id", "product_id", name="uq_tournament_products_tournament_product"
        ),
        {"schema": "public"},
    )

    tournament_id: Mapped[int] = mapped_column(
        ForeignKey("public.tournaments.id", ondelete="RESTRICT"), nullable=False
    )
    product_id: Mapped[int] = mapped_column(
        ForeignKey("public.products.id", ondelete="RESTRICT"), nullable=False
    )

    consumes_capacity: Mapped[bool] = mapped_column(Boolean, nullable=False, server_default=text("true"))
    max_disciplines_per_registration: Mapped[int] = mapped_column(Integer, server_default="1")
