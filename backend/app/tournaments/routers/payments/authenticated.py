"""Registration payment and proof routes requiring a signed-in account."""

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.auth.dependencies import AuthenticatedUser, require_authenticated_user
from app.core.db.session import get_session
from app.core.files import FileStorage, get_file_storage
from app.tournaments.payments.schemas import (
    PaymentProofSubmitCreate,
    PaymentProofUploadUrlCreate,
    RegistrationPaymentInstructions,
    RegistrationRefundCollectionRead,
    RegistrationRefundObligationRead,
)
from app.tournaments.schemas import PaymentProofDownloadUrlRead, PaymentProofUploadUrlRead
from app.tournaments.registrations.schemas import RegistrationRead
from app.tournaments.payments.services.registration_payments import (
    create_registration_payment_proof_upload_url,
    read_registration_payment_instructions,
    read_registration_payment_proof_download,
    submit_registration_payment_proof,
)
from app.tournaments.registrations.services import registration_cancellations
from app.tournaments.registrations.services.tournament_registrations import (
    build_tournament_registration_read,
)

router = APIRouter(
    prefix="/api", dependencies=[Depends(require_authenticated_user)]
)


@router.get("/tournaments/{tournament_id}/registrations/{registration_number}/refunds")
def get_registration_refunds(
    tournament_id: int, registration_number: str, user: AuthenticatedUser,
    session: Annotated[Session, Depends(get_session)],
) -> RegistrationRefundCollectionRead:
    refunds = registration_cancellations.read_registration_refunds(session, tournament_id, registration_number, user)
    return RegistrationRefundCollectionRead(
        refund_status=("awaiting_refund" if any(r.refund_status == "awaiting_refund" for r in refunds)
                       else "completed" if refunds else None),
        obligations=[RegistrationRefundObligationRead.model_validate(item, from_attributes=True) for item in refunds],
    )


@router.get(
    "/tournaments/{tournament_id}/registrations/{registration_number}/payment",
    response_model=RegistrationPaymentInstructions,
)
def get_registration_payment_instructions(
    tournament_id: int,
    registration_number: str,
    user: AuthenticatedUser,
    session: Annotated[Session, Depends(get_session)],
) -> RegistrationPaymentInstructions:
    return read_registration_payment_instructions(
        session,
        tournament_id,
        registration_number,
        user,
    )


@router.post(
    "/tournaments/{tournament_id}/registrations/{registration_number}/payment-proof/upload-url",
    response_model=PaymentProofUploadUrlRead,
)
def create_payment_proof_upload_url_for_registration(
    tournament_id: int,
    registration_number: str,
    user: AuthenticatedUser,
    session: Annotated[Session, Depends(get_session)],
    file_storage: Annotated[FileStorage, Depends(get_file_storage)],
    payload: PaymentProofUploadUrlCreate = PaymentProofUploadUrlCreate(),
) -> PaymentProofUploadUrlRead:
    storage_key, upload_url, expires_in_seconds, required_headers = (
        create_registration_payment_proof_upload_url(
            session,
            tournament_id,
            registration_number,
            user,
            file_storage,
            payload.original_file_name,
        )
    )
    return PaymentProofUploadUrlRead(
        storage_key=storage_key,
        upload_url=upload_url,
        expires_in_seconds=expires_in_seconds,
        required_headers=required_headers,
    )


@router.post(
    "/tournaments/{tournament_id}/registrations/{registration_number}/payment-proof",
    response_model=RegistrationRead,
)
def submit_payment_proof(
    tournament_id: int,
    registration_number: str,
    payload: PaymentProofSubmitCreate,
    user: AuthenticatedUser,
    session: Annotated[Session, Depends(get_session)],
    file_storage: Annotated[FileStorage, Depends(get_file_storage)],
) -> RegistrationRead:
    tournament_registration = submit_registration_payment_proof(
        session,
        tournament_id,
        registration_number,
        user,
        storage_key=payload.storage_key,
        original_file_name=payload.original_file_name,
        file_storage=file_storage,
    )
    return build_tournament_registration_read(tournament_registration)


@router.get(
    "/tournaments/{tournament_id}/registrations/{registration_number}/payment-proof",
    response_model=PaymentProofDownloadUrlRead,
)
def get_payment_proof_download_url(
    tournament_id: int,
    registration_number: str,
    user: AuthenticatedUser,
    session: Annotated[Session, Depends(get_session)],
    file_storage: Annotated[FileStorage, Depends(get_file_storage)],
    document_id: int | None = None,
) -> PaymentProofDownloadUrlRead:
    download_url, content_type, expires_in_seconds = (
        read_registration_payment_proof_download(
            session,
            tournament_id,
            registration_number,
            user,
            file_storage,
            document_id,
        )
    )
    return PaymentProofDownloadUrlRead(
        download_url=download_url,
        content_type=content_type,
        expires_in_seconds=expires_in_seconds,
    )
