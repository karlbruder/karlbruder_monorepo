"""Tournament configuration and payment-review routes requiring guild staff."""

from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from sqlalchemy.orm import Session

from app.auth.dependencies import (
    require_admin,
)
from app.auth.models import User
from app.auth.exceptions import AccountEmailReadError
from app.core.db.session import get_session
from app.core.files import FileStorage, get_file_storage
from app.tournaments.offerings.services import tournament_products as tournament_products
from app.tournaments.offerings.schemas import (
    OfferingCapacityRead,
    OfferingCapacityUpdate,
    OfferingInput,
    StaffProductRead,
)
from app.tournaments.payments.services import payment_proof_reviews
from app.tournaments.payments.schemas import (
    PaymentReviewDecisionCreate,
    PaymentReviewDecisionRead,
    RefundCompletionCreate,
    RefundCompletionRead,
    StaffPaymentReviewDetail,
    StaffPaymentReviewQueue,
    StaffRegistrationRefundQueue,
)
from app.tournaments.registrations.services import (
    registration_cancellations,
    registration_upgrades,
    tournament_registrations,
    waitlist,
)
from app.tournaments.registrations.services.registration_summary import (
    read_tournament_registration_summary,
)
from app.tournaments.registrations.schemas import (
    RegistrationSummaryRead,
    StaffAthleteSummaryRead,
    StaffMessageRecipient,
    StaffRegistrationTotals,
    StaffUpgradeRequestQueue,
    StaffWaitlistRead,
    UpgradeExecuteCreate,
    UpgradeExecuteRead,
    WaitlistConfirmationRead,
)
from app.tournaments.configuration.services import tournament_documents
from app.tournaments.configuration.services import tournament_cover
from app.tournaments.registrations.services.messaging_recipients import list_messaging_recipients
from app.tournaments.schemas import PaymentProofDownloadUrlRead, PaymentProofUploadUrlRead
from app.tournaments.configuration.schemas.tournaments import (
    PolicyDocumentPublish,
    PolicyDocumentRead,
    policy_document_read,
    DocumentUpdate,
    AdditionalDocumentPublish,
    AdditionalDocumentRead,
    TagInput,
    TagRead,
    TagSelection,
    StaffTournamentList,
    StaffTournamentRead,
    TournamentCreate,
    StaffTournamentCreate,
    TournamentRead,
    additional_document_read,
)
from app.tournaments.configuration.services import tournament_administration, tournament_tags
from app.tournaments.configuration.services.tournament_administration import (
    create_tournament_configuration,
)
from config import settings

router = APIRouter(prefix="/api/staff/tournaments")


@router.get("/upgrade-requests", response_model=StaffUpgradeRequestQueue)
def list_pending_upgrade_requests(
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
):
    return registration_upgrades.list_pending_requests(session, admin, offset=offset, limit=limit)


@router.post("", response_model=TournamentRead, status_code=status.HTTP_201_CREATED)
def create_tournament(
    payload: StaffTournamentCreate,
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
) -> TournamentRead:
    try:
        return create_tournament_configuration(
            session, payload, admin
        )
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error


@router.get("/payment-reviews", response_model=StaffPaymentReviewQueue)
def list_pending_payment_proofs(
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
    registration_number: Annotated[
        str | None, Query(min_length=1, max_length=50)
    ] = None,
) -> StaffPaymentReviewQueue:
    return payment_proof_reviews.list_pending_payment_proofs(
        session,
        admin,
        limit=limit,
        offset=offset,
        registration_number=registration_number,
    )


@router.get(
    "/payment-reviews/{registration_number}",
    response_model=StaffPaymentReviewDetail,
)
def get_payment_review(
    registration_number: str,
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
    document_id: int | None = None,
) -> StaffPaymentReviewDetail:
    return payment_proof_reviews.read_payment_review(
        session, admin, registration_number, document_id
    )


@router.get(
    "/payment-reviews/{registration_number}/documents/{document_id}/download-url",
    response_model=PaymentProofDownloadUrlRead,
)
def get_payment_review_document_download_url(
    registration_number: str,
    document_id: int,
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
    storage: Annotated[FileStorage, Depends(get_file_storage)],
) -> PaymentProofDownloadUrlRead:
    return payment_proof_reviews.read_payment_review_document(
        session, admin, registration_number, document_id, storage
    )


@router.post(
    "/payment-reviews/{registration_number}/decisions",
    response_model=PaymentReviewDecisionRead,
)
def record_payment_review_decision(
    registration_number: str,
    payload: PaymentReviewDecisionCreate,
    request: Request,
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
) -> PaymentReviewDecisionRead:
    return payment_proof_reviews.record_payment_review_decision(
        session,
        admin,
        registration_number,
        payload,
        accounts=request.app.state.account_email_reader,
        sender=request.app.state.mail_sender,
        application_base_url=(
            str(settings.APP_BASE_URL) if settings.APP_BASE_URL else None
        ),
        from_address=settings.SMTP_FROM,
    )


@router.get("/refunds", response_model=StaffRegistrationRefundQueue)
def list_pending_registration_refunds(
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
    registration_number: Annotated[str | None, Query(min_length=1, max_length=50)] = None,
) -> StaffRegistrationRefundQueue:
    return registration_cancellations.list_pending_registration_refunds(
        session, admin, limit=limit, offset=offset, registration_number=registration_number
    )


@router.post("/{tournament_id}/registrations/{registration_number}/refund/complete")
@router.post("/{tournament_id}/registrations/{registration_number}/refunds/{refund_id}/complete")
def record_registration_refund_completion(
    tournament_id: int,
    registration_number: str,
    payload: RefundCompletionCreate,
    request: Request,
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
    refund_id: int | None = None,
) -> RefundCompletionRead:
    result = registration_cancellations.record_registration_refund_completion(
        session, tournament_id, registration_number, admin, payload.completed_at,
        accounts=request.app.state.account_email_reader,
        sender=request.app.state.mail_sender,
        application_base_url=str(settings.APP_BASE_URL) if settings.APP_BASE_URL else None,
        from_address=settings.SMTP_FROM,
        refund_id=refund_id,
    )
    return RefundCompletionRead(notification_result=result)


@router.get("", response_model=StaffTournamentList)
def list_staff_tournaments(
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> StaffTournamentList:
    return tournament_administration.list_staff_tournaments(
        session, admin, limit=limit, offset=offset
    )


@router.get("/products", response_model=list[StaffProductRead])
def list_product_tournaments(admin: Annotated[User, Depends(require_admin)], session: Annotated[Session, Depends(get_session)]):
    return tournament_products.list_staff_tournament_products(session, admin)


@router.get("/{tournament_id}", response_model=StaffTournamentRead)
def get_staff_tournament(
    tournament_id: int,
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
) -> StaffTournamentRead:
    return tournament_administration.read_staff_tournament(
        session, admin, tournament_id
    )


@router.put("/{tournament_id}", response_model=StaffTournamentRead)
def update_staff_tournament(
    tournament_id: int,
    payload: TournamentCreate,
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
) -> StaffTournamentRead:
    try:
        return tournament_administration.update_tournament(
            session, admin, tournament_id, payload
        )
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error


@router.delete("/{tournament_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_staff_tournament(
    tournament_id: int,
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
) -> None:
    tournament_administration.delete_tournament(session, admin, tournament_id)


@router.get(
    "/{tournament_id}/registrations",
    response_model=list[StaffAthleteSummaryRead],
)
def list_registrations(
    tournament_id: int,
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
):
    return tournament_registrations.list_tournament_registrations_for_staff(session, tournament_id, admin)


@router.get("/{tournament_id}/waitlist", response_model=StaffWaitlistRead)
def get_waitlist(
    tournament_id: int,
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
):
    return waitlist.read_waitlist(session, tournament_id, admin)


@router.post(
    "/{tournament_id}/registrations/{registration_number}/confirm",
    response_model=WaitlistConfirmationRead,
)
def confirm_waitlist_registration(
    tournament_id: int,
    registration_number: str,
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
    discipline_id: int | None = None,
):
    return waitlist.confirm_waitlist_registration(session, tournament_id, registration_number, admin, discipline_id)


@router.post("/{tournament_id}/tags", response_model=TagRead, status_code=201)
def create_tag(
    tournament_id: int,
    payload: TagInput,
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
):
    return tournament_tags.save_tag(
        session, tournament_id, admin, payload.name, payload.eligibility_description
    )


@router.put("/{tournament_id}/tags/{tag_id}", response_model=TagRead)
def update_tag(
    tournament_id: int,
    tag_id: int,
    payload: TagInput,
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
):
    return tournament_tags.save_tag(
        session, tournament_id, admin, payload.name, payload.eligibility_description, tag_id
    )


@router.delete("/{tournament_id}/tags/{tag_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_tag(
    tournament_id: int,
    tag_id: int,
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
):
    tournament_tags.delete_tag(session, tournament_id, tag_id, admin)
    return Response(status_code=204)


@router.get("/{tournament_id}/registrations/{number}/tags", response_model=list[TagRead])
def get_staff_registration_tags(
    tournament_id: int,
    number: str,
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
):
    return tournament_tags.registration_tags(session, tournament_id, number, admin, staff=True)


@router.put("/{tournament_id}/registrations/{number}/tags", response_model=list[TagRead])
def set_staff_registration_tags(
    tournament_id: int,
    number: str,
    payload: TagSelection,
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
):
    return tournament_tags.registration_tags(session, tournament_id, number, admin, payload.tag_ids, staff=True)


@router.post("/{tournament_id}/cover/upload-url", response_model=PaymentProofUploadUrlRead)
def create_cover_upload_url(
    tournament_id: int,
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
    storage: Annotated[FileStorage, Depends(get_file_storage)],
):
    return tournament_cover.create_upload(session, storage, tournament_id, admin)


@router.post("/{tournament_id}/cover", status_code=201)
def publish_tournament_cover(
    tournament_id: int,
    payload: PolicyDocumentPublish,
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
    storage: Annotated[FileStorage, Depends(get_file_storage)],
):
    tournament = tournament_cover.publish(
        session, storage, tournament_id, admin, payload.storage_key, payload.original_file_name
    )
    cover = tournament.cover_archive.file if tournament.cover_archive is not None else None
    return {
        "original_file_name": cover.original_file_name if cover is not None else payload.original_file_name,
        "content_type": cover.content_type if cover is not None else None,
    }


@router.delete("/{tournament_id}/cover", status_code=204)
def remove_tournament_cover(
    tournament_id: int,
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
):
    tournament_cover.remove(session, tournament_id, admin)
    return Response(status_code=204)


@router.post("/{tournament_id}/policy-documents/{purpose}/upload-url", response_model=PaymentProofUploadUrlRead)
def create_policy_upload_url(
    tournament_id: int,
    purpose: tournament_documents.PolicyPurpose,
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
    storage: Annotated[FileStorage, Depends(get_file_storage)],
):
    return tournament_documents.create_upload(session, storage, tournament_id, purpose, admin)


@router.post("/{tournament_id}/policy-documents/{purpose}", response_model=PolicyDocumentRead, status_code=201)
def publish_policy_document(
    tournament_id: int,
    purpose: tournament_documents.PolicyPurpose,
    payload: PolicyDocumentPublish,
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
    storage: Annotated[FileStorage, Depends(get_file_storage)],
):
    document = tournament_documents.publish(session, storage, tournament_id, purpose, admin, payload.storage_key, payload.original_file_name)
    return policy_document_read(document)


@router.post("/{tournament_id}/documents/upload-url", response_model=PaymentProofUploadUrlRead)
def create_additional_document_upload_url(
    tournament_id: int,
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
    storage: Annotated[FileStorage, Depends(get_file_storage)],
):
    return tournament_documents.create_upload(session, storage, tournament_id, None, admin)


@router.post("/{tournament_id}/documents", response_model=AdditionalDocumentRead, status_code=201)
def publish_additional_document(
    tournament_id: int,
    payload: AdditionalDocumentPublish,
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
    storage: Annotated[FileStorage, Depends(get_file_storage)],
):
    document = tournament_documents.publish(
        session, storage, tournament_id, None, admin, payload.storage_key,
        payload.original_file_name, title=payload.title,
    )
    return additional_document_read(document)


@router.get("/{tournament_id}/products", response_model=list[StaffProductRead])
def list_offerings(tournament_id: int, admin: Annotated[User, Depends(require_admin)], session: Annotated[Session, Depends(get_session)]):
    return tournament_products.list_staff_tournament_products(session, admin, tournament_id)


@router.post("/{tournament_id}/products", response_model=list[StaffProductRead])
def add_offerings(tournament_id: int, payload: OfferingInput, admin: Annotated[User, Depends(require_admin)], session: Annotated[Session, Depends(get_session)]):
    return tournament_products.attach_tournament_products(session, admin, tournament_id, payload)


@router.get("/{tournament_id}/registration-totals", response_model=StaffRegistrationTotals)
def registration_totals(tournament_id: int, admin: Annotated[User, Depends(require_admin)], session: Annotated[Session, Depends(get_session)]):
    return tournament_registrations.registration_totals(session, admin, tournament_id)


@router.get("/{tournament_id}/registration-summary", response_model=RegistrationSummaryRead)
def get_registration_summary(tournament_id: int, admin: Annotated[User, Depends(require_admin)], session: Annotated[Session, Depends(get_session)]):
    return read_tournament_registration_summary(session, admin, tournament_id)


@router.patch("/{tournament_id}/products/{offering_id}/capacity", response_model=OfferingCapacityRead)
def update_offering_capacity(tournament_id: int, offering_id: int, payload: OfferingCapacityUpdate, admin: Annotated[User, Depends(require_admin)], session: Annotated[Session, Depends(get_session)]):
    return tournament_products.update_offering_capacity(session, admin, tournament_id, offering_id, payload.consumes_capacity)


@router.post("/{tournament_id}/registrations/{registration_number}/upgrade", response_model=UpgradeExecuteRead)
def upgrade_registration(tournament_id: int, registration_number: str, payload: UpgradeExecuteCreate,
                         admin: Annotated[User, Depends(require_admin)],
                         session: Annotated[Session, Depends(get_session)]):
    return registration_upgrades.execute_upgrade(session, admin, tournament_id, registration_number,
        target_id=payload.target_offering_id, expected_version=payload.expected_version,
        mode=payload.mode, request_id=payload.request_id, requirements_checked=payload.requirements_checked,
        expected_price_amount=payload.expected_price_amount, expected_received=payload.expected_received)


@router.patch("/{tournament_id}/documents/{document_id}")
def update_tournament_document(
    tournament_id: int, document_id: int, payload: DocumentUpdate,
    admin: Annotated[User, Depends(require_admin)], session: Annotated[Session, Depends(get_session)],
):
    version = tournament_documents.update_document(
        session, tournament_id, document_id, admin, title=payload.title, is_public=payload.is_public
    )
    return policy_document_read(version) if version.document.purpose else additional_document_read(version)


@router.delete("/{tournament_id}/documents/{document_id}", status_code=204)
def remove_tournament_document(
    tournament_id: int, document_id: int, admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
):
    tournament_documents.remove(session, tournament_id, document_id, admin)
    return Response(status_code=204)


@router.post("/{tournament_id}/documents/{document_id}/versions", status_code=201)
def replace_tournament_document(
    tournament_id: int, document_id: int, payload: PolicyDocumentPublish,
    admin: Annotated[User, Depends(require_admin)], session: Annotated[Session, Depends(get_session)],
    storage: Annotated[FileStorage, Depends(get_file_storage)],
):
    version = tournament_documents.publish(session, storage, tournament_id, None, admin, payload.storage_key, payload.original_file_name, document_id=document_id)
    return policy_document_read(version) if version.document.purpose else additional_document_read(version)


@router.get("/{tournament_id}/messaging-recipients", response_model=list[StaffMessageRecipient])
def list_message_recipients(
    tournament_id: int,
    request: Request,
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
):
    rows = list_messaging_recipients(session, admin, tournament_id)
    try:
        emails = request.app.state.account_email_reader.read_emails(
            [UUID(row["user_id"]) for row in rows]
        )
    except AccountEmailReadError as error:
        raise HTTPException(status_code=503, detail="Account emails unavailable") from error
    for row in rows:
        row["email"] = emails.get(UUID(row["user_id"]))
    return rows
