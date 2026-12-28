"""Tournament setup, documents, cover and tag routes requiring guild staff."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session

from app.auth.dependencies import require_admin
from app.auth.models import User
from app.core.db.session import get_session
from app.core.files import FileStorage, get_file_storage
from app.tournaments.configuration.services import (
    tournament_documents,
    tournament_cover,
    tournament_administration,
    tournament_tags,
)
from app.tournaments.schemas import PaymentProofUploadUrlRead
from app.tournaments.configuration.schemas.tournaments import (
    PolicyDocumentPublish,
    PolicyDocumentRead,
    policy_document_read,
    DocumentUpdate,
    AdditionalDocumentPublish,
    AdditionalDocumentRead,
    TagInput,
    TagRead,
    StaffTournamentList,
    StaffTournamentRead,
    TournamentCreate,
    StaffTournamentCreate,
    TournamentRead,
    additional_document_read,
    tournament_document_read,
)
from app.tournaments.configuration.services.tournament_administration import (
    create_tournament_configuration,
)
from app.tournaments.configuration.models import TournamentTag
from app.tournaments.schemas import UploadTicketRecord
from app.tournaments.configuration.schemas.tournaments import CoverFileRecord

router = APIRouter(prefix="/api/staff/tournaments")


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


@router.post("/{tournament_id}/tags", response_model=TagRead, status_code=201)
def create_tournament_tag(
    tournament_id: int,
    payload: TagInput,
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
) -> TournamentTag:
    return tournament_tags.save_tournament_tag(
        session, tournament_id, admin, payload.name, payload.eligibility_description
    )


@router.put("/{tournament_id}/tags/{tag_id}", response_model=TagRead)
def update_tournament_tag(
    tournament_id: int,
    tag_id: int,
    payload: TagInput,
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
) -> TournamentTag:
    return tournament_tags.save_tournament_tag(
        session, tournament_id, admin, payload.name, payload.eligibility_description, tag_id
    )


@router.delete("/{tournament_id}/tags/{tag_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_staff_tournament_tag(
    tournament_id: int,
    tag_id: int,
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
) -> Response:
    tournament_tags.delete_tournament_tag(session, tournament_id, tag_id, admin)
    return Response(status_code=204)


@router.post("/{tournament_id}/cover/upload-url", response_model=PaymentProofUploadUrlRead)
def create_tournament_cover_upload_url(
    tournament_id: int,
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
    storage: Annotated[FileStorage, Depends(get_file_storage)],
) -> UploadTicketRecord:
    return tournament_cover.create_tournament_cover_upload(session, storage, tournament_id, admin)


@router.post("/{tournament_id}/cover", status_code=201, response_model=None)
def publish_tournament_cover(
    tournament_id: int,
    payload: PolicyDocumentPublish,
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
    storage: Annotated[FileStorage, Depends(get_file_storage)],
) -> CoverFileRecord:
    return tournament_cover.publish_tournament_cover(
        session, storage, tournament_id, admin, payload.storage_key, payload.original_file_name
    )


@router.delete("/{tournament_id}/cover", status_code=204)
def remove_tournament_cover(
    tournament_id: int,
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
) -> Response:
    tournament_cover.remove_tournament_cover(session, tournament_id, admin)
    return Response(status_code=204)


@router.post("/{tournament_id}/policy-documents/{purpose}/upload-url", response_model=PaymentProofUploadUrlRead)
def create_policy_document_upload_url(
    tournament_id: int,
    purpose: tournament_documents.PolicyPurpose,
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
    storage: Annotated[FileStorage, Depends(get_file_storage)],
) -> UploadTicketRecord:
    return tournament_documents.create_tournament_document_upload(session, storage, tournament_id, purpose, admin)


@router.post("/{tournament_id}/policy-documents/{purpose}", response_model=PolicyDocumentRead, status_code=201)
def publish_policy_document(
    tournament_id: int,
    purpose: tournament_documents.PolicyPurpose,
    payload: PolicyDocumentPublish,
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
    storage: Annotated[FileStorage, Depends(get_file_storage)],
) -> PolicyDocumentRead:
    document = tournament_documents.publish_tournament_document_version(session, storage, tournament_id, purpose, admin, payload.storage_key, payload.original_file_name)
    return policy_document_read(document)


@router.post("/{tournament_id}/documents/upload-url", response_model=PaymentProofUploadUrlRead)
def create_additional_document_upload_url(
    tournament_id: int,
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
    storage: Annotated[FileStorage, Depends(get_file_storage)],
) -> UploadTicketRecord:
    return tournament_documents.create_tournament_document_upload(session, storage, tournament_id, None, admin)


@router.post("/{tournament_id}/documents", response_model=AdditionalDocumentRead, status_code=201)
def publish_additional_document(
    tournament_id: int,
    payload: AdditionalDocumentPublish,
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
    storage: Annotated[FileStorage, Depends(get_file_storage)],
) -> AdditionalDocumentRead:
    document = tournament_documents.publish_tournament_document_version(
        session, storage, tournament_id, None, admin, payload.storage_key,
        payload.original_file_name, title=payload.title,
    )
    return additional_document_read(document)


@router.patch("/{tournament_id}/documents/{document_id}", response_model=None)
def update_tournament_document(
    tournament_id: int, document_id: int, payload: DocumentUpdate,
    admin: Annotated[User, Depends(require_admin)], session: Annotated[Session, Depends(get_session)],
) -> PolicyDocumentRead | AdditionalDocumentRead:
    version = tournament_documents.update_tournament_document(
        session, tournament_id, document_id, admin, title=payload.title, is_public=payload.is_public
    )
    return tournament_document_read(version)


@router.delete("/{tournament_id}/documents/{document_id}", status_code=204)
def remove_tournament_document(
    tournament_id: int, document_id: int, admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
) -> Response:
    tournament_documents.remove_tournament_document(session, tournament_id, document_id, admin)
    return Response(status_code=204)


@router.post("/{tournament_id}/documents/{document_id}/versions", status_code=201, response_model=None)
def replace_tournament_document(
    tournament_id: int, document_id: int, payload: PolicyDocumentPublish,
    admin: Annotated[User, Depends(require_admin)], session: Annotated[Session, Depends(get_session)],
    storage: Annotated[FileStorage, Depends(get_file_storage)],
) -> PolicyDocumentRead | AdditionalDocumentRead:
    version = tournament_documents.publish_tournament_document_version(session, storage, tournament_id, None, admin, payload.storage_key, payload.original_file_name, document_id=document_id)
    return tournament_document_read(version)
