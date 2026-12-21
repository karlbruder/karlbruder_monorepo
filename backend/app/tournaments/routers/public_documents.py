"""Tournament document discovery and retrieval for anonymous visitors."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.db.session import get_session
from app.core.files import FileStorage, get_file_storage
from app.tournaments.schemas import PaymentProofDownloadUrlRead, PublicDocumentList
from app.tournaments.services import public_tournament_documents

# No auth dependency on purpose. Guests and signed-in users see the same public set.
router = APIRouter(prefix="/api/tournament-documents")


@router.get("", response_model=PublicDocumentList)
def list_public_tournament_documents(
    session: Annotated[Session, Depends(get_session)],
    name: Annotated[str | None, Query(min_length=1, max_length=200)] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> PublicDocumentList:
    return public_tournament_documents.list_public_documents(session, name=name, limit=limit, offset=offset)


@router.get("/{document_id}/download-url", response_model=PaymentProofDownloadUrlRead)
def get_public_tournament_document_download_url(
    document_id: int,
    session: Annotated[Session, Depends(get_session)],
    storage: Annotated[FileStorage, Depends(get_file_storage)],
):
    return public_tournament_documents.create_public_document_download(session, storage, document_id)
