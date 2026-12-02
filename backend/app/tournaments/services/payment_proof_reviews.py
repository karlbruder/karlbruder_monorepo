"""Payment-review evidence and transactional registration decisions."""

from datetime import UTC, datetime
from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, joinedload, selectinload

from app.auth.account_email import AccountEmailReader
from app.core.mail import MailSender
from app.karlmart.payments.services.records import add_payment_record, add_refund_record
from app.karlmart.orders.models import Order, OrderItem
from app.tournaments.services.tournament_local_dates import is_minor_at_tournament_start, refund_due_date
from app.tournaments.services.payment_review_notifications import (
    PaymentReviewNotice,
    send_payment_review_notice,
)
from app.auth.exceptions import AdminAccessRequiredException
from app.auth.models import User
from app.auth.supabase.roles import get_application_role
from app.core.files import FileStorage
from app.tournaments.services.capacity import count_occupied_seats, registration_consumes_capacity
from app.tournaments.exceptions import (
    RegistrationResourceNotFoundError,
    RegistrationConflictError,
    ParentalConsentFormRequiredError,
    TournamentError,
)
from app.tournaments.models import (
    PaymentProofReview,
    PaymentProofPayment,
    Tournament,
    TournamentRegistration,
    TournamentRegistrationDocument,
)
from app.tournaments.schemas import (
    PaymentReviewDecisionCreate,
    PaymentReviewDecisionRead,
    PaymentProofDownloadUrlRead,
    PaymentProofReviewRead,
    StaffPaymentReviewDetail,
    StaffPaymentReviewQueue,
    StaffPaymentReviewQueueItem,
    StaffReviewDocumentRead,
)
from app.tournaments.services.tournament_registrations import build_tournament_registration_read
from app.tournaments.services.registration_documents import (
    create_parental_consent_form_download_url,
    create_payment_proof_download_url,
)


def _require_admin(user: User) -> None:
    if get_application_role(user) != "admin":
        raise AdminAccessRequiredException()


def list_pending_payment_proofs(
    session: Session,
    user: User,
    *,
    limit: int = 20,
    offset: int = 0,
    registration_number: str | None = None,
) -> StaffPaymentReviewQueue:
    _require_admin(user)
    first_approved = (
        select(func.min(PaymentProofReview.document_id))
        .join(TournamentRegistrationDocument, TournamentRegistrationDocument.id == PaymentProofReview.document_id)
        .where(TournamentRegistrationDocument.registration_id == TournamentRegistration.id,
               PaymentProofReview.decision == "approved")
        .correlate(TournamentRegistration)
        .scalar_subquery()
    )
    latest = (
        select(func.max(TournamentRegistrationDocument.id))
        .where(TournamentRegistrationDocument.registration_id == TournamentRegistration.id,
               TournamentRegistrationDocument.document_type == "payment_proof")
        .correlate(TournamentRegistration)
        .scalar_subquery()
    )
    query = (
        select(
            TournamentRegistration.registration_number,
            TournamentRegistration.tournament_id,
            Tournament.name.label("tournament_name"),
            TournamentRegistration.full_name,
            TournamentRegistration.registration_status,
            TournamentRegistrationDocument.id.label("document_id"),
            TournamentRegistrationDocument.submitted_at,
        )
        .join(Tournament, Tournament.id == TournamentRegistration.tournament_id)
        .join(TournamentRegistrationDocument, TournamentRegistrationDocument.registration_id == TournamentRegistration.id)
        .where(
            TournamentRegistration.registration_status.in_(["awaiting_payment_confirmation", "confirmed", "waitlist", "cancelled"]),
            TournamentRegistrationDocument.document_type == "payment_proof",
            ((first_approved.is_(None)) & (TournamentRegistrationDocument.id == latest))
            | ((first_approved.is_not(None)) & (TournamentRegistrationDocument.id > first_approved)),
            ~select(PaymentProofReview.id)
            .where(PaymentProofReview.document_id == TournamentRegistrationDocument.id)
            .exists(),
        )
    )
    if registration_number is not None:
        query = query.where(
            TournamentRegistration.registration_number == registration_number
        )
    total = session.scalar(select(func.count()).select_from(query.subquery())) or 0
    rows = session.execute(
        query.order_by(TournamentRegistrationDocument.id).limit(limit).offset(offset)
    ).mappings()
    return StaffPaymentReviewQueue(
        items=[StaffPaymentReviewQueueItem(**row) for row in rows],
        total=total,
        limit=limit,
        offset=offset,
    )


def read_payment_review(
    session: Session,
    user: User,
    registration_number: str,
    document_id: int | None = None,
) -> StaffPaymentReviewDetail:
    _require_admin(user)
    registration = session.scalar(
        select(TournamentRegistration)
        .where(TournamentRegistration.registration_number == registration_number)
        .options(
            joinedload(TournamentRegistration.tournament),
            selectinload(TournamentRegistration.acceptances),
            selectinload(TournamentRegistration.documents).joinedload(
                TournamentRegistrationDocument.file
            ),
        )
    )
    if registration is None:
        raise RegistrationResourceNotFoundError("Registration not found")
    tournament = registration.tournament
    documents = sorted(
        registration.documents, key=lambda document: document.id, reverse=True
    )
    proof_ids = [
        document.id
        for document in documents
        if document.document_type == "payment_proof"
    ]
    if document_id is not None and document_id not in proof_ids:
        raise RegistrationResourceNotFoundError("Document not found")
    reviews = session.scalars(
        select(PaymentProofReview)
        .where(PaymentProofReview.document_id.in_(proof_ids))
        .order_by(PaymentProofReview.id)
    )
    confirmed_count = count_occupied_seats(session, tournament.id)
    selected_id = proof_ids[0] if proof_ids else None
    if document_id is not None:
        selected_id = document_id
    return StaffPaymentReviewDetail(
        consumes_capacity=registration_consumes_capacity(session, registration),
        registration=build_tournament_registration_read(registration, staff=True),
        tournament_name=tournament.name,
        registration_fee_amount=session.scalar(
            select(OrderItem.unit_amount).where(OrderItem.id == registration.order_item_id)
        ),
        payment_due_at=tournament.payment_due_at,
        competitor_capacity=tournament.competitor_capacity,
        confirmed_count=confirmed_count,
        equipment_requirements=tournament.equipment_requirements,
        latest_document_id=selected_id,
        documents=[
            StaffReviewDocumentRead(
                id=document.id,
                document_type=document.document_type,
                original_file_name=document.file.original_file_name,
                content_type=document.file.content_type,
                size_bytes=document.file.size_bytes,
                submitted_at=document.submitted_at,
            )
            for document in documents
        ],
        reviews=[PaymentProofReviewRead.model_validate(review) for review in reviews],
    )


def read_payment_review_document(
    session: Session,
    user: User,
    registration_number: str,
    document_id: int,
    storage: FileStorage,
) -> PaymentProofDownloadUrlRead:
    _require_admin(user)
    document = session.scalar(
        select(TournamentRegistrationDocument)
        .join(TournamentRegistration)
        .options(joinedload(TournamentRegistrationDocument.file))
        .where(
            TournamentRegistration.registration_number == registration_number,
            TournamentRegistrationDocument.id == document_id,
            TournamentRegistrationDocument.document_type.in_(
                ["payment_proof", "parental_consent_form"]
            ),
        )
    )
    if document is None:
        raise RegistrationResourceNotFoundError("Document not found")
    download = (
        create_payment_proof_download_url
        if document.document_type == "payment_proof"
        else create_parental_consent_form_download_url
    )
    url, content_type, expires = download(storage, document.file.storage_key)
    return PaymentProofDownloadUrlRead(
        download_url=url,
        content_type=content_type,
        expires_in_seconds=expires,
    )


def _lock_registration_for_review(
    session: Session,
    registration_number: str,
) -> tuple[Tournament, TournamentRegistration]:
    tournament = session.scalar(
        select(Tournament)
        .join(TournamentRegistration)
        .where(TournamentRegistration.registration_number == registration_number)
        .with_for_update(of=Tournament)
        .execution_options(populate_existing=True)
    )
    if tournament is None:
        raise RegistrationResourceNotFoundError("Registration not found")
    registration = session.scalar(
        select(TournamentRegistration)
        .where(TournamentRegistration.registration_number == registration_number)
        .with_for_update(of=TournamentRegistration)
        .execution_options(populate_existing=True)
    )
    return tournament, registration


def _require_reviewable_proof(
    session: Session,
    registration: TournamentRegistration,
    document_id: int,
) -> bool:
    document = session.scalar(select(TournamentRegistrationDocument).where(
        TournamentRegistrationDocument.id == document_id,
        TournamentRegistrationDocument.registration_id == registration.id,
        TournamentRegistrationDocument.document_type == "payment_proof",
    ))
    if document is None:
        raise RegistrationConflictError("Payment proof is no longer reviewable")
    first_approved = session.scalar(
        select(func.min(PaymentProofReview.document_id))
        .join(TournamentRegistrationDocument, TournamentRegistrationDocument.id == PaymentProofReview.document_id)
        .where(TournamentRegistrationDocument.registration_id == registration.id,
               PaymentProofReview.decision == "approved")
    )
    latest_id = session.scalar(select(func.max(TournamentRegistrationDocument.id)).where(
        TournamentRegistrationDocument.registration_id == registration.id,
        TournamentRegistrationDocument.document_type == "payment_proof",
    ))
    reviewed = session.scalar(select(PaymentProofReview.id).where(
        PaymentProofReview.document_id == document_id).limit(1))
    initial = first_approved is None
    if (
        registration.registration_status not in ("awaiting_payment_confirmation", "confirmed", "waitlist", "cancelled")
        or (initial and registration.registration_status not in ("awaiting_payment_confirmation", "cancelled"))
        or (initial and latest_id != document_id)
        or (not initial and document_id <= first_approved)
        or reviewed is not None
    ):
        raise RegistrationConflictError("Payment proof is no longer reviewable")
    return initial


def _approve_registration_payment(
    session: Session,
    tournament: Tournament,
    registration: TournamentRegistration,
    review: PaymentProofReview,
    amount_received: Decimal,
    initial: bool,
) -> None:
    if initial and registration.registration_status != "cancelled" and is_minor_at_tournament_start(registration.birth_date, tournament.starts_at):
        parental_form = session.scalar(
            select(TournamentRegistrationDocument.id)
            .where(
                TournamentRegistrationDocument.registration_id == registration.id,
                TournamentRegistrationDocument.document_type == "parental_consent_form",
            )
            .limit(1)
        )
        if parental_form is None:
            raise ParentalConsentFormRequiredError("Parental consent form required")
    order_id = session.scalar(
        select(OrderItem.order_id).where(OrderItem.id == registration.order_item_id)
    )
    payment = add_payment_record(
        session,
        order_id=order_id,
        amount_received=amount_received,
        verified_by_user_id=review.reviewed_by_user_id,
        verified_at=review.reviewed_at,
    )
    session.add(
        PaymentProofPayment(
            proof_review_id=review.id,
            payment_id=payment.id,
        )
    )
    order = session.scalar(select(Order).where(Order.id == order_id).with_for_update())
    if order is None or order.status != ("pending" if initial else "paid"):
        raise RegistrationConflictError("Order is not awaiting payment")
    order.status = "paid"
    if registration.registration_status == "cancelled":
        if registration.refundable_cancelled_at is not None:
            session.flush()
            add_refund_record(session, payment_id=payment.id, amount_owed=payment.amount_received,
                              obligated_at=registration.refundable_cancelled_at,
                              due_on=refund_due_date(registration.refundable_cancelled_at))
        return
    if not initial:
        return
    confirmed = count_occupied_seats(session, tournament.id)
    registration.registration_status = (
        "confirmed"
        if not registration_consumes_capacity(session, registration)
        or tournament.competitor_capacity is None
        or confirmed < tournament.competitor_capacity
        else "waitlist"
    )


def record_payment_review_decision(
    session: Session,
    user: User,
    registration_number: str,
    payload: PaymentReviewDecisionCreate,
    *,
    accounts: AccountEmailReader,
    sender: MailSender,
    application_base_url: str | None,
    from_address: str,
) -> PaymentReviewDecisionRead:
    """Save the staff decision atomically, then attempt its required notice."""
    _require_admin(user)
    notice = None
    try:
        tournament, registration = _lock_registration_for_review(
            session, registration_number
        )
        initial = _require_reviewable_proof(session, registration, payload.document_id)
        review = PaymentProofReview(
            document_id=payload.document_id,
            decision=payload.decision,
            rejection_reason=payload.rejection_reason,
            reviewed_by_user_id=user.id,
            reviewed_at=datetime.now(UTC),
        )
        session.add(review)
        session.flush()
        if payload.decision == "approved":
            _approve_registration_payment(
                session, tournament, registration, review, payload.amount_received, initial
            )
        elif initial and registration.registration_status != "cancelled":
            registration.registration_status = "awaiting_payment"
        response = PaymentReviewDecisionRead(
            review=PaymentProofReviewRead.model_validate(review),
            registration_status=registration.registration_status,
            notification_result="not_required",
        )
        if initial and (
            (payload.decision == "rejected" and registration.registration_status != "cancelled")
            or (payload.decision == "approved" and registration.registration_status in ("confirmed", "waitlist"))
        ):
            notice = PaymentReviewNotice(
                review_id=review.id,
                user_id=registration.user_id,
                tournament_id=tournament.id,
                registration_number=registration.registration_number,
                outcome="rejected" if payload.decision == "rejected" else registration.registration_status,
                rejection_reason=payload.rejection_reason,
            )
        session.commit()
    except (SQLAlchemyError, TournamentError):
        session.rollback()
        raise
    if notice is not None:
        response.notification_result = send_payment_review_notice(
            notice,
            accounts=accounts,
            sender=sender,
            application_base_url=application_base_url,
            from_address=from_address,
        )
    return response
