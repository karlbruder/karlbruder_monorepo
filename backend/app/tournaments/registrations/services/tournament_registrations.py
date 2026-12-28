"""Create and load tournament registration rows."""

from __future__ import annotations

import re
from typing import TYPE_CHECKING, Literal, overload

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload, object_session, selectinload

from app.auth.supabase.roles import get_application_role
from app.core.files import FileStorage, FileStorageError
from app.auth.exceptions import AdminAccessRequiredException
from app.auth.models import User
from app.tournaments.exceptions import (
    RegistrationConflictError,
    RegistrationDocumentInvalidError,
    RegistrationNotAllowedError,
    RegistrationResourceNotFoundError,
)
from app.tournaments.registrations.exceptions import (
    ParentalConsentFormNotAllowedError,
    ParentalConsentFormRequiredError,
)
from app.core.files.models import StoredFile
from app.karlmart.catalog import services as catalog
from app.karlmart.orders.models import Order, OrderItem
from app.karlmart.payments.models import Payment, Refund
from app.tournaments.configuration.models import (
    Discipline,
    TournamentDiscipline,
    TournamentTag,
)
from app.tournaments.models import Tournament
from app.tournaments.offerings.models import TournamentProduct
from app.tournaments.payments.models import PaymentProofReview, PaymentProofPayment
from app.tournaments.registrations.models import (
    TournamentDisciplineEntry,
    RegistrationTag,
    TournamentRegistration,
    TournamentRegistrationDocument,
)
from app.tournaments.registrations.services.registration_acceptances import (
    CHOICE_FIELDS,
    create_registration_acceptance,
)
from app.tournaments.configuration.services.catalog import load_visible_tournament
from app.tournaments.configuration.services import tournament_local_dates
from app.tournaments.configuration.services.tournament_local_dates import (
    is_minor_at_tournament_start,
)
from app.tournaments.registrations.services.registration_numbers import (
    MAX_TOURNAMENT_REGISTRATION_NUMBER,
    format_tournament_registration_number,
)
from app.tournaments.registrations.services.registration_documents import (
    create_parental_consent_form_upload_url,
    create_parental_consent_form_download_url,
    inspect_staged_parental_consent_form_upload,
    promote_staged_parental_consent_form_to_registration,
    validate_staged_parental_consent_form_storage_key,
    delete_storage_object_quietly,
)

from app.tournaments.registrations.schemas import RegistrationUpdate, require_hema_experience

if TYPE_CHECKING:
    from app.tournaments.registrations.schemas import (
        PersonalRegistrationRecord,
        RegistrationCreate,
        RegistrationRead,
        RegistrationTotalsRecord,
        StaffRegistrationRead,
        StaffRegistrationSummaryRecord,
    )

_DUPLICATE_CONSTRAINTS = {
    "uq_tournament_registrations_active_user",
    "uq_tournament_registrations_active_email",
    "uq_tournament_registrations_active_document",
}
_SQLITE_DUPLICATE_COLUMNS = (
    "tournament_registrations.tournament_id, tournament_registrations.user_id",
    "tournament_registrations.tournament_id, tournament_registrations.email_normalized",
    "tournament_registrations.tournament_id, tournament_registrations.identity_document_number_normalized",
)


def normalize_tournament_registration_identity(value: str) -> str:
    """Return a normalized email or document string for duplicate checks (REG-012).

    Do not use this value as a deliverable email address.
    """

    return re.sub(r"[\s.\-]", "", value).lower()


def list_personal_registrations(session: Session, user: User) -> list[PersonalRegistrationRecord]:
    """List only the authenticated account's registrations across tournaments."""
    rows = session.execute(
        select(TournamentRegistration, Tournament.name)
        .join(Tournament, Tournament.id == TournamentRegistration.tournament_id)
        .where(TournamentRegistration.user_id == user.id)
        .order_by(TournamentRegistration.id.desc())
    ).all()
    return [
        {"tournament_id": registration.tournament_id, "tournament_name": name,
         "registration_number": registration.registration_number,
         "registration_status": registration.registration_status}
        for registration, name in rows
    ]


def list_tournament_registrations_for_staff(session: Session, tournament_id: int, actor: User) -> list[StaffRegistrationSummaryRecord]:
    """Return registration summaries for staff without private contact details."""
    if get_application_role(actor) != "admin":
        raise RegistrationNotAllowedError("Guild staff access is required")
    load_visible_tournament(session, tournament_id, actor)
    registrations = session.execute(
        select(TournamentRegistration, TournamentProduct.consumes_capacity)
        .join(TournamentProduct, TournamentProduct.id == TournamentRegistration.tournament_product_id)
        .options(selectinload(TournamentRegistration.documents), selectinload(TournamentRegistration.tournament), selectinload(TournamentRegistration.order_item))
        .where(TournamentRegistration.tournament_id == tournament_id)
        .order_by(TournamentRegistration.full_name, TournamentRegistration.id)
    ).all()
    selections = session.execute(
        select(RegistrationTag.registration_id, TournamentTag)
        .join(TournamentTag, TournamentTag.id == RegistrationTag.tag_id)
        .where(RegistrationTag.tournament_id == tournament_id)
        .order_by(TournamentTag.id)
    ).all()
    tags_by_registration: dict[int, list[TournamentTag]] = {}
    for registration_id, tag in selections:
        tags_by_registration.setdefault(registration_id, []).append(tag)
    payment_statuses = _load_registration_payment_statuses(session, [registration for registration, _ in registrations])

    return [
        {
            "registration_number": registration.registration_number,
            "full_name": registration.full_name,
            "social_name": registration.social_name,
            "registration_status": registration.registration_status,
            "payment_status": payment_statuses[registration.id],
            "product_name": (registration.upgrade_events[-1].product_name if registration.upgrade_events else registration.order_item.product_name if registration.order_item else None),
            "consumes_capacity": consumes_capacity,
            "parental_consent_required": is_registration_parental_consent_required(registration),
            "tags": tags_by_registration.get(registration.id, []),
        }
        for registration, consumes_capacity in registrations
    ]


def _load_registration_payment_statuses(session: Session, registrations: list[TournamentRegistration]) -> dict[int, str]:
    reviews = session.execute(
        select(PaymentProofReview.document_id, PaymentProofReview.decision, Payment.id, Refund.refund_status)
        .join(TournamentRegistrationDocument, TournamentRegistrationDocument.id == PaymentProofReview.document_id)
        .join(TournamentRegistration, TournamentRegistration.id == TournamentRegistrationDocument.registration_id)
        .outerjoin(PaymentProofPayment, PaymentProofPayment.proof_review_id == PaymentProofReview.id)
        .outerjoin(Payment, Payment.id == PaymentProofPayment.payment_id)
        .outerjoin(Refund, Refund.payment_id == Payment.id)
        .where(TournamentRegistration.id.in_([registration.id for registration in registrations]))
        .order_by(PaymentProofReview.id.desc())
    ).all()
    latest_reviews: dict[int, tuple[str, int | None, str | None]] = {}
    for document_id, decision, payment_id, refund_status in reviews:
        latest_reviews.setdefault(document_id, (decision, payment_id, refund_status))

    def get_registration_payment_status(registration: TournamentRegistration) -> str:
        proof = max((doc for doc in registration.documents if doc.document_type == "payment_proof"), key=lambda doc: doc.id, default=None)
        if proof is None:
            return "awaiting_payment"
        review = latest_reviews.get(proof.id)
        if review is None:
            return "awaiting_payment_confirmation"
        decision, payment_id, refund_status = review
        if decision == "rejected":
            return "proof_rejected"
        if payment_id is None:
            return "awaiting_payment_confirmation"
        if refund_status == "completed":
            return "refunded"
        return refund_status or "confirmed"

    return {registration.id: get_registration_payment_status(registration) for registration in registrations}


def update_tournament_registration(
    session: Session, tournament_id: int, registration_number: str, user: User,
    payload: RegistrationUpdate,
) -> TournamentRegistration:
    """Correct a registration for its owner or guild staff without changing evidence."""
    load_visible_tournament(session, tournament_id, user, lock=True)
    registration = session.scalar(
        select(TournamentRegistration)
        .where(
            TournamentRegistration.tournament_id == tournament_id,
            TournamentRegistration.registration_number == registration_number,
        )
        .with_for_update(of=TournamentRegistration)
    )
    if registration is None or (
        registration.user_id != user.id and get_application_role(user) != "admin"
    ):
        raise RegistrationResourceNotFoundError("Registration not found")
    if registration.registration_status == "cancelled" and get_application_role(user) != "admin":
        raise RegistrationConflictError("Cancelled registration is read-only")
    changes = payload.model_dump(exclude_unset=True)
    require_hema_experience(
        changes.get("hema_experience_description", registration.hema_experience_description),
        changes.get("hema_started_year", registration.hema_started_year),
    )
    email = normalize_tournament_registration_identity(changes.get("email", registration.email))
    document = normalize_tournament_registration_identity(
        changes.get("identity_document_number", registration.identity_document_number)
    )
    if len(email.split("@")) != 2 or not all(email.split("@")) or not document:
        raise RegistrationNotAllowedError("Invalid email or identity document")
    for key, value in changes.items():
        setattr(registration, key, value)
    registration.email_normalized = email
    registration.identity_document_number_normalized = document
    try:
        session.commit()
    except IntegrityError as exc:
        session.rollback()
        if is_duplicate_tournament_registration(exc):
            raise RegistrationConflictError("Registration already exists") from exc
        raise
    return registration


def create_tournament_registration(
    session: Session,
    tournament_id: int,
    user: User,
    payload: RegistrationCreate,
    accepted_from_ip: str,
    *,
    file_storage: FileStorage | None = None,
) -> TournamentRegistration:
    """Create a tournament registration row, assign the next registration number, and commit."""

    email_normalized = normalize_tournament_registration_identity(payload.email)
    document_normalized = normalize_tournament_registration_identity(
        payload.identity_document_number
    )
    account_email_normalized = (
        normalize_tournament_registration_identity(user.email) if user.email else ""
    )
    email_parts = email_normalized.split("@")
    if len(email_parts) != 2 or not all(email_parts) or not document_normalized:
        raise RegistrationNotAllowedError("Invalid email or identity document")
    if email_normalized != account_email_normalized:
        raise RegistrationNotAllowedError("Registration email must match account email")

    tournament = load_visible_tournament(session, tournament_id, user, lock=True)
    from app.tournaments.configuration.services.tournament_tags import validate_tournament_tag_ids
    validate_tournament_tag_ids(session, tournament_id, payload.tag_ids)
    offering = session.scalar(select(TournamentProduct).where(
        TournamentProduct.id == payload.tournament_product_id,
        TournamentProduct.tournament_id == tournament.id,
    ))
    product = catalog.get_product(session, offering.product_id, lock=True) if offering else None
    price = catalog.find_active_price(session, product.id) if product else None
    if offering is None or product is None or not product.is_active or price is None or price.id != payload.price_id:
        raise RegistrationNotAllowedError("Registration option is unavailable")
    tournament_product = offering
    today = tournament_local_dates.get_current_local_calendar_date()
    if (
        tournament.registration_opens_on is None
        or tournament.registration_closes_on is None
        or tournament.is_registration_closed
        or not tournament.registration_opens_on
        <= today
        <= tournament.registration_closes_on
    ):
        raise RegistrationNotAllowedError("Registration is closed")
    if tournament.next_registration_number > MAX_TOURNAMENT_REGISTRATION_NUMBER:
        raise RegistrationConflictError("Registration number capacity exhausted")

    staged_storage_key = payload.parental_consent_form_storage_key
    original_file_name = payload.parental_consent_form_original_file_name
    has_staged_parental_consent_form = staged_storage_key is not None

    is_minor = is_minor_at_tournament_start(payload.birth_date, tournament.starts_at)
    if is_minor and not has_staged_parental_consent_form:
        raise ParentalConsentFormRequiredError("Parental consent form is required")
    if not is_minor and has_staged_parental_consent_form:
        raise ParentalConsentFormNotAllowedError(
            "Parental consent form is not allowed for this registration"
        )
    if has_staged_parental_consent_form and file_storage is None:
        raise FileStorageError("File storage is not configured")

    if has_staged_parental_consent_form:
        assert staged_storage_key is not None and file_storage is not None
        validate_staged_parental_consent_form_storage_key(
            staged_storage_key, tournament.id, user.id
        )
        inspect_staged_parental_consent_form_upload(file_storage, staged_storage_key)

    acceptance = create_registration_acceptance(
        session, tournament, user.id, payload, accepted_from_ip
    )
    order = Order(user_id=user.id, status="pending", currency=price.currency)
    session.add(order)
    session.flush()
    order_item = OrderItem(
        order_id=order.id,
        price_id=price.id,
        product_name=product.name,
        product_description=product.description,
        unit_amount=price.amount,
        currency=price.currency,
    )
    session.add(order_item)
    session.flush()
    serial = tournament.next_registration_number
    tournament.next_registration_number = serial + 1
    tournament_registration = TournamentRegistration(
        **payload.model_dump(
            exclude={
                *CHOICE_FIELDS,
                "acceptance_token",
                "acceptance_language",
                "parental_consent_form_storage_key",
                "parental_consent_form_original_file_name",
                "disciplines",
                "tournament_product_id",
                "price_id",
                "tag_ids",
            }
        ),
        tournament_id=tournament.id,
        tournament_product_id=tournament_product.id,
        order_item_id=order_item.id,
        user_id=user.id,
        registration_number=format_tournament_registration_number(
            tournament.id, serial
        ),
        registration_status="awaiting_payment",
        email_normalized=email_normalized,
        identity_document_number_normalized=document_normalized,
    )
    tournament_registration.acceptances.append(acceptance)
    session.add(tournament_registration)
    final_storage_key: str | None = None
    try:
        session.flush()
        from app.tournaments.registrations.services.discipline_entries import create_discipline_entries
        create_discipline_entries(session, tournament_registration, tournament_product, payload.disciplines)
        from app.tournaments.registrations.models import RegistrationTag
        session.add_all(RegistrationTag(registration_id=tournament_registration.id, tournament_id=tournament.id, tag_id=tag_id) for tag_id in payload.tag_ids)
        if has_staged_parental_consent_form:
            assert staged_storage_key is not None and file_storage is not None
            final_storage_key, content_type, size_bytes = (
                promote_staged_parental_consent_form_to_registration(
                    file_storage,
                    staged_storage_key=staged_storage_key,
                    tournament_id=tournament.id,
                    registration_id=tournament_registration.id,
                )
            )
            session.add(
                TournamentRegistrationDocument(
                    registration_id=tournament_registration.id,
                    document_type="parental_consent_form",
                    file=StoredFile(
                        storage_key=final_storage_key,
                        original_file_name=original_file_name
                        or "parental-consent-form",
                        content_type=content_type,
                        size_bytes=size_bytes,
                    ),
                )
            )
        session.commit()
    except IntegrityError as exc:
        session.rollback()
        if final_storage_key is not None:
            assert file_storage is not None
            delete_storage_object_quietly(file_storage, final_storage_key)
        if is_duplicate_tournament_registration(exc):
            raise RegistrationConflictError("Registration already exists") from exc
        raise
    except FileStorageError:
        session.rollback()
        if final_storage_key is not None:
            assert file_storage is not None
            delete_storage_object_quietly(file_storage, final_storage_key)
        raise
    except Exception:
        session.rollback()
        if final_storage_key is not None:
            assert file_storage is not None
            delete_storage_object_quietly(file_storage, final_storage_key)
        raise
    session.refresh(tournament_registration)
    return tournament_registration


def read_tournament_registration_parental_consent_form_download(
    session: Session,
    tournament_id: int,
    registration_number: str,
    user: User,
    file_storage: FileStorage,
) -> tuple[str, str, int]:
    """Return a presigned download URL for the parental consent form when the caller may read it."""

    load_visible_tournament(session, tournament_id, user)
    tournament_registration = session.scalar(
        select(TournamentRegistration).where(
            TournamentRegistration.tournament_id == tournament_id,
            TournamentRegistration.registration_number == registration_number,
        )
    )
    if tournament_registration is None or (
        tournament_registration.user_id != user.id
        and get_application_role(user) != "admin"
    ):
        raise RegistrationResourceNotFoundError("Registration not found")
    file_row = session.scalar(
        select(TournamentRegistrationDocument)
        .options(joinedload(TournamentRegistrationDocument.file))
        .where(
            TournamentRegistrationDocument.registration_id
            == tournament_registration.id,
            TournamentRegistrationDocument.document_type == "parental_consent_form",
        )
    )
    if file_row is None:
        raise RegistrationResourceNotFoundError("Parental consent form not found")
    download_url, _storage_type, expires_in = create_parental_consent_form_download_url(
        file_storage, file_row.file.storage_key
    )
    return download_url, file_row.file.content_type, expires_in


def is_duplicate_tournament_registration(exc: IntegrityError) -> bool:
    """Return whether ``exc`` is a known active tournament registration uniqueness violation."""

    original = exc.orig
    if (
        getattr(original, "sqlstate", None) or getattr(original, "pgcode", None)
    ) == "23505":
        return (
            getattr(getattr(original, "diag", None), "constraint_name", None)
            in _DUPLICATE_CONSTRAINTS
        )
    message = str(original)
    return (
        message.startswith("UNIQUE constraint failed: ")
        and message.removeprefix("UNIQUE constraint failed: ")
        in _SQLITE_DUPLICATE_COLUMNS
    )

def issue_registration_parental_consent_form_upload_url(
    session: Session, tournament_id: int, user: User, file_storage: FileStorage
) -> tuple[str, str, int, dict[str, str]]:
    """Issue the upload only to callers who can see the tournament."""
    load_visible_tournament(session, tournament_id, user)
    return create_parental_consent_form_upload_url(file_storage, tournament_id, user)


def submit_registration_parental_consent_form(
    session: Session,
    tournament_id: int,
    registration_number: str,
    user: User,
    *,
    storage_key: str,
    original_file_name: str,
    file_storage: FileStorage,
) -> TournamentRegistration:
    """Attach missing consent to an existing minor's own active registration."""
    final_key = None
    try:
        tournament = load_visible_tournament(session, tournament_id, user, lock=True)
        registration = session.scalar(
            select(TournamentRegistration)
            .where(
                TournamentRegistration.tournament_id == tournament_id,
                TournamentRegistration.registration_number == registration_number,
            )
            .with_for_update()
            .execution_options(populate_existing=True)
        )
        if registration is None or registration.user_id != user.id:
            raise RegistrationResourceNotFoundError("Registration not found")
        if registration.registration_status == "cancelled" or not is_minor_at_tournament_start(
            registration.birth_date, tournament.starts_at
        ):
            raise ParentalConsentFormNotAllowedError("Parental consent form is not required")
        existing = session.scalar(
            select(TournamentRegistrationDocument.id).where(
                TournamentRegistrationDocument.registration_id == registration.id,
                TournamentRegistrationDocument.document_type == "parental_consent_form",
            ).limit(1)
        )
        if existing is not None:
            raise RegistrationConflictError("Parental consent form already exists")
        name = original_file_name.strip()
        if not name:
            raise RegistrationDocumentInvalidError("Parental consent form file name is required")
        validate_staged_parental_consent_form_storage_key(storage_key, tournament_id, user.id)
        inspect_staged_parental_consent_form_upload(file_storage, storage_key)
        final_key, content_type, size = promote_staged_parental_consent_form_to_registration(
            file_storage, staged_storage_key=storage_key,
            tournament_id=tournament_id, registration_id=registration.id,
        )
        session.add(TournamentRegistrationDocument(
            registration_id=registration.id,
            document_type="parental_consent_form",
            file=StoredFile(storage_key=final_key, original_file_name=name,
                            content_type=content_type, size_bytes=size),
        ))
        session.commit()
        return registration
    except Exception:
        session.rollback()
        if final_key is not None:
            delete_storage_object_quietly(file_storage, final_key)
        raise

def require_registration_eligibility(session: Session, tournament: Tournament, registration: TournamentRegistration) -> None:
    """Require the existing parental evidence before confirming participation."""
    if is_minor_at_tournament_start(registration.birth_date, tournament.starts_at) and not session.scalar(
        select(TournamentRegistrationDocument.id).where(
            TournamentRegistrationDocument.registration_id == registration.id,
            TournamentRegistrationDocument.document_type == "parental_consent_form").limit(1)
    ):
        raise ParentalConsentFormRequiredError("Parental consent form required")


def is_registration_parental_consent_required(registration: TournamentRegistration) -> bool:
    return (
        registration.registration_status != "cancelled"
        and is_minor_at_tournament_start(registration.birth_date, registration.tournament.starts_at)
        and not any(document.document_type == "parental_consent_form" for document in registration.documents)
    )


def _load_discipline_entry_statuses(session: Session, ids: list[int]) -> dict[int, dict[str, str]]:
    statuses: dict[int, dict[str, str]] = {key: {} for key in ids}
    if ids:
        for key, slug, status in session.execute(
            select(TournamentDisciplineEntry.registration_id, Discipline.slug, TournamentDisciplineEntry.status)
            .select_from(TournamentDisciplineEntry)
            .join(TournamentDiscipline)
            .join(Discipline)
            .where(TournamentDisciplineEntry.registration_id.in_(ids))
        ):
            statuses[key][slug] = status
    return statuses


@overload
def build_tournament_registration_read(
    registration: TournamentRegistration, *, staff: Literal[True], entries: dict[str, str] | None = None
) -> StaffRegistrationRead: ...


@overload
def build_tournament_registration_read(
    registration: TournamentRegistration, *, staff: bool = False, entries: dict[str, str] | None = None
) -> RegistrationRead: ...


def build_tournament_registration_read(
    registration: TournamentRegistration, *, staff: bool = False, entries: dict[str, str] | None = None
) -> RegistrationRead:
    """Read the latest snapshot through the established owner or staff allowlist."""
    from app.tournaments.registrations.schemas import RegistrationRead, StaffRegistrationRead

    schema = StaffRegistrationRead if staff else RegistrationRead
    snapshot = registration.acceptances[-1]
    evidence_fields = {
        *CHOICE_FIELDS, "accepted_at", "accepted_from_ip",
        "rules_version_id", "cancellation_policy_version_id",
    }
    values = {
        name: getattr(snapshot if name in evidence_fields else registration, name)
        for name in schema.model_fields if name not in {"discipline_entries", "parental_consent_required", "parental_consent_form_available", "product_name", "product_description", "upgrade_version", "upgrade_history", "verified_amount_received", "payment_status"}
    }
    session = object_session(registration)
    if entries is None:
        assert session is not None
        entries = _load_discipline_entry_statuses(session, [registration.id])[registration.id]
    values["discipline_entries"] = entries
    if staff:
        assert session is not None and registration.order_item is not None
        values["payment_status"] = _load_registration_payment_statuses(session, [registration])[registration.id]
        values["verified_amount_received"] = session.scalar(select(func.coalesce(func.sum(Payment.amount_received), 0)).where(
            Payment.order_id == registration.order_item.order_id))
    values["product_name"] = registration.order_item.product_name if registration.order_item else None
    values["product_description"] = registration.order_item.product_description if registration.order_item else None
    values["upgrade_version"] = len(registration.upgrade_events)
    values["upgrade_history"] = [{"source_version": event.source_version, "source_offering_id": event.source_offering_id,
        "target_offering_id": event.target_offering_id, "product_name": event.product_name,
        "product_description": event.product_description, "price_amount": str(event.price_amount),
        "discount_increment": str(event.discount_increment), "mode": event.mode,
        "decided_by_user_id": str(event.decided_by_user_id), "created_at": event.created_at.isoformat()}
        for event in registration.upgrade_events]
    if registration.upgrade_events:
        values["product_name"] = registration.upgrade_events[-1].product_name
        values["product_description"] = registration.upgrade_events[-1].product_description
    values["parental_consent_required"] = is_registration_parental_consent_required(registration)
    values["parental_consent_form_available"] = any(
        document.document_type == "parental_consent_form" for document in registration.documents
    )
    return schema(**values)


def list_tournament_registrations(
    session: Session, tournament_id: int, user: User
) -> list[RegistrationRead]:
    load_visible_tournament(session, tournament_id, user)
    query = (select(TournamentRegistration)
        .options(joinedload(TournamentRegistration.tournament), selectinload(TournamentRegistration.documents))
        .where(TournamentRegistration.tournament_id == tournament_id)
        .order_by(TournamentRegistration.id))
    staff = get_application_role(user) == "admin"
    if not staff:
        query = query.where(TournamentRegistration.user_id == user.id)
    registrations = session.scalars(query).all()
    entries = _load_discipline_entry_statuses(session, [r.id for r in registrations])
    return [build_tournament_registration_read(r, staff=staff, entries=entries[r.id]) for r in registrations]


def read_tournament_registration(
    session: Session, tournament_id: int, number: str, user: User
) -> RegistrationRead:
    load_visible_tournament(session, tournament_id, user)
    registration = session.scalar(select(TournamentRegistration).where(
        TournamentRegistration.tournament_id == tournament_id,
        TournamentRegistration.registration_number == number,
    ))
    staff = get_application_role(user) == "admin"
    if registration is None or (registration.user_id != user.id and not staff):
        raise RegistrationResourceNotFoundError("Registration not found")
    return build_tournament_registration_read(registration, staff=staff)


def count_tournament_registrations(
    session: Session, actor: User, tournament_id: int
) -> RegistrationTotalsRecord:
    """Count every registration and confirmed seat for one tournament."""
    if get_application_role(actor) != "admin":
        raise AdminAccessRequiredException()
    tournament = session.get(Tournament, tournament_id)
    if tournament is None:
        raise RegistrationResourceNotFoundError("Tournament not found")
    total, confirmed = session.execute(select(
        func.count(TournamentRegistration.id),
        func.count(TournamentRegistration.id).filter(TournamentRegistration.registration_status == "confirmed"),
    ).where(TournamentRegistration.tournament_id == tournament_id)).one()
    return {"total": total, "confirmed_count": confirmed}
