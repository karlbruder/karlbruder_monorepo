"""Owner payment instructions and payment proof uploads for a tournament registration."""

from sqlalchemy import func, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, joinedload

from app.core.files import FileStorage, FileStorageError
from app.tournaments.exceptions import (
    RegistrationConflictError,
    RegistrationDocumentInvalidError,
    RegistrationResourceNotFoundError,
    TournamentError,
)
from app.auth.models import User
from app.core.files.models import StoredFile
from app.karlmart.payments.models import Payment
from app.karlmart.orders.models import OrderItem
from app.tournaments.models import Tournament
from app.tournaments.payments.models import PaymentProofReview, TournamentPaymentSettings
from app.tournaments.registrations.models import TournamentRegistration, TournamentRegistrationDocument
from app.tournaments.registrations.services.registration_documents import (
    create_payment_proof_download_url,
    create_payment_proof_upload_url,
    delete_storage_object_quietly,
    inspect_staged_payment_proof_upload,
    promote_staged_payment_proof_to_registration,
    validate_staged_payment_proof_storage_key,
)
from app.tournaments.configuration.services.catalog import load_visible_tournament
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from app.tournaments.payments.schemas import RegistrationPaymentInstructions

_PAYMENT_PROOF_UPLOAD_STATUSES = frozenset({"awaiting_payment", "awaiting_payment_confirmation"})


def load_owner_tournament_registration(
    session: Session,
    tournament_id: int,
    registration_number: str,
    user: User,
) -> TournamentRegistration:
    load_visible_tournament(session, tournament_id, user)
    tournament_registration = session.scalar(
        select(TournamentRegistration).where(
            TournamentRegistration.tournament_id == tournament_id,
            TournamentRegistration.registration_number == registration_number,
        )
    )
    if tournament_registration is None or tournament_registration.user_id != user.id:
        raise RegistrationResourceNotFoundError("Registration not found")
    return tournament_registration


def create_registration_payment_proof_upload_url(
    session: Session,
    tournament_id: int,
    registration_number: str,
    user: User,
    file_storage: FileStorage,
    original_file_name: str = "",
) -> tuple[str, str, int, dict[str, str]]:
    tournament_registration = load_owner_tournament_registration(
        session, tournament_id, registration_number, user
    )
    if tournament_registration.registration_status not in _PAYMENT_PROOF_UPLOAD_STATUSES | {"confirmed", "waitlist"}:
        raise RegistrationConflictError("Payment proof cannot be submitted for this registration status")
    return create_payment_proof_upload_url(
        file_storage, tournament_id, user, original_file_name=original_file_name
    )


def submit_registration_payment_proof(
    session: Session,
    tournament_id: int,
    registration_number: str,
    user: User,
    *,
    storage_key: str,
    original_file_name: str,
    file_storage: FileStorage,
) -> TournamentRegistration:
    load_visible_tournament(session, tournament_id, user)
    tournament_registration = session.scalar(
        select(TournamentRegistration)
        .where(
            TournamentRegistration.tournament_id == tournament_id,
            TournamentRegistration.registration_number == registration_number,
        )
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    if tournament_registration is None or tournament_registration.user_id != user.id:
        raise RegistrationResourceNotFoundError("Registration not found")
    if tournament_registration.registration_status not in _PAYMENT_PROOF_UPLOAD_STATUSES | {"confirmed", "waitlist"}:
        raise RegistrationConflictError("Payment proof cannot be submitted for this registration status")
    normalized_file_name = original_file_name.strip()
    if not normalized_file_name:
        raise RegistrationDocumentInvalidError(
            "Payment proof original file name is required"
        )

    validate_staged_payment_proof_storage_key(storage_key, tournament_id, user.id)
    inspect_staged_payment_proof_upload(file_storage, storage_key)

    final_storage_key: str | None = None
    try:
        final_storage_key, content_type, size_bytes = (
            promote_staged_payment_proof_to_registration(
                file_storage,
                staged_storage_key=storage_key,
                tournament_id=tournament_id,
                registration_id=tournament_registration.id,
            )
        )
        session.add(
            TournamentRegistrationDocument(
                registration_id=tournament_registration.id,
                document_type="payment_proof",
                file=StoredFile(
                    storage_key=final_storage_key,
                    original_file_name=normalized_file_name,
                    content_type=content_type,
                    size_bytes=size_bytes,
                ),
            )
        )
        if tournament_registration.registration_status == "awaiting_payment":
            tournament_registration.registration_status = "awaiting_payment_confirmation"
        session.commit()
    except (FileStorageError, TournamentError, SQLAlchemyError):
        session.rollback()
        if final_storage_key is not None:
            delete_storage_object_quietly(file_storage, final_storage_key)
        raise

    session.refresh(tournament_registration)
    return tournament_registration


def read_registration_payment_proof_download(
    session: Session,
    tournament_id: int,
    registration_number: str,
    user: User,
    file_storage: FileStorage,
    document_id: int | None = None,
) -> tuple[str, str, int]:
    tournament_registration = load_owner_tournament_registration(
        session, tournament_id, registration_number, user
    )
    query = (
        select(TournamentRegistrationDocument)
        .options(joinedload(TournamentRegistrationDocument.file))
        .where(
            TournamentRegistrationDocument.registration_id
            == tournament_registration.id,
            TournamentRegistrationDocument.document_type == "payment_proof",
        )
    )
    if document_id is not None:
        query = query.where(TournamentRegistrationDocument.id == document_id)
    latest_proof_row = session.scalar(query.order_by(TournamentRegistrationDocument.id.desc()).limit(1))
    if latest_proof_row is None:
        raise RegistrationResourceNotFoundError("Payment proof not found")
    return create_payment_proof_download_url(
        file_storage, latest_proof_row.file.storage_key
    )


def read_registration_payment_instructions(
    session: Session,
    tournament_id: int,
    registration_number: str,
    user: User,
) -> "RegistrationPaymentInstructions":
    """Return payment instructions for the tournament registration owner only."""

    from app.tournaments.payments.schemas import (
        PixPaymentOptionRead,
        RegistrationPaymentInstructions,
        RegistrationPaymentOptions,
        RegistrationPaymentProofSummary,
        CurrentPaymentProofReview,
        RegistrationPaymentProofHistory,
    )

    load_visible_tournament(session, tournament_id, user)
    tournament_registration = session.scalar(
        select(TournamentRegistration).where(
            TournamentRegistration.tournament_id == tournament_id,
            TournamentRegistration.registration_number == registration_number,
        )
    )
    if tournament_registration is None or tournament_registration.user_id != user.id:
        raise RegistrationResourceNotFoundError("Registration not found")
    payment_configuration = session.execute(
        select(
            Tournament.payment_due_at,
            TournamentPaymentSettings.pix_key,
        )
        .outerjoin(
            TournamentPaymentSettings,
            TournamentPaymentSettings.tournament_id == Tournament.id,
        )
        .where(Tournament.id == tournament_id)
    ).one_or_none()
    if payment_configuration is None:
        raise RegistrationResourceNotFoundError("Tournament not found")
    rows = session.execute(
        select(TournamentRegistrationDocument, PaymentProofReview)
        .outerjoin(PaymentProofReview, PaymentProofReview.document_id == TournamentRegistrationDocument.id)
        .options(joinedload(TournamentRegistrationDocument.file))
        .where(TournamentRegistrationDocument.registration_id == tournament_registration.id,
               TournamentRegistrationDocument.document_type == "payment_proof")
        .order_by(TournamentRegistrationDocument.id.desc())
    ).all()
    history = [RegistrationPaymentProofHistory(
        id=doc.id,
        original_file_name=doc.file.original_file_name, content_type=doc.file.content_type,
        size_bytes=doc.file.size_bytes, submitted_at=doc.submitted_at,
        review=CurrentPaymentProofReview(document_id=review.document_id, decision=review.decision,
                rejection_reason=review.rejection_reason, reviewed_at=review.reviewed_at) if review else None,
    ) for doc, review in rows]
    latest_proof_row = session.scalar(
        select(TournamentRegistrationDocument)
        .options(joinedload(TournamentRegistrationDocument.file))
        .where(
            TournamentRegistrationDocument.registration_id
            == tournament_registration.id,
            TournamentRegistrationDocument.document_type == "payment_proof",
        )
        .order_by(TournamentRegistrationDocument.id.desc())
        .limit(1)
    )
    latest_payment_proof = None
    if latest_proof_row is not None:
        latest_payment_proof = RegistrationPaymentProofSummary(
            original_file_name=latest_proof_row.file.original_file_name,
            content_type=latest_proof_row.file.content_type,
            size_bytes=latest_proof_row.file.size_bytes,
            submitted_at=latest_proof_row.submitted_at,
        )
    review = None
    if latest_proof_row is not None:
        review = session.scalar(
            select(PaymentProofReview)
            .where(PaymentProofReview.document_id == latest_proof_row.id)
            .order_by(PaymentProofReview.id.desc())
            .limit(1)
        )
    amount_received = session.scalar(
        select(func.sum(Payment.amount_received))
        .join(OrderItem, OrderItem.order_id == Payment.order_id)
        .where(OrderItem.id == tournament_registration.order_item_id)
    )
    return RegistrationPaymentInstructions(
        registration_number=tournament_registration.registration_number,
        registration_fee_amount=session.scalar(
            select(OrderItem.unit_amount).where(OrderItem.id == tournament_registration.order_item_id)
        ),
        amount_received=amount_received,
        payment_due_at=payment_configuration.payment_due_at,
        payment_options=RegistrationPaymentOptions(
            pix=PixPaymentOptionRead(pix_key=payment_configuration.pix_key),
        ),
        latest_payment_proof=latest_payment_proof,
        proof_history=history,
        current_review=(
            CurrentPaymentProofReview(
                document_id=review.document_id,
                decision=review.decision,
                rejection_reason=review.rejection_reason,
                reviewed_at=review.reviewed_at,
            )
            if review
            else None
        ),
    )
