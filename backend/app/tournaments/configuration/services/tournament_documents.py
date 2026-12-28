"""Manage tournament policies, additional documents and their public visibility."""

from typing import Any, Literal, cast
from uuid import uuid4

import structlog
from sqlalchemy import Select, exists, select
from sqlalchemy.orm import Session, aliased, selectinload

from app.core.db.crud import create_object, list_objects, list_objects_paginated, retrieve_object, update_object
from app.auth.exceptions import AdminAccessRequiredException, InvalidCredentialsException
from app.auth.models import AnonymousUser, User
from app.auth.supabase.roles import get_application_role
from app.core.files import FileStorage
from app.core.files.archiving import archive_file
from app.core.files.models import ArchivedFile, StoredFile
from app.tournaments.exceptions import (
    RegistrationDocumentInvalidError,
    RegistrationDocumentTooLargeError,
    RegistrationDocumentTypeNotAllowedError,
    RegistrationResourceNotFoundError,
    UploadDisallowedTypeError,
    UploadEmptyError,
    UploadTooLargeError,
)
from app.tournaments.models import Tournament
from app.tournaments.configuration.models import TournamentDocument, TournamentDocumentVersion
from app.tournaments.configuration.schemas.tournaments import PublicDocumentList, PublicDocumentRead
from app.tournaments.registrations.services.registration_documents import (
    delete_storage_object_quietly,
)
from app.tournaments.services.document_uploads import (
    MAX_REGISTRATION_DOCUMENT_BYTES,
    validate_stored_object_size_and_type,
)
from app.tournaments.configuration.services.catalog import load_visible_tournament
from app.tournaments.schemas import SignedDownloadRecord, UploadTicketRecord

PolicyPurpose = Literal["rules", "cancellation_policy"]
URL_EXPIRY = 900
logger = structlog.get_logger()


def _require_admin(user: User) -> None:
    if get_application_role(user) != "admin":
        raise AdminAccessRequiredException()


def _build_staged_document_prefix(tournament_id: int, purpose: PolicyPurpose | None, user: User) -> str:
    document_path = f"policy/{purpose}" if purpose else "documents"
    return f"tournaments/{tournament_id}/staging/{user.id}/{document_path}/"


def create_tournament_document_upload(session: Session, storage: FileStorage, tournament_id: int, purpose: PolicyPurpose | None, user: User) -> UploadTicketRecord:
    _require_admin(user)
    load_visible_tournament(session, tournament_id, user)
    key = _build_staged_document_prefix(tournament_id, purpose, user) + str(uuid4())
    content_type = "application/octet-stream"
    return {"storage_key": key, "upload_url": storage.create_presigned_put_url(key, content_type=content_type, expires_in=URL_EXPIRY), "expires_in_seconds": URL_EXPIRY, "required_headers": {"Content-Type": content_type}}


def publish_tournament_document_version(
    session: Session,
    storage: FileStorage,
    tournament_id: int,
    purpose: PolicyPurpose | None,
    user: User,
    key: str,
    filename: str,
    *,
    title: str | None = None,
    document_id: int | None = None,
) -> TournamentDocumentVersion:
    _require_admin(user)
    load_visible_tournament(session, tournament_id, user, lock=True)
    document = None
    if document_id is not None:
        document = _load_tournament_document(session, tournament_id, document_id)
        if not document.is_current:
            raise RegistrationResourceNotFoundError("Tournament document not found")
        # The column only stores policy purposes or nothing.
        purpose = cast(PolicyPurpose | None, document.purpose)
        title = document.title
    elif purpose is None:
        title = (title or "").strip()
        if not title or len(title) > 200:
            raise RegistrationDocumentInvalidError("Invalid document title")
    else:
        title = "Rules" if purpose == "rules" else "Cancellation policy"
    prefix = _build_staged_document_prefix(tournament_id, purpose, user)
    if not key.startswith(prefix) or "/" in key[len(prefix):] or not key[len(prefix):]:
        raise RegistrationDocumentInvalidError("Invalid document storage key")
    archive_key = None
    commit_started = False
    try:
        size, _ = storage.head_object(key)
        if size < 1:
            raise UploadEmptyError()
        if size > MAX_REGISTRATION_DOCUMENT_BYTES:
            raise UploadTooLargeError()
        payload = storage.read_object_bytes(key, start=0, end=MAX_REGISTRATION_DOCUMENT_BYTES)
        content_type = validate_stored_object_size_and_type(len(payload), payload[:16])
        archive = archive_file(storage, body=payload, original_file_name=filename, content_type=content_type)
        archive_key = archive.file.storage_key
        if document is None and purpose is not None:
            document = list_objects(
                session,
                TournamentDocument,
                TournamentDocument.tournament_id == tournament_id,
                TournamentDocument.purpose == purpose,
            ).one_or_none()
        if document is None:
            document = TournamentDocument(
                tournament_id=tournament_id,
                purpose=purpose,
                title=title,
            )
        document.is_current = True
        version = create_object(session, TournamentDocumentVersion(document=document, archive=archive))
        commit_started = True
        session.commit()
    except UploadEmptyError as error:
        session.rollback()
        raise RegistrationDocumentInvalidError("Document file is empty") from error
    except UploadTooLargeError as error:
        session.rollback()
        raise RegistrationDocumentTooLargeError("Document file is too large") from error
    except UploadDisallowedTypeError as error:
        session.rollback()
        raise RegistrationDocumentTypeNotAllowedError("Document file type is not allowed") from error
    except Exception:
        session.rollback()
        if archive_key:
            # An interrupted commit can already have made this archive reachable.
            if commit_started:
                logger.warning("policy_archive_retained_after_commit_error", archive_key=archive_key)
            else:
                delete_storage_object_quietly(storage, archive_key)
        raise
    finally:
        delete_storage_object_quietly(storage, key)
    return version


def _load_tournament_document(session: Session, tournament_id: int, document_id: int) -> TournamentDocument:
    return retrieve_object(
        session, TournamentDocument,
        TournamentDocument.tournament_id == tournament_id, TournamentDocument.id == document_id,
        missing=RegistrationResourceNotFoundError("Tournament document not found"),
    )


def update_tournament_document(
    session: Session,
    tournament_id: int,
    document_id: int,
    user: User,
    *,
    title: str | None = None,
    is_public: bool | None = None,
) -> TournamentDocumentVersion | None:
    """Change a current document's title, public visibility, or both.

    Both changes commit together. Invalid input changes neither.
    """
    _require_admin(user)
    load_visible_tournament(session, tournament_id, user, lock=True)
    document = _load_tournament_document(session, tournament_id, document_id)
    if not document.is_current:
        raise RegistrationResourceNotFoundError("Tournament document not found")
    changes: dict[str, object] = {}
    if title is not None:
        title = title.strip()
        if not title or len(title) > 200:
            raise RegistrationDocumentInvalidError("Invalid document title")
        changes["title"] = title
    if is_public is not None:
        changes["is_public"] = is_public
    update_object(session, document, changes)
    session.commit()
    return document.current_version


def remove_tournament_document(session: Session, tournament_id: int, document_id: int, user: User) -> None:
    _require_admin(user)
    load_visible_tournament(session, tournament_id, user, lock=True)
    document = _load_tournament_document(session, tournament_id, document_id)
    document.is_current = False
    # Removal retracts the document. Republishing needs a new staff choice.
    document.is_public = False
    session.commit()


def list_current_policy_documents(session: Session, tournament_id: int, user: User | AnonymousUser) -> dict[str | None, TournamentDocumentVersion]:
    versions = _list_current_document_versions(session, tournament_id, user, additional=False)
    return {version.document.purpose: version for version in versions}


def list_additional_documents(
    session: Session, tournament_id: int, user: User
) -> list[TournamentDocumentVersion]:
    return _list_current_document_versions(session, tournament_id, user, additional=True)


def _list_current_document_versions(
    session: Session, tournament_id: int, user: User | AnonymousUser, *, additional: bool,
) -> list[TournamentDocumentVersion]:
    if additional and isinstance(user, AnonymousUser):
        raise InvalidCredentialsException()
    load_visible_tournament(session, tournament_id, user)
    purpose = TournamentDocument.purpose
    query = select(TournamentDocument).where(
        TournamentDocument.tournament_id == tournament_id,
        TournamentDocument.is_current.is_(True),
        purpose.is_(None) if additional else purpose.is_not(None),
    )
    if isinstance(user, AnonymousUser):
        # Guests only see documents staff chose to make public.
        query = query.where(TournamentDocument.is_public.is_(True))
    documents = session.scalars(
        query.order_by(TournamentDocument.id)
        .options(selectinload(TournamentDocument.versions).joinedload(TournamentDocumentVersion.archive).joinedload(ArchivedFile.file))
        .execution_options(populate_existing=True)
    ).all()
    return [version for document in documents if (version := document.current_version) is not None]


def _select_public_document_versions(*columns: Any) -> Select:
    """Only the latest version of a public document in a non-internal event is public."""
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
            ~exists().where(
                newer.document_id == TournamentDocumentVersion.document_id,
                newer.id > TournamentDocumentVersion.id,
            ),
        )
    )


def _create_signed_download(storage: FileStorage, storage_key: str, content_type: str) -> SignedDownloadRecord:
    return {
        "download_url": storage.create_presigned_get_url(storage_key, expires_in=URL_EXPIRY),
        "content_type": content_type,
        "expires_in_seconds": URL_EXPIRY,
    }


def create_tournament_document_download(
    session: Session,
    storage: FileStorage,
    tournament_id: int,
    purpose: PolicyPurpose | None,
    document_id: int,
    user: User | AnonymousUser,
) -> SignedDownloadRecord:
    if purpose is None and isinstance(user, AnonymousUser):
        raise InvalidCredentialsException()
    load_visible_tournament(session, tournament_id, user)
    if isinstance(user, AnonymousUser):
        query = _select_public_document_versions(TournamentDocumentVersion)
    else:
        # Participants can revisit the versions presented at registration.
        query = select(TournamentDocumentVersion).join(TournamentDocument)
    version = session.scalar(query.where(
        TournamentDocument.tournament_id == tournament_id,
        TournamentDocument.purpose == purpose,
        TournamentDocumentVersion.id == document_id,
    ))
    if version is None:
        raise RegistrationResourceNotFoundError("Tournament document not found")
    file = version.archive.file
    return _create_signed_download(storage, file.storage_key, file.content_type)


def list_public_documents(session: Session, *, name: str | None, limit: int, offset: int) -> PublicDocumentList:
    """List public documents, optionally filtered by a title substring."""

    def apply_title_filter(*columns: Any) -> Select:
        query = _select_public_document_versions(*columns)
        if name is not None:
            escaped = name.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
            query = query.where(TournamentDocument.title.ilike(f"%{escaped}%", escape="\\"))
        return query

    total, result = list_objects_paginated(
        session,
        apply_title_filter(
            TournamentDocument.id.label("document_id"),
            Tournament.id.label("tournament_id"),
            Tournament.name.label("tournament_name"),
            TournamentDocument.title,
            TournamentDocument.purpose,
            StoredFile.original_file_name,
            StoredFile.content_type,
            StoredFile.size_bytes,
        )
        .order_by(Tournament.starts_at, Tournament.id, TournamentDocument.id),
        limit=limit,
        offset=offset,
    )
    rows = result.mappings().all()
    return PublicDocumentList(
        items=[PublicDocumentRead.model_validate(row) for row in rows],
        total=total,
        limit=limit,
        offset=offset,
    )


def create_public_document_download(session: Session, storage: FileStorage, document_id: int) -> SignedDownloadRecord:
    """Sign a short-lived download for a public document's current version.

    Unknown, private, removed, and internal-tournament documents all return 404.
    """
    row = session.execute(
        _select_public_document_versions(StoredFile.storage_key, StoredFile.content_type).where(TournamentDocument.id == document_id)
    ).first()
    if row is None:
        raise RegistrationResourceNotFoundError("Tournament document not found")
    return _create_signed_download(storage, row.storage_key, row.content_type)
