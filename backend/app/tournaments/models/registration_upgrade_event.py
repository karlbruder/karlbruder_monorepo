"""Immutable facts captured when staff applies an upgrade."""

from decimal import Decimal
from uuid import UUID

from sqlalchemy import CheckConstraint, ForeignKey, Numeric, String, Text, UniqueConstraint, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db.base import BaseModel


class RegistrationUpgradeEvent(BaseModel):
    __tablename__ = "registration_upgrade_events"
    __table_args__ = (
        UniqueConstraint("registration_id", "source_version", name="uq_upgrade_event_version"),
        UniqueConstraint("request_id", name="uq_upgrade_event_request"),
        CheckConstraint("mode IN ('paid', 'complimentary')", name="ck_upgrade_event_mode"),
        CheckConstraint("price_amount >= 0 AND price_amount <> 'NaN'::numeric AND discount_increment >= 0 AND discount_increment <> 'NaN'::numeric", name="ck_upgrade_event_amounts"),
        {"schema": "public"},
    )

    registration_id: Mapped[int] = mapped_column(ForeignKey("public.tournament_registrations.id", ondelete="RESTRICT"), nullable=False)
    request_id: Mapped[int | None] = mapped_column(ForeignKey("public.registration_upgrade_requests.id", ondelete="RESTRICT"))
    source_version: Mapped[int] = mapped_column(nullable=False)
    source_offering_id: Mapped[int] = mapped_column(ForeignKey("public.tournament_products.id", ondelete="RESTRICT"), nullable=False)
    target_offering_id: Mapped[int] = mapped_column(ForeignKey("public.tournament_products.id", ondelete="RESTRICT"), nullable=False)
    price_id: Mapped[int] = mapped_column(ForeignKey("public.prices.id", ondelete="RESTRICT"), nullable=False)
    product_name: Mapped[str] = mapped_column(String(255), nullable=False)
    product_description: Mapped[str] = mapped_column(Text, nullable=False)
    price_amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    discount_increment: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    mode: Mapped[str] = mapped_column(String(16), nullable=False)
    decided_by_user_id: Mapped[UUID] = mapped_column(Uuid(as_uuid=True), nullable=False)
