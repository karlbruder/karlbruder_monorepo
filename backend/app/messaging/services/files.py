"""Validate uploaded media and control access to the announcement file namespace."""

import logging
import hashlib
import re
import unicodedata
from collections import defaultdict
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from io import BytesIO
from pathlib import PurePosixPath
from uuid import uuid4

from PIL import Image, UnidentifiedImageError
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.db.crud import create_object, delete_object
from app.auth.exceptions import AdminAccessRequiredException
from app.auth.models import User
from app.auth.supabase.roles import get_application_role
from app.core.files import FileStorage, FileStorageError, get_file_storage
from app.core.files.content_types import detect_file_content_type
from app.core.files.models import StoredFile
from app.core.mail import MailFile
from app.messaging.exceptions import (
    MessagingFileInvalidError,
    MessagingFileNotFoundError,
    MessagingFileTooLargeError,
    MessagingFileTypeError,
)
from app.messaging.models import MessageFile
from app.messaging.schemas import FileKind, MessageFilePrepare, MessageFileRead, MessageFileUpload
from typing import cast

logger = logging.getLogger(__name__)
MAX_FILE_BYTES = 5 * 1024 * 1024
MAX_TOTAL_BYTES = 20 * 1024 * 1024
MAX_FILES = 10
MAX_IMAGE_PIXELS = 20_000_000
_STORAGE_EXTENSION = {"application/pdf": ".pdf", "image/jpeg": ".jpg", "image/png": ".png"}
_FILE_TYPES = {".pdf": "application/pdf", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png"}
_IMAGE_FORMATS = {"image/jpeg": "JPEG", "image/png": "PNG"}
_PDF_TAIL = re.compile(rb"startxref\s+([0-9]{1,10})\s+%%EOF\s*\Z")
_PDF_XREF_STREAM = re.compile(rb"^[0-9]+\s+[0-9]+\s+obj\s*<<")
_DRAFT_RETENTION = timedelta(days=7)


def provide_file_storage_factory() -> Callable[[], FileStorage]:
    # Plain-text confirmation must not depend on object storage.
    return get_file_storage


def require_file_staff(actor: User) -> None:
    if get_application_role(actor) != "admin":
        raise AdminAccessRequiredException()


def _validate_upload(name: str, supplied_type: str | None, kind: FileKind, body: bytes) -> tuple[str, str]:
    name = unicodedata.normalize("NFC", name).strip()
    if (
        not name or len(name.encode()) > 255 or "/" in name or "\\" in name
        or any(unicodedata.category(char).startswith("C") for char in name)
    ):
        raise MessagingFileInvalidError("Use a valid file name without path separators")
    if not body:
        raise MessagingFileInvalidError("Choose a file that is not empty")
    if len(body) > MAX_FILE_BYTES:
        raise MessagingFileTooLargeError("Each file must be 5 MiB or smaller")

    content_type = detect_file_content_type(body[:16])
    extension_type = _FILE_TYPES.get(PurePosixPath(name).suffix.casefold())
    declared_type = (supplied_type or "").lower()
    if (
        content_type is None or content_type != extension_type
        or declared_type not in ("", "application/octet-stream", content_type)
        or (kind == "inline" and content_type not in _IMAGE_FORMATS)
    ):
        raise MessagingFileTypeError("Use a valid PNG or JPEG image, or attach a PDF")
    if content_type in _IMAGE_FORMATS:
        try:
            with Image.open(BytesIO(body), formats=[_IMAGE_FORMATS[content_type]]) as image:
                if image.width * image.height > MAX_IMAGE_PIXELS or getattr(image, "is_animated", False):
                    raise MessagingFileInvalidError("Use a still image with at most 20 megapixels")
                image.verify()
            # JPEG verify is a no-op. Decode after checking dimensions to reject corrupt images.
            with Image.open(BytesIO(body), formats=[_IMAGE_FORMATS[content_type]]) as image:
                image.load()
        except Image.DecompressionBombError as error:
            raise MessagingFileInvalidError("Use a still image with at most 20 megapixels") from error
        except (UnidentifiedImageError, OSError, SyntaxError, ValueError) as error:
            raise MessagingFileTypeError("The image is damaged or not a supported image") from error
    elif not _has_pdf_structure(body):
        raise MessagingFileTypeError("The PDF is damaged or not a supported PDF")
    return name, content_type


def _has_pdf_structure(body: bytes) -> bool:
    if not body.startswith((b"%PDF-1.", b"%PDF-2.")):
        return False
    tail = _PDF_TAIL.search(body[-1024:])
    if tail is None:
        return False
    offset = int(tail[1])
    if not 0 < offset < len(body):
        return False
    xref = body[offset:offset + 8192]
    if re.match(rb"^xref\s+[0-9]+\s+[0-9]+\s", xref):
        return True
    # Newer PDF formats use an object stream for cross-references.
    return bool(_PDF_XREF_STREAM.match(xref) and re.search(rb"/Type\s*/XRef\b", xref.split(b"stream", 1)[0]))


def build_message_file_read(row: MessageFile) -> MessageFileRead:
    return MessageFileRead(
        # The column only stores file kinds.
        id=row.id, kind=cast(FileKind, row.kind), file_name=row.file.original_file_name,
        content_type=row.file.content_type, size_bytes=row.file.size_bytes, cid=row.cid,
    )


def prepare_message_file_upload(
    session: Session, actor: User, storage_factory: Callable[[], FileStorage], payload: MessageFilePrepare,
) -> MessageFileUpload:
    require_file_staff(actor)
    name = unicodedata.normalize("NFC", payload.name).strip()
    if (not name or len(name.encode()) > 255 or "/" in name or "\\" in name
            or any(unicodedata.category(char).startswith("C") for char in name)):
        raise MessagingFileInvalidError("Use a valid file name without path separators")
    content_type = _FILE_TYPES.get(PurePosixPath(name).suffix.casefold())
    if content_type != payload.content_type or (payload.kind == "inline" and content_type not in _IMAGE_FORMATS):
        raise MessagingFileTypeError("Use a valid PNG or JPEG image, or attach a PDF")
    delete_expired_draft_files(session, storage_factory)
    storage_key = f"messaging/staging/{uuid4()}"
    storage = storage_factory()
    url = storage.create_presigned_put_url(storage_key, content_type=content_type, expires_in=900)
    row = MessageFile(author_id=actor.id, kind=payload.kind, file=StoredFile(
        storage_key=storage_key, original_file_name=name, content_type=content_type, size_bytes=payload.size_bytes,
    ))
    create_object(session, row)
    result = MessageFileUpload(id=row.id, upload_url=url, expires_in_seconds=900,
                               required_headers={"Content-Type": content_type})
    session.commit()
    return result


def complete_message_file(
    session: Session, actor: User, file_id: int, storage_factory: Callable[[], FileStorage],
) -> MessageFileRead:
    require_file_staff(actor)
    row = session.scalar(select(MessageFile).options(joinedload(MessageFile.file)).where(
        MessageFile.id == file_id, MessageFile.author_id == actor.id, MessageFile.message_id.is_(None),
    ).with_for_update(of=MessageFile))
    if row is None:
        raise MessagingFileNotFoundError("Message file not found")
    if row.sha256 is not None:
        return build_message_file_read(row)
    storage = storage_factory()
    staged_key = row.file.storage_key
    size, declared_type = storage.head_object(staged_key)
    if size != row.file.size_bytes or size > MAX_FILE_BYTES:
        raise MessagingFileInvalidError("The uploaded file size does not match the selected file")
    body = storage.read_object_bytes(staged_key, start=0, end=size - 1)
    if len(body) != size:
        raise MessagingFileInvalidError("The uploaded file is incomplete")
    _, content_type = _validate_upload(row.file.original_file_name, declared_type, cast(FileKind, row.kind), body)
    if content_type != row.file.content_type:
        raise MessagingFileTypeError("The uploaded file type does not match the selected file")
    final_key = f"messaging/{uuid4()}{_STORAGE_EXTENSION[content_type]}"
    storage.store_file(final_key, body, content_type)
    try:
        row.file.storage_key = final_key
        row.sha256 = hashlib.sha256(body).hexdigest()
        session.commit()
    except Exception:
        session.rollback()
        storage.delete_file(final_key)
        raise
    try:
        storage.delete_file(staged_key)
    except FileStorageError:
        logger.exception("Failed to remove staged announcement upload")
    return build_message_file_read(row)


def _delete_draft_file_record(session: Session, storage: FileStorage, row: MessageFile) -> None:
    file = row.file
    storage.delete_file(file.storage_key)
    delete_object(session, row)
    delete_object(session, file)


def delete_expired_draft_files(session: Session, storage_factory: Callable[[], FileStorage]) -> None:
    rows = session.scalars(select(MessageFile).options(joinedload(MessageFile.file)).where(
        MessageFile.message_id.is_(None), MessageFile.created_at < datetime.now(UTC) - _DRAFT_RETENTION,
    ).order_by(MessageFile.id).limit(25).with_for_update(of=MessageFile, skip_locked=True)).all()
    if not rows:
        return
    try:
        storage = storage_factory()
        for row in rows:
            _delete_draft_file_record(session, storage, row)
        session.commit()
    except FileStorageError:
        session.rollback()
        logger.exception("Failed to clean up expired announcement uploads")


def delete_draft_file(session: Session, actor: User, file_id: int, storage_factory: Callable[[], FileStorage]) -> None:
    require_file_staff(actor)
    row = session.scalar(select(MessageFile).options(joinedload(MessageFile.file)).where(
        MessageFile.id == file_id, MessageFile.author_id == actor.id, MessageFile.message_id.is_(None),
    ).with_for_update(of=MessageFile))
    if row is None:
        raise MessagingFileNotFoundError("Message file not found")
    _delete_draft_file_record(session, storage_factory(), row)
    session.commit()


def _read_verified_file_bytes(storage: FileStorage, row: MessageFile) -> bytes:
    expected_size = row.file.size_bytes
    body = storage.read_object_bytes(row.file.storage_key, start=0, end=expected_size - 1)
    if len(body) != expected_size:
        raise FileStorageError("Message file content does not match recorded size")
    if hashlib.sha256(body).hexdigest() != row.sha256:
        raise FileStorageError("Message file content does not match recorded digest")
    return body


def read_message_file(
    session: Session, actor: User, file_id: int, storage_factory: Callable[[], FileStorage],
) -> tuple[MessageFileRead, bytes]:
    require_file_staff(actor)
    row = session.scalar(select(MessageFile).options(joinedload(MessageFile.file)).where(MessageFile.id == file_id))
    if row is None or row.sha256 is None or (row.message_id is None and row.author_id != actor.id):
        raise MessagingFileNotFoundError("Message file not found")
    return build_message_file_read(row), _read_verified_file_bytes(storage_factory(), row)


def load_draft_files_for_message(
    session: Session, actor: User, inline_ids: list[int], attachment_ids: list[int], *, lock: bool = False,
) -> list[MessageFile]:
    require_file_staff(actor)
    ids = [*inline_ids, *attachment_ids]
    if not ids:
        return []
    if len(ids) > MAX_FILES or len(ids) != len(set(ids)):
        raise ValueError("Use at most 10 distinct images and attachments")
    query = (select(MessageFile).options(joinedload(MessageFile.file)).where(
        MessageFile.id.in_(ids), MessageFile.author_id == actor.id, MessageFile.message_id.is_(None),
        MessageFile.sha256.is_not(None),
    ).order_by(MessageFile.id))
    if lock:
        query = query.with_for_update(of=MessageFile)
    rows = {row.id: row for row in session.scalars(query)}
    if (
        set(rows) != set(ids) or any(rows[id_].kind != "inline" for id_ in inline_ids)
        or any(rows[id_].kind != "attachment" for id_ in attachment_ids)
    ):
        raise ValueError("A selected file is unavailable. Upload it again and review the message")
    if sum(row.file.size_bytes for row in rows.values()) > MAX_TOTAL_BYTES:
        raise ValueError("The combined file size must be 20 MiB or smaller")
    return [rows[id_] for id_ in ids]


def load_files_by_message_id(session: Session, message_ids: list[int]) -> dict[int, list[MessageFile]]:
    if not message_ids:
        return {}
    rows = session.scalars(select(MessageFile).options(joinedload(MessageFile.file)).where(
        MessageFile.message_id.in_(message_ids)
    ).order_by(MessageFile.id))
    by_message = defaultdict(list)
    for row in rows:
        if row.message_id is not None:
            by_message[row.message_id].append(row)
    return by_message


def load_mail_attachments(
    rows: list[MessageFile], storage_factory: Callable[[], FileStorage],
) -> tuple[MailFile, ...]:
    if not rows:
        return ()
    storage = storage_factory()
    return tuple(
        MailFile(row.file.original_file_name, row.file.content_type, _read_verified_file_bytes(storage, row), row.cid)
        for row in rows
    )
