"""Find and retrieve tournament documents that staff made public.

These reads serve anonymous visitors. They query only tournament documents and
their archived files. Registration documents, payment proofs, and parental
consent forms are never part of this module.
"""

from sqlalchemy import exists, func, select
from sqlalchemy.orm import Session, aliased

from app.core.files import FileStorage
from app.core.files.models import ArchivedFile, StoredFile
from app.tournaments.exceptions import RegistrationResourceNotFoundError
from app.tournaments.models import Tournament, TournamentDocument, TournamentDocumentVersion
from app.tournaments.services.tournament_policy_documents import URL_EXPIRY


def _public_documents(*columns):
    """Select columns of each public document's current version.

    A document is listed when it is current and public, and its tournament is
    not internal. Internal tournaments never expose documents here, whoever asks.
    """
    newer = aliased(TournamentDocumentVersion)
    return (
        select(*columns)
        .select_from(TournamentDocumentVersion)
        .join(TournamentDocument, TournamentDocument.id == TournamentDocumentVersion.document_id)
        .join(Tournament, Tournament.id == TournamentDocument.tournament_id)
        .join(ArchivedFile, ArchivedFile.id == TournamentDocumentVersion.archive_id)
        .join(StoredFile, StoredFile.id == ArchivedFile.file_id)
        .where(
            TournamentDocument.is_current.is_(True),
            TournamentDocument.is_public.is_(True),
            Tournament.is_internal.is_(False),
            ~exists().where(newer.document_id == TournamentDocumentVersion.document_id, newer.id > TournamentDocumentVersion.id),
        )
    )


def list_public_documents(session: Session, *, name: str | None, limit: int, offset: int):
    """List public documents, optionally filtered by a title substring."""
    from app.tournaments.schemas import PublicDocumentList, PublicDocumentRead

    def filtered(*columns):
        query = _public_documents(*columns)
        if name is not None:
            escaped = name.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
            query = query.where(TournamentDocument.title.ilike(f"%{escaped}%", escape="\\"))
        return query

    total = session.scalar(filtered(func.count(TournamentDocument.id))) or 0
    rows = session.execute(
        filtered(
            TournamentDocument.id,
            Tournament.id,
            Tournament.name,
            TournamentDocument.title,
            TournamentDocument.purpose,
            StoredFile.original_file_name,
            StoredFile.content_type,
            StoredFile.size_bytes,
        )
        .order_by(Tournament.starts_at, Tournament.id, TournamentDocument.id)
        .limit(limit)
        .offset(offset)
    ).all()
    return PublicDocumentList(
        items=[
            PublicDocumentRead(
                document_id=row[0],
                tournament_id=row[1],
                tournament_name=row[2],
                title=row[3],
                purpose=row[4],
                original_file_name=row[5],
                content_type=row[6],
                size_bytes=row[7],
            )
            for row in rows
        ],
        total=total,
        limit=limit,
        offset=offset,
    )


def create_public_document_download(session: Session, storage: FileStorage, document_id: int) -> dict:
    """Sign a short-lived download for a public document's current version.

    Unknown, private, removed, and internal-tournament documents all return 404.
    """
    row = session.execute(
        _public_documents(StoredFile.storage_key, StoredFile.content_type).where(TournamentDocument.id == document_id)
    ).first()
    if row is None:
        raise RegistrationResourceNotFoundError("Tournament document not found")
    storage_key, content_type = row
    return {
        "download_url": storage.create_presigned_get_url(storage_key, expires_in=URL_EXPIRY),
        "content_type": content_type,
        "expires_in_seconds": URL_EXPIRY,
    }
