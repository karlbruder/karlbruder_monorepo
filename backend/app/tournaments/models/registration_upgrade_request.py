"""A participant's retained request and quoted target terms."""

from decimal import Decimal
from uuid import UUID

from sqlalchemy import CheckConstraint, ForeignKey, Numeric, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db.base import BaseModel


class RegistrationUpgradeRequest(BaseModel):
    __tablename__ = "registration_upgrade_requests"
    __table_args__ = (
        CheckConstraint("status IN ('pending', 'completed')", name="ck_upgrade_request_status"),
        CheckConstraint("quoted_amount >= 0 AND quoted_amount <> 'NaN'::numeric", name="ck_upgrade_request_amount"),
        {"schema": "public"},
    )

    registration_id: Mapped[int] = mapped_column(ForeignKey("public.tournament_registrations.id", ondelete="RESTRICT"), nullable=False)
    owner_user_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), nullable=False)
    source_version: Mapped[int] = mapped_column(nullable=False)
    source_offering_id: Mapped[int] = mapped_column(ForeignKey("public.tournament_products.id", ondelete="RESTRICT"), nullable=False)
    target_offering_id: Mapped[int] = mapped_column(ForeignKey("public.tournament_products.id", ondelete="RESTRICT"), nullable=False)
    price_id: Mapped[int] = mapped_column(ForeignKey("public.prices.id", ondelete="RESTRICT"), nullable=False)
    quoted_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    product_name: Mapped[str] = mapped_column(String(255), nullable=False)
    product_description: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="pending")
