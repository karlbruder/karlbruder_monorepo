"""List the active catalog products offered by a visible tournament."""

from sqlalchemy import and_, select
from sqlalchemy.orm import Session

from app.core.db.counters import object_exists
from app.core.db.crud import create_object, retrieve_object
from app.tournaments.exceptions import RegistrationInvalidError
from app.auth.exceptions import AdminAccessRequiredException
from app.auth.models import AnonymousUser, User
from app.auth.supabase.roles import get_application_role
from app.karlmart.catalog import services as catalog
from app.tournaments.exceptions import RegistrationConflictError, RegistrationResourceNotFoundError
from app.tournaments.offerings.services.discipline_configuration import replace_offering_disciplines
from app.tournaments.registrations.services.capacity import list_discipline_capacities
from app.tournaments.configuration.services.catalog import can_view_internal_tournaments
from app.karlmart.catalog.models import Price, Product
from app.tournaments.models import Tournament
from app.tournaments.registrations.models import RegistrationUpgradeEvent, TournamentRegistration
from app.tournaments.offerings.models import TournamentProduct, TournamentProductDiscipline
from app.tournaments.offerings.schemas import OfferingInput, StaffProductRead, TournamentProductRead
from app.tournaments.offerings.schemas import LinkedTournamentRead, OfferingCapacityRecord


def list_tournament_products(
    session: Session, tournament_id: int, user: User | AnonymousUser
) -> list[TournamentProductRead] | None:
    latest_price = (
        select(Price.id)
        .where(Price.product_id == Product.id, Price.is_active.is_(True))
        .order_by(Price.id.desc())
        .limit(1)
        .correlate(Product)
        .scalar_subquery()
    )
    query = (
        select(Tournament.id, TournamentProduct.id, Product.id, Product.name,
               Product.description, Price.id, Price.amount, Price.currency, TournamentProduct.consumes_capacity)
        .select_from(Tournament)
        .outerjoin(TournamentProduct, TournamentProduct.tournament_id == Tournament.id)
        .outerjoin(Product, and_(Product.id == TournamentProduct.product_id, Product.is_active.is_(True)))
        .outerjoin(Price, Price.id == latest_price)
        .where(Tournament.id == tournament_id)
        .order_by(TournamentProduct.id)
    )
    if not can_view_internal_tournaments(user):
        query = query.where(Tournament.is_internal.is_(False))
    rows = session.execute(query).all()
    if not rows:
        return None

    full = {
        row["id"]: row["capacity"] is not None and row["occupied"] >= row["capacity"]
        for row in list_discipline_capacities(session, tournament_id)
    }
    availability: dict[int, list[bool]] = {}
    for offering_id, discipline_id in session.execute(
        select(TournamentProductDiscipline.tournament_product_id,
               TournamentProductDiscipline.tournament_discipline_id)
        .where(TournamentProductDiscipline.tournament_discipline_id.in_(full.keys()))
    ):
        availability.setdefault(offering_id, []).append(full[discipline_id])

    return [
        TournamentProductRead(id=row[1], product_id=row[2], name=row[3],
                              description=row[4], price_id=row[5], amount=row[6],
                              currency=row[7], consumes_capacity=row[8],
                              capacity_full=row[8] and all(availability.get(row[1], [False])))
        for row in rows if row[2] is not None
    ]


def list_staff_tournament_products(
    session: Session, actor: User, tournament_id: int | None = None,
) -> list[StaffProductRead]:
    """Combine the shared catalog with tournament-owned associations."""
    _require_admin(actor)
    if tournament_id is not None and not object_exists(session, Tournament, Tournament.id == tournament_id):
        raise RegistrationResourceNotFoundError("Tournament not found")
    products = catalog.list_catalog_products(session, actor)
    links = session.execute(
        select(TournamentProduct.product_id, Tournament.id, Tournament.name, TournamentProduct.id, TournamentProduct.consumes_capacity,
               (select(TournamentRegistration.id).where(TournamentRegistration.tournament_product_id == TournamentProduct.id).exists()
                | select(RegistrationUpgradeEvent.id).where(
                    (RegistrationUpgradeEvent.source_offering_id == TournamentProduct.id)
                    | (RegistrationUpgradeEvent.target_offering_id == TournamentProduct.id)).exists()))
        .join(Tournament, Tournament.id == TournamentProduct.tournament_id)
        .order_by(Tournament.name, Tournament.id)
    ).all()
    tournaments: dict[int, list[LinkedTournamentRead]] = {}
    for product_id, event_id, name, offering_id, consumes_capacity, purchased in links:
        tournaments.setdefault(product_id, []).append(LinkedTournamentRead(
            id=event_id, name=name, offering_id=offering_id,
            consumes_capacity=consumes_capacity, capacity_editable=not purchased))
    return [
        StaffProductRead(**product.model_dump(), tournaments=tournaments.get(product.id, []))
        for product in products
        if tournament_id is None or any(
            event.id == tournament_id for event in tournaments.get(product.id, [])
        )
    ]


def add_tournament_offerings(session: Session, actor: User, tournament: Tournament, payload: OfferingInput) -> None:
    """Attach products within the tournament creation or update transaction."""
    _require_admin(actor)
    if len(payload.existing_product_ids) != len(set(payload.existing_product_ids)):
        raise RegistrationInvalidError("Duplicate product")
    for product_id in sorted(payload.existing_product_ids):
        product = catalog.require_active_product(session, product_id, lock=True)
        if object_exists(
            session, TournamentProduct,
            TournamentProduct.tournament_id == tournament.id,
            TournamentProduct.product_id == product.id,
        ):
            raise RegistrationConflictError("Product already offered")
        offering = TournamentProduct(tournament_id=tournament.id, product_id=product.id)
        create_object(session, offering)
        replace_offering_disciplines(session, offering)
    for draft in payload.new_products:
        product = catalog.add_product_with_initial_price(session, draft)
        offering = TournamentProduct(tournament_id=tournament.id, product_id=product.id, consumes_capacity=draft.consumes_capacity)
        create_object(session, offering)
        replace_offering_disciplines(session, offering, draft.disciplines, draft.max_disciplines_per_registration)
    session.flush()


def attach_tournament_products(session: Session, actor: User, tournament_id: int, payload: OfferingInput) -> list[StaffProductRead]:
    _require_admin(actor)
    try:
        tournament = retrieve_object(
            session, Tournament, Tournament.id == tournament_id,
            missing=RegistrationResourceNotFoundError("Tournament not found"), lock=True,
        )
        add_tournament_offerings(session, actor, tournament, payload)
        result = list_staff_tournament_products(session, actor, tournament_id)
        session.commit()
        return result
    except Exception:
        session.rollback()
        raise


def _require_admin(actor: User) -> None:
    if get_application_role(actor) != "admin":
        raise AdminAccessRequiredException()


def update_offering_capacity(
    session: Session, actor: User, tournament_id: int, offering_id: int, consumes_capacity: bool,
) -> OfferingCapacityRecord:
    """Protect classification changes with the same tournament lock as registration."""
    _require_admin(actor)
    try:
        missing = RegistrationResourceNotFoundError("Tournament offering not found")
        retrieve_object(session, Tournament, Tournament.id == tournament_id, missing=missing, lock=True)
        offering = retrieve_object(
            session, TournamentProduct,
            TournamentProduct.id == offering_id, TournamentProduct.tournament_id == tournament_id,
            missing=missing,
        )
        purchased = object_exists(
            session,
            TournamentRegistration,
            TournamentRegistration.tournament_product_id == offering.id,
        ) or object_exists(
            session,
            RegistrationUpgradeEvent,
            (RegistrationUpgradeEvent.source_offering_id == offering.id)
            | (RegistrationUpgradeEvent.target_offering_id == offering.id),
        )
        if purchased and offering.consumes_capacity != consumes_capacity:
            raise RegistrationConflictError("Capacity classification cannot change after purchase")
        if offering.consumes_capacity != consumes_capacity:
            offering.consumes_capacity = consumes_capacity
            replace_offering_disciplines(session, offering)
        session.flush()
        result: OfferingCapacityRecord = {"id": offering.id, "consumes_capacity": offering.consumes_capacity}
        session.commit()
        return result
    except Exception:
        session.rollback()
        raise
