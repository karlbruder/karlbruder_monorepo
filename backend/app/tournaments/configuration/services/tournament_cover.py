"""Store the tournament cover as a dedicated archived image."""

from uuid import uuid4

import structlog
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.db.crud import create_object
from app.auth.exceptions import AdminAccessRequiredException
from app.auth.models import AnonymousUser, User
from app.auth.supabase.roles import get_application_role
from app.core.files import FileStorage
from app.core.files.archiving import archive_file
from app.core.files.models import ArchivedFile
from app.tournaments.exceptions import (
    RegistrationDocumentInvalidError,
    RegistrationDocumentTooLargeError,
    RegistrationDocumentTypeNotAllowedError,
    UploadDisallowedTypeError,
    UploadEmptyError,
    UploadTooLargeError,
)
from app.tournaments.models import Tournament
from app.tournaments.registrations.services.registration_documents import (
    delete_storage_object_quietly,
)
from app.tournaments.services.document_uploads import (
    MAX_REGISTRATION_DOCUMENT_BYTES,
    validate_stored_object_size_and_type,
)
from app.tournaments.configuration.services.catalog import load_visible_tournament
from app.tournaments.schemas import UploadTicketRecord
from app.tournaments.configuration.schemas.tournaments import CoverFileRecord

COVER_CONTENT_TYPES = ("image/png", "image/jpeg")
URL_EXPIRY = 900
logger = structlog.get_logger()


def _require_admin(user: User) -> None:
    if get_application_role(user) != "admin":
        raise AdminAccessRequiredException()


def _build_staged_cover_prefix(tournament_id: int, user: User) -> str:
    return f"tournaments/{tournament_id}/staging/{user.id}/cover/"


def create_tournament_cover_upload(session: Session, storage: FileStorage, tournament_id: int, user: User) -> UploadTicketRecord:
    _require_admin(user)
    load_visible_tournament(session, tournament_id, user)
    key = _build_staged_cover_prefix(tournament_id, user) + str(uuid4())
    content_type = "application/octet-stream"
    return {
        "storage_key": key,
        "upload_url": storage.create_presigned_put_url(key, content_type=content_type, expires_in=URL_EXPIRY),
        "expires_in_seconds": URL_EXPIRY,
        "required_headers": {"Content-Type": content_type},
    }


def publish_tournament_cover(
    session: Session,
    storage: FileStorage,
    tournament_id: int,
    user: User,
    key: str,
    filename: str,
) -> CoverFileRecord:
    _require_admin(user)
    tournament = load_visible_tournament(session, tournament_id, user, lock=True)
    prefix = _build_staged_cover_prefix(tournament_id, user)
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
        if content_type not in COVER_CONTENT_TYPES:
            raise UploadDisallowedTypeError()
        archive = archive_file(storage, body=payload, original_file_name=filename, content_type=content_type)
        archive_key = archive.file.storage_key
        create_object(session, archive)
        tournament.cover_archive_id = archive.id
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
            if commit_started:
                logger.warning("cover_archive_retained_after_commit_error", archive_key=archive_key)
            else:
                delete_storage_object_quietly(storage, archive_key)
        raise
    finally:
        delete_storage_object_quietly(storage, key)
    published = session.scalars(
        select(Tournament)
        .where(Tournament.id == tournament_id)
        .options(joinedload(Tournament.cover_archive).joinedload(ArchivedFile.file))
    ).one()
    cover = published.cover_archive.file if published.cover_archive is not None else None
    return {
        "original_file_name": cover.original_file_name if cover is not None else filename,
        "content_type": cover.content_type if cover is not None else None,
    }


def remove_tournament_cover(session: Session, tournament_id: int, user: User) -> None:
    _require_admin(user)
    tournament = load_visible_tournament(session, tournament_id, user, lock=True)
    tournament.cover_archive_id = None
    session.commit()


def load_current_tournament_cover(session: Session, tournament_id: int, user: User | AnonymousUser) -> ArchivedFile | None:
    tournament = load_visible_tournament(session, tournament_id, user)
    if tournament.cover_archive_id is None:
        return None
    return session.scalar(
        select(ArchivedFile)
        .where(ArchivedFile.id == tournament.cover_archive_id)
        .options(joinedload(ArchivedFile.file))
    )


def create_tournament_cover_download_url(
    session: Session,
    storage: FileStorage,
    tournament_id: int,
    user: User | AnonymousUser,
) -> str | None:
    archive = load_current_tournament_cover(session, tournament_id, user)
    if archive is None or archive.file.content_type not in COVER_CONTENT_TYPES:
        return None
    return storage.create_presigned_get_url(archive.file.storage_key, expires_in=URL_EXPIRY)
