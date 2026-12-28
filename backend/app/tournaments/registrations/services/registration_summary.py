"""Tournament-wide registration and financial totals from one database snapshot."""

from datetime import UTC, datetime
from decimal import Decimal

from sqlalchemy import Row, and_, case, func, select
from sqlalchemy.orm import Session

from app.auth.exceptions import AdminAccessRequiredException
from app.auth.models import User
from app.auth.supabase.roles import get_application_role
from app.karlmart.catalog.models import Price, Product
from app.karlmart.orders.models import OrderItem
from app.karlmart.payments.models import Payment, Refund
from app.tournaments.exceptions import RegistrationResourceNotFoundError
from app.tournaments.models import Tournament
from app.tournaments.offerings.models import TournamentProduct
from app.tournaments.registrations.models import (
    RegistrationUpgradeEvent, TournamentDisciplineEntry, TournamentRegistration,
)
from app.tournaments.registrations.schemas import RegistrationSummaryRecord, SummaryCountsRecord, SummaryMetricRecord, SummaryProductRecord


def read_tournament_registration_summary(
    session: Session, actor: User, tournament_id: int
) -> RegistrationSummaryRecord:
    if get_application_role(actor) != "admin":
        raise AdminAccessRequiredException()

    refunds = (
        select(Refund.payment_id, func.sum(Refund.amount_owed).label("amount"))
        .where(Refund.refund_status == "completed")
        .group_by(Refund.payment_id)
        .subquery()
    )
    receipts = (
        select(
            Payment.order_id,
            func.count(Payment.id).label("payment_count"),
            func.sum(
                Payment.amount_received - func.coalesce(refunds.c.amount, 0)
            ).label("received"),
        )
        .outerjoin(refunds, refunds.c.payment_id == Payment.id)
        .group_by(Payment.order_id)
        .subquery()
    )
    upgrades = (
        select(
            RegistrationUpgradeEvent.registration_id,
            func.max(RegistrationUpgradeEvent.id).label("latest_id"),
            func.sum(RegistrationUpgradeEvent.discount_increment).label("discount"),
        )
        .group_by(RegistrationUpgradeEvent.registration_id)
        .subquery()
    )
    seats = (select(TournamentDisciplineEntry.registration_id, func.count().label("occupied"))
        .where(TournamentDisciplineEntry.status == "confirmed")
        .group_by(TournamentDisciplineEntry.registration_id).subquery())
    latest_upgrade = RegistrationUpgradeEvent.__table__.alias("latest_upgrade")
    r = TournamentRegistration
    include_price = (r.registration_status != "cancelled") | (
        (r.refundable_cancelled_at.is_(None)) & receipts.c.payment_count.is_not(None)
    )
    price = case((include_price, func.coalesce(latest_upgrade.c.price_amount, OrderItem.unit_amount * OrderItem.quantity)), else_=0)
    discount = case((include_price, func.coalesce(upgrades.c.discount, 0)), else_=0)
    received = func.coalesce(receipts.c.received, 0)
    stmt = (
        select(
            Tournament.id,
            TournamentProduct.id.label("offering_id"),
            Product.name,
            Product.is_active,
            select(Price.id).where(Price.product_id == Product.id, Price.is_active.is_(True)).exists().label("has_active_price"),
            TournamentProduct.consumes_capacity,
            func.count(r.id).label("total"),
            func.count(r.id)
            .filter(r.registration_status == "confirmed")
            .label("confirmed"),
            func.count(r.id)
            .filter(r.registration_status == "cancelled")
            .label("cancelled"),
            func.coalesce(func.sum(seats.c.occupied).filter(r.registration_status != "cancelled", TournamentProduct.consumes_capacity.is_(True)),0).label("occupied"),
            func.coalesce(func.sum(price), 0).label("prices"),
            func.coalesce(func.sum(discount), 0).label("discounts"),
            func.count(r.id)
            .filter(include_price, OrderItem.id.is_(None), latest_upgrade.c.id.is_(None))
            .label("missing_prices"),
            func.coalesce(func.sum(received), 0).label("received"),
        )
        .select_from(Tournament)
        .outerjoin(TournamentProduct, TournamentProduct.tournament_id == Tournament.id)
        .outerjoin(Product, Product.id == TournamentProduct.product_id)
        .outerjoin(
            r,
            and_(
                r.tournament_id == Tournament.id,
                r.tournament_product_id == TournamentProduct.id,
            ),
        )
        .outerjoin(seats,seats.c.registration_id == r.id)
        .outerjoin(OrderItem, OrderItem.id == r.order_item_id)
        .outerjoin(upgrades, upgrades.c.registration_id == r.id)
        .outerjoin(latest_upgrade, latest_upgrade.c.id == upgrades.c.latest_id)
        .outerjoin(receipts, receipts.c.order_id == OrderItem.order_id)
        .where(Tournament.id == tournament_id)
        .group_by(
            Tournament.id,
            TournamentProduct.id,
            Product.id,
            Product.name,
            Product.is_active,
            TournamentProduct.consumes_capacity,
        )
        .order_by(Product.name, TournamentProduct.id)
    )
    rows = session.execute(stmt).all()
    if not rows:
        raise RegistrationResourceNotFoundError("Tournament not found")

    products: list[SummaryProductRecord] = [
        {
            "tournament_product_id": row.offering_id,
            "name": row.name,
            "available_for_registration": bool(row.is_active and row.has_active_price),
            "consumes_capacity": row.consumes_capacity,
            "counts": _build_summary_counts(row),
            "money": {
                "currency": "BRL",
                "registration_prices": _build_summary_metric(row.prices, row.missing_prices),
                "discounts": _build_summary_metric(row.discounts),
                "after_discounts": _build_summary_metric(row.prices - row.discounts, row.missing_prices),
                "received": _build_summary_metric(row.received),
            },
        }
        for row in rows
        if row.offering_id is not None
    ]
    totals: SummaryCountsRecord = {
        "total": sum(product["counts"]["total"] for product in products),
        "confirmed": sum(product["counts"]["confirmed"] for product in products),
        "cancelled": sum(product["counts"]["cancelled"] for product in products),
        "occupied_seats": sum(product["counts"]["occupied_seats"] for product in products),
    }
    missing = sum(row.missing_prices for row in rows)
    from app.tournaments.registrations.services.capacity import list_discipline_capacities
    capacities = list_discipline_capacities(session,tournament_id)
    return {
        "tournament_id": tournament_id,
        "generated_at": datetime.now(UTC),
        "counts": totals,
        "disciplines": capacities,
        "money": {
            "currency": "BRL",
            "registration_prices": _build_summary_metric(sum(row.prices for row in rows), missing),
            "discounts": _build_summary_metric(sum(row.discounts for row in rows)),
            "after_discounts": _build_summary_metric(sum(row.prices - row.discounts for row in rows), missing),
            "received": _build_summary_metric(sum(row.received for row in rows)),
        },
        "products": products,
    }


def _build_summary_metric(amount: Decimal, missing: int = 0) -> SummaryMetricRecord:
    return {
        "amount": f"{Decimal(amount):.2f}",
        "complete": missing == 0,
        "missing_registration_count": missing,
    }


def _build_summary_counts(row: Row) -> SummaryCountsRecord:
    return {
        "total": row.total,
        "confirmed": row.confirmed,
        "cancelled": row.cancelled,
        "occupied_seats": row.occupied,
    }
