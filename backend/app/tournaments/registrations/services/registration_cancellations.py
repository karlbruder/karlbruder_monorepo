"""Cancel participation and record manual refunds for verified tournament payments."""

import logging
from datetime import UTC, datetime
from urllib.parse import urlencode

from sqlalchemy import select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.core.db.bulk import bulk_update_objects
from app.core.db.crud import list_objects, list_objects_paginated, retrieve_object
from app.tournaments.exceptions import RegistrationInvalidError
from app.auth.exceptions import AccountEmailReadError
from app.auth.services.account_email import AccountEmailReader
from app.auth.exceptions import AdminAccessRequiredException
from app.auth.models import User
from app.auth.supabase.roles import get_application_role
from app.core.mail import MailDeliveryError, MailSender, MailUnavailableError
from app.karlmart.orders.models import OrderItem
from app.karlmart.payments.models import Payment, Refund
from app.karlmart.payments.services.records import add_refund_record
from app.tournaments.services.notifications import get_notification_delivery_result_for_error
from app.tournaments.templates.email_notifications import render_tournament_email
from app.tournaments.exceptions import RegistrationConflictError, RegistrationResourceNotFoundError
from app.tournaments.models import Tournament
from app.tournaments.payments.models import PaymentProofPayment, PaymentProofReview
from app.tournaments.registrations.models import TournamentRegistration, TournamentRegistrationDocument
from app.tournaments.payments.schemas import (
    StaffRegistrationRefundQueue,
    StaffRegistrationRefundRead,
    RegistrationRefundCollectionRead,
    RegistrationRefundObligationRead,
)
from app.tournaments.configuration.services.tournament_local_dates import calculate_refund_due_date
from app.tournaments.configuration.services.catalog import load_visible_tournament
from typing import Literal


logger = logging.getLogger(__name__)


def _lock_registration_for_refund(
    session: Session, tournament_id: int, number: str, user: User
) -> tuple[Tournament, TournamentRegistration]:
    tournament = load_visible_tournament(session, tournament_id, user, lock=True)
    missing = RegistrationResourceNotFoundError("Registration not found")
    registration = retrieve_object(
        session, TournamentRegistration,
        TournamentRegistration.tournament_id == tournament_id,
        TournamentRegistration.registration_number == number,
        missing=missing, lock=True,
    )
    if registration.user_id != user.id and get_application_role(user) != "admin":
        raise missing
    return tournament, registration


def _find_registration_payments(session: Session, registration: TournamentRegistration) -> list[Payment]:
    return list(session.scalars(
        select(Payment).join(OrderItem, OrderItem.order_id == Payment.order_id)
        .where(OrderItem.id == registration.order_item_id)
        .order_by(Payment.id)
    ))


def read_registration_refunds(
    session: Session, tournament_id: int, registration_number: str, user: User
) -> list[Refund]:
    load_visible_tournament(session, tournament_id, user)
    registration = list_objects(
        session,
        TournamentRegistration,
        TournamentRegistration.tournament_id == tournament_id,
        TournamentRegistration.registration_number == registration_number,
    ).one_or_none()
    if registration is None or (registration.user_id != user.id and get_application_role(user) != "admin"):
        raise RegistrationResourceNotFoundError("Registration not found")
    return list(session.scalars(
        select(Refund).join(Payment, Payment.id == Refund.payment_id)
        .join(OrderItem, OrderItem.order_id == Payment.order_id)
        .where(OrderItem.id == registration.order_item_id).order_by(Refund.id)
    ))


def read_registration_refund_summary(
    session: Session, tournament_id: int, registration_number: str, user: User
) -> RegistrationRefundCollectionRead:
    refunds = read_registration_refunds(session, tournament_id, registration_number, user)
    status: Literal["awaiting_refund", "completed"] | None = None
    if any(refund.refund_status == "awaiting_refund" for refund in refunds):
        status = "awaiting_refund"
    elif refunds:
        status = "completed"
    return RegistrationRefundCollectionRead(
        refund_status=status,
        obligations=[
            RegistrationRefundObligationRead.model_validate(refund, from_attributes=True)
            for refund in refunds
        ],
    )


def list_pending_registration_refunds(
    session: Session,
    user: User,
    *,
    limit: int,
    offset: int,
    registration_number: str | None,
) -> StaffRegistrationRefundQueue:
    if get_application_role(user) != "admin":
        raise AdminAccessRequiredException()
    pending = (
        select(
            Tournament.id.label("tournament_id"),
            Tournament.name.label("tournament_name"),
            TournamentRegistration.registration_number,
            TournamentRegistration.full_name,
            Refund.id,
            Refund.refund_status,
            Refund.amount_owed,
            Refund.obligated_at,
            Refund.due_on,
            Refund.completed_at,
        )
        .select_from(Refund)
        .join(Payment, Payment.id == Refund.payment_id)
        .join(OrderItem, OrderItem.order_id == Payment.order_id)
        .join(TournamentRegistration, TournamentRegistration.order_item_id == OrderItem.id)
        .join(Tournament, Tournament.id == TournamentRegistration.tournament_id)
        .where(
            Refund.refund_status == "awaiting_refund",
            TournamentRegistration.registration_status == "cancelled",
        )
    )
    if registration_number:
        pending = pending.where(
            TournamentRegistration.registration_number == registration_number
        )
    total, result = list_objects_paginated(
        session, pending.order_by(Refund.due_on, Refund.id), limit=limit, offset=offset
    )
    rows = result.mappings()
    return StaffRegistrationRefundQueue(
        items=[StaffRegistrationRefundRead.model_validate(row) for row in rows],
        total=total,
        limit=limit,
        offset=offset,
    )


def cancel_tournament_registration(session: Session, tournament_id: int, number: str, user: User) -> None:
    """Cancel once, recording any verified receipt as a full refund obligation."""
    try:
        tournament, registration = _lock_registration_for_refund(session, tournament_id, number, user)
        if registration.registration_status == "cancelled":
            raise RegistrationConflictError("Registration is already cancelled")
        if not tournament.refunds_allowed and get_application_role(user) != "admin":
            raise RegistrationConflictError("Self-service cancellation is unavailable for this tournament")
        payments = _find_registration_payments(session, registration) if tournament.refunds_allowed else []
        for payment in payments:
            approved_proof = session.scalar(
                select(PaymentProofPayment.id)
                .join(PaymentProofReview, PaymentProofReview.id == PaymentProofPayment.proof_review_id)
                .join(TournamentRegistrationDocument, TournamentRegistrationDocument.id == PaymentProofReview.document_id)
                .where(PaymentProofPayment.payment_id == payment.id,
                       PaymentProofReview.decision == "approved",
                       TournamentRegistrationDocument.registration_id == registration.id,
                       TournamentRegistrationDocument.document_type == "payment_proof")
            )
            if approved_proof is None:
                raise RegistrationConflictError("Payment requires approved registration proof before cancellation")
        from app.tournaments.registrations.models import TournamentDisciplineEntry
        bulk_update_objects(
            session,
            list_objects(session, TournamentDisciplineEntry, TournamentDisciplineEntry.registration_id == registration.id),
            {"status": "cancelled"},
        )
        registration.registration_status = "cancelled"
        now = datetime.now(UTC)
        if tournament.refunds_allowed:
            registration.refundable_cancelled_at = now
        for payment in payments:
            add_refund_record(session, payment_id=payment.id, amount_owed=payment.amount_received,
                              obligated_at=now, due_on=calculate_refund_due_date(now))
        session.commit()
    except (SQLAlchemyError, RegistrationConflictError, RegistrationResourceNotFoundError):
        session.rollback()
        raise


def record_registration_refund_completion(
    session: Session, refund_id: int, user: User, completed_at: datetime,
    *, accounts: AccountEmailReader, sender: MailSender, application_base_url: str | None,
    from_address: str,
) -> str:
    """Record a completed transfer once and attempt its notice after commit."""
    if get_application_role(user) != "admin":
        raise AdminAccessRequiredException()
    target = session.execute(
        select(TournamentRegistration.tournament_id, TournamentRegistration.registration_number)
        .select_from(Refund)
        .join(Payment, Payment.id == Refund.payment_id)
        .join(OrderItem, OrderItem.order_id == Payment.order_id)
        .join(TournamentRegistration, TournamentRegistration.order_item_id == OrderItem.id)
        .where(Refund.id == refund_id)
    ).one_or_none()
    if target is None:
        raise RegistrationResourceNotFoundError("Refund not found")
    tournament_id, number = target
    try:
        # Lock in the same order as cancellation: tournament, registration, refund.
        _, registration = _lock_registration_for_refund(session, tournament_id, number, user)
        refund = list_objects(session, Refund, Refund.id == refund_id, lock=True).one()
        if registration.registration_status != "cancelled" or refund.refund_status != "awaiting_refund":
            raise RegistrationConflictError("Refund is not awaiting completion")
        if completed_at.tzinfo is None or completed_at < refund.obligated_at or completed_at > datetime.now(UTC):
            raise RegistrationInvalidError("Refund completion time is invalid")
        refund.refund_status = "completed"
        refund.completed_at = completed_at
        refund.completed_by_user_id = user.id
        user_id = registration.user_id
        session.commit()
    except (SQLAlchemyError, RegistrationConflictError, RegistrationResourceNotFoundError):
        session.rollback()
        raise
    details: dict[str, object] = {"refund_id": refund_id}
    if not application_base_url:
        logger.error("refund_notification", extra={**details, "delivery_result": "unavailable"})
        return "unavailable"

    try:
        query = urlencode({"registration_number": number})
        link = f"{application_base_url.rstrip('/')}/tournaments/{tournament_id}/registration?{query}"
        subject, body = render_tournament_email(
            "refund_completed", registration_number=number, link=link
        )
        sender.send(from_address=from_address, recipient=accounts.read_email(user_id),
                    subject=subject, body=body)
    except (AccountEmailReadError, MailUnavailableError, MailDeliveryError) as error:
        result = get_notification_delivery_result_for_error(error)
        if isinstance(error, MailDeliveryError):
            details.update(mail_stage=error.stage, smtp_code=error.smtp_code)
        logger.exception("refund_notification", extra={**details, "delivery_result": result})
        return result
    except Exception:
        logger.exception("refund_notification", extra={**details, "delivery_result": "unexpected_error"})
        raise
    else:
        logger.info("refund_notification", extra={**details, "delivery_result": "sent"})
        return "sent"
