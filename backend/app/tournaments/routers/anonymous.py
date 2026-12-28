"""Tournament catalog routes accessible to guests and signed-in users."""

from datetime import date
from typing import Annotated
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from app.auth.dependencies import AuthenticatedUser, get_current_user
from app.auth.models import AnonymousUser, User
from app.core.db.session import get_session
from app.core.files import FileStorage, get_file_storage
from app.tournaments.offerings.schemas import TournamentProductRead
from app.tournaments.configuration.services import tournament_documents
from app.tournaments.schemas import PaymentProofDownloadUrlRead
from app.tournaments.configuration.schemas.tournaments import (
    PolicyDocumentRead,
    policy_document_read,
    AdditionalDocumentRead,
    PublicDocumentList,
    TournamentList,
    TournamentRead,
    additional_document_read,
)
from app.tournaments.registrations.services.registration_acceptances import load_current_policy_versions
from app.tournaments.configuration.services.catalog import (
    list_visible_tournaments,
    build_tournament_read,
    load_visible_tournament,
)
from app.tournaments.offerings.services.tournament_products import list_tournament_products

router = APIRouter(prefix="/api")


@router.get("/tournaments", response_model=TournamentList)
def list_tournaments(
    user: Annotated[User | AnonymousUser, Depends(get_current_user)],
    session: Annotated[Session, Depends(get_session)],
    name: Annotated[str | None, Query(min_length=1, max_length=200)] = None,
    starts_from: date | None = None,
    starts_to: date | None = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> TournamentList:
    if starts_from is not None and starts_to is not None and starts_to < starts_from:
        raise HTTPException(
            status_code=422, detail="starts_to must not precede starts_from"
        )
    return list_visible_tournaments(
        session,
        user,
        name=name,
        starts_from=starts_from,
        starts_to=starts_to,
        limit=limit,
        offset=offset,
    )


@router.get("/tournaments/{tournament_id}", response_model=TournamentRead)
def get_tournament(
    tournament_id: int,
    user: Annotated[User | AnonymousUser, Depends(get_current_user)],
    session: Annotated[Session, Depends(get_session)],
) -> TournamentRead:
    tournament = load_visible_tournament(session, tournament_id, user)
    versions = load_current_policy_versions(
        session, [tournament_id], public_only=isinstance(user, AnonymousUser)
    )[tournament_id]
    return build_tournament_read(tournament, versions)


@router.get("/tournaments/{tournament_id}/products", response_model=list[TournamentProductRead])
def get_tournament_products(
    tournament_id: int,
    user: Annotated[User | AnonymousUser, Depends(get_current_user)],
    session: Annotated[Session, Depends(get_session)],
) -> list[TournamentProductRead]:
    products = list_tournament_products(session, tournament_id, user)
    if products is None:
        raise HTTPException(status_code=404, detail="Tournament not found")
    return products


@router.get("/tournaments/{tournament_id}/policy-documents", response_model=dict[str, PolicyDocumentRead])
def get_current_policy_documents(
    tournament_id: int,
    user: Annotated[User | AnonymousUser, Depends(get_current_user)],
    session: Annotated[Session, Depends(get_session)],
):
    return {purpose: policy_document_read(document) for purpose, document in tournament_documents.list_current_policy_documents(session, tournament_id, user).items()}


@router.get("/tournaments/{tournament_id}/policy-documents/{purpose}/{document_id}/download-url", response_model=PaymentProofDownloadUrlRead)
def get_policy_document_download_url(
    tournament_id: int,
    purpose: tournament_documents.PolicyPurpose,
    document_id: int,
    user: Annotated[User | AnonymousUser, Depends(get_current_user)],
    session: Annotated[Session, Depends(get_session)],
    storage: Annotated[FileStorage, Depends(get_file_storage)],
):
    return tournament_documents.create_tournament_document_download(session, storage, tournament_id, purpose, document_id, user)


@router.get("/tournaments/{tournament_id}/documents", response_model=list[AdditionalDocumentRead])
def get_additional_documents(
    tournament_id: int,
    user: AuthenticatedUser,
    session: Annotated[Session, Depends(get_session)],
):
    return [
        additional_document_read(document)
        for document in tournament_documents.list_additional_documents(session, tournament_id, user)
    ]


@router.get("/tournaments/{tournament_id}/documents/{version_id}/download-url", response_model=PaymentProofDownloadUrlRead)
def get_additional_document_download_url(
    tournament_id: int,
    version_id: int,
    user: AuthenticatedUser,
    session: Annotated[Session, Depends(get_session)],
    storage: Annotated[FileStorage, Depends(get_file_storage)],
):
    return tournament_documents.create_tournament_document_download(session, storage, tournament_id, None, version_id, user)


@router.get("/tournament-documents", response_model=PublicDocumentList)
def list_public_tournament_documents(
    session: Annotated[Session, Depends(get_session)],
    name: Annotated[str | None, Query(min_length=1, max_length=200)] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> PublicDocumentList:
    return tournament_documents.list_public_documents(session, name=name, limit=limit, offset=offset)


@router.get("/tournament-documents/{document_id}/download-url", response_model=PaymentProofDownloadUrlRead)
def get_public_tournament_document_download_url(
    document_id: int,
    session: Annotated[Session, Depends(get_session)],
    storage: Annotated[FileStorage, Depends(get_file_storage)],
):
    return tournament_documents.create_public_document_download(session, storage, document_id)
