"""Participant upgrade requests and explicit staff decisions."""

from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.db.counters import count_objects
from app.core.db.crud import create_object, list_objects, list_objects_paginated
from app.tournaments.exceptions import RegistrationInvalidError
from app.auth.exceptions import AdminAccessRequiredException
from app.auth.models import User
from app.auth.supabase.roles import get_application_role
from app.karlmart.catalog import services as catalog
from app.karlmart.catalog.models import Price, Product
from app.karlmart.payments.models import Payment
from app.tournaments.exceptions import RegistrationConflictError, RegistrationResourceNotFoundError
from app.tournaments.models import Tournament
from app.tournaments.offerings.models import TournamentProduct
from app.tournaments.registrations.models import (
    RegistrationUpgradeEvent, RegistrationUpgradeRequest, TournamentRegistration,
)
from app.tournaments.configuration.services.catalog import load_visible_tournament
from app.tournaments.registrations.services.tournament_registrations import (
    require_registration_eligibility,
)
from app.tournaments.registrations.schemas import UpgradeExecutionRecord, UpgradeRequestQueueRecord, UpgradeTargetRecord


def _require_admin(actor: User) -> None:
    if get_application_role(actor) != "admin":
        raise AdminAccessRequiredException()


def _lock_tournament_and_registration_for_upgrade(
    session: Session, tournament_id: int, number: str
) -> tuple[Tournament, TournamentRegistration]:
    tournament = list_objects(
        session,
        Tournament,
        Tournament.id == tournament_id,
        lock=True,
    ).one_or_none()
    registration = list_objects(
        session,
        TournamentRegistration,
        TournamentRegistration.tournament_id == tournament_id,
        TournamentRegistration.registration_number == number,
        lock=True,
    ).one_or_none() if tournament else None
    if tournament is None or registration is None:
        raise RegistrationResourceNotFoundError("Registration not found")
    return tournament, registration


def _load_upgrade_target_offering(
    session: Session, registration: TournamentRegistration, target_id: int
) -> tuple[TournamentProduct, Product, Price]:
    offering = list_objects(
        session,
        TournamentProduct,
        TournamentProduct.id == target_id,
        TournamentProduct.tournament_id == registration.tournament_id,
    ).one_or_none()
    source = list_objects(session, TournamentProduct, TournamentProduct.id == registration.tournament_product_id).one_or_none()
    if offering is None or source is None or offering.id == source.id or not offering.consumes_capacity:
        raise RegistrationConflictError("Upgrade transition is not permitted")
    product = list_objects(
        session,
        Product,
        Product.id == offering.product_id,
        lock=True,
    ).one_or_none()
    price = catalog.find_active_price(session, product.id) if product and product.is_active else None
    if product is None or price is None:
        raise RegistrationConflictError("Target offering is unavailable")
    last_event = list_objects(
        session, RegistrationUpgradeEvent, RegistrationUpgradeEvent.registration_id == registration.id,
        order_by=[RegistrationUpgradeEvent.id.desc()], limit=1,
    ).first()
    if last_event:
        source_price = last_event.price_amount
    else:
        assert registration.order_item is not None
        source_price = registration.order_item.unit_amount
    if price.amount < source_price or (source.consumes_capacity and price.amount == source_price):
        raise RegistrationConflictError("Upgrade transition is not permitted")
    return offering, product, price


def create_upgrade_request(
    session: Session, actor: User, tournament_id: int, number: str, target_id: int, expected_version: int
) -> RegistrationUpgradeRequest:
    try:
        load_visible_tournament(session, tournament_id, actor)
        _, registration = _lock_tournament_and_registration_for_upgrade(session, tournament_id, number)
        if registration.user_id != actor.id:
            raise RegistrationResourceNotFoundError("Registration not found")
        if registration.registration_status != "confirmed" or count_objects(
            session,
            RegistrationUpgradeEvent,
            RegistrationUpgradeEvent.registration_id == registration.id,
        ) != expected_version:
            raise RegistrationConflictError("Registration is not eligible or version is stale")
        _, product, price = _load_upgrade_target_offering(session, registration, target_id)
        existing = list_objects(
            session,
            RegistrationUpgradeRequest,
            RegistrationUpgradeRequest.registration_id == registration.id,
            RegistrationUpgradeRequest.source_version == expected_version,
            RegistrationUpgradeRequest.target_offering_id == target_id,
            RegistrationUpgradeRequest.price_id == price.id,
            RegistrationUpgradeRequest.status == "pending",
        ).one_or_none()
        if existing:
            session.commit()
            session.refresh(existing)
            return existing
        request = RegistrationUpgradeRequest(registration_id=registration.id, owner_user_id=actor.id,
            source_version=expected_version, source_offering_id=registration.tournament_product_id,
            target_offering_id=target_id, price_id=price.id, quoted_amount=price.amount,
            product_name=product.name, product_description=product.description, status="pending")
        create_object(session, request)
        session.commit()
        session.refresh(request)
        return request
    except Exception:
        session.rollback()
        raise


def execute_registration_upgrade(session: Session, actor: User, tournament_id: int, number: str, *, target_id: int,
                    expected_version: int, mode: str, request_id: int | None, requirements_checked: bool,
                    expected_price_amount: Decimal | None, expected_received: Decimal | None) -> UpgradeExecutionRecord:
    _require_admin(actor)
    try:
        tournament, registration = _lock_tournament_and_registration_for_upgrade(session, tournament_id, number)
        if registration.registration_status != "confirmed" or count_objects(
            session,
            RegistrationUpgradeEvent,
            RegistrationUpgradeEvent.registration_id == registration.id,
        ) != expected_version:
            raise RegistrationConflictError("Registration is not eligible or version is stale")
        target, product, price = _load_upgrade_target_offering(session, registration, target_id)
        if not requirements_checked:
            raise RegistrationInvalidError("Eligibility confirmation is required")
        require_registration_eligibility(session, tournament, registration)
        source = list_objects(session, TournamentProduct, TournamentProduct.id == registration.tournament_product_id).one()
        from app.tournaments.offerings.services.discipline_configuration import load_offering_disciplines
        from app.tournaments.registrations.services.discipline_entries import (
            create_discipline_entries,
            allocate_discipline_entry_seats,
        )
        from app.tournaments.registrations.models import TournamentDisciplineEntry
        if not source.consumes_capacity:
            create_discipline_entries(session, registration, target)
            session.flush()
            allocate_discipline_entry_seats(session, registration, require_space=True)
        else:
            selected = set(session.scalars(select(TournamentDisciplineEntry.tournament_discipline_id).where(TournamentDisciplineEntry.registration_id == registration.id)))
            if len(selected) > target.max_disciplines_per_registration or not selected <= {d.id for d in load_offering_disciplines(session, target).values()}:
                raise RegistrationConflictError("Upgrade would change discipline selection.")
        request = None
        if mode == "paid":
            request = list_objects(
                session,
                RegistrationUpgradeRequest,
                RegistrationUpgradeRequest.id == request_id,
                RegistrationUpgradeRequest.registration_id == registration.id,
                lock=True,
            ).one_or_none()
            if not request or request.status != "pending" or request.source_version != expected_version or request.source_offering_id != source.id or request.target_offering_id != target.id or request.price_id != price.id or request.quoted_amount != price.amount:
                raise RegistrationConflictError("Upgrade request is stale or unavailable")
        elif mode != "complimentary" or request_id is not None:
            raise RegistrationInvalidError("Invalid upgrade mode")
        assert registration.order_item is not None
        receipts = session.scalar(select(func.coalesce(func.sum(Payment.amount_received), 0)).where(
            Payment.order_id == registration.order_item.order_id)) or Decimal("0.00")
        previous_discount = session.scalar(select(func.coalesce(func.sum(RegistrationUpgradeEvent.discount_increment), 0)).where(
            RegistrationUpgradeEvent.registration_id == registration.id)) or Decimal("0.00")
        if mode == "complimentary" and (price.amount != expected_price_amount or receipts != expected_received):
            raise RegistrationConflictError("Upgrade financial preview is stale")
        needed = max(Decimal("0.00"), price.amount - receipts - previous_discount)
        if mode == "paid" and needed > 0:
            raise RegistrationConflictError("Verified receipts do not cover the quoted price")
        increment = needed if mode == "complimentary" else Decimal("0.00")
        event = RegistrationUpgradeEvent(registration_id=registration.id, request_id=request.id if request else None,
            source_version=expected_version, source_offering_id=source.id, target_offering_id=target.id,
            price_id=price.id, product_name=request.product_name if request else product.name,
            product_description=request.product_description if request else product.description,
            price_amount=price.amount, discount_increment=increment, mode=mode, decided_by_user_id=actor.id)
        create_object(session, event)
        registration.tournament_product_id = target.id
        if request:
            request.status = "completed"
        session.flush()
        result: UpgradeExecutionRecord = {"version": expected_version + 1, "price_amount": price.amount, "received": receipts,
                  "previous_discount": previous_discount, "discount_increment": increment,
                  "total_discount": previous_discount + increment}
        session.commit()
        return result
    except Exception:
        session.rollback()
        raise


def list_upgrade_requests(
    session: Session, actor: User, tournament_id: int, number: str
) -> list[RegistrationUpgradeRequest]:
    load_visible_tournament(session, tournament_id, actor)
    registration = list_objects(
        session,
        TournamentRegistration,
        TournamentRegistration.tournament_id == tournament_id,
        TournamentRegistration.registration_number == number,
    ).one_or_none()
    if registration is None or (registration.user_id != actor.id and get_application_role(actor) != "admin"):
        raise RegistrationResourceNotFoundError("Registration not found")
    return list(list_objects(
        session, RegistrationUpgradeRequest, RegistrationUpgradeRequest.registration_id == registration.id,
        order_by=[RegistrationUpgradeRequest.id],
    ))


def list_upgrade_target_offerings(
    session: Session, actor: User, tournament_id: int, number: str
) -> list[UpgradeTargetRecord]:
    load_visible_tournament(session, tournament_id, actor)
    registration = list_objects(
        session,
        TournamentRegistration,
        TournamentRegistration.tournament_id == tournament_id,
        TournamentRegistration.registration_number == number,
    ).one_or_none()
    if registration is None or (registration.user_id != actor.id and get_application_role(actor) != "admin"):
        raise RegistrationResourceNotFoundError("Registration not found")
    if registration.registration_status != "confirmed":
        return []
    source = list_objects(session, TournamentProduct, TournamentProduct.id == registration.tournament_product_id).one()
    last_event = list_objects(
        session, RegistrationUpgradeEvent, RegistrationUpgradeEvent.registration_id == registration.id,
        order_by=[RegistrationUpgradeEvent.id.desc()], limit=1,
    ).first()
    if last_event:
        source_price = last_event.price_amount
    else:
        assert registration.order_item is not None
        source_price = registration.order_item.unit_amount
    latest_price = (select(Price.id).where(Price.product_id == Product.id, Price.is_active.is_(True))
                    .order_by(Price.id.desc()).limit(1).correlate(Product).scalar_subquery())
    rows = session.execute(select(TournamentProduct, Product, Price)
        .join(Product, Product.id == TournamentProduct.product_id)
        .join(Price, Price.id == latest_price)
        .where(TournamentProduct.tournament_id == tournament_id,
               TournamentProduct.id != source.id, TournamentProduct.consumes_capacity.is_(True),
               Product.is_active.is_(True),
               Price.amount > source_price if source.consumes_capacity else Price.amount >= source_price)
        .order_by(TournamentProduct.id)).all()
    return [{"offering_id": offering.id, "name": product.name, "description": product.description,
             "price_id": price.id, "amount": price.amount} for offering, product, price in rows]


def list_pending_upgrade_requests(
    session: Session, actor: User, *, offset: int = 0, limit: int = 50
) -> UpgradeRequestQueueRecord:
    """List actionable requests across tournaments without exposing registration details."""
    _require_admin(actor)
    version = select(func.count(RegistrationUpgradeEvent.id)).where(
        RegistrationUpgradeEvent.registration_id == TournamentRegistration.id
    ).correlate(TournamentRegistration).scalar_subquery()
    query = select(
        RegistrationUpgradeRequest.id,
        TournamentRegistration.tournament_id,
        TournamentRegistration.registration_number,
        TournamentRegistration.full_name,
        Tournament.name.label("tournament_name"),
        RegistrationUpgradeRequest.product_name,
        RegistrationUpgradeRequest.quoted_amount,
        RegistrationUpgradeRequest.created_at,
    ).join(TournamentRegistration, TournamentRegistration.id == RegistrationUpgradeRequest.registration_id).join(
        Tournament, Tournament.id == TournamentRegistration.tournament_id
    ).where(
        RegistrationUpgradeRequest.status == "pending",
        TournamentRegistration.registration_status == "confirmed",
        RegistrationUpgradeRequest.source_version == version,
    )
    total, result = list_objects_paginated(
        session, query.order_by(RegistrationUpgradeRequest.created_at, RegistrationUpgradeRequest.id),
        limit=limit, offset=offset,
    )
    items = result.mappings().all()
    return {"items": items, "total": total, "offset": offset, "limit": limit}
