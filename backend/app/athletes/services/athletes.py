"""Find the athlete behind a competitor."""

from uuid import UUID

from sqlalchemy.orm import Session

from app.athletes.models import Athlete
from app.core.db.crud import create_object, list_objects


def get_or_create_athlete(
    session: Session,
    *,
    display_name: str,
    club: str,
    user_id: UUID | None = None,
    identity_document_type: str | None = None,
    identity_document_number_normalized: str | None = None,
) -> tuple[Athlete, bool]:
    """Match by account, then by identity document. Names never match.

    A found athlete is returned unchanged, so a document match never links an
    account. The flag is True when the athlete is new. The caller commits.
    """
    if user_id is not None:
        athlete = list_objects(session, Athlete, Athlete.user_id == user_id).one_or_none()
        if athlete is not None:
            return athlete, False

    if identity_document_type is not None and identity_document_number_normalized is not None:
        athlete = list_objects(
            session,
            Athlete,
            Athlete.identity_document_type == identity_document_type,
            Athlete.identity_document_number_normalized == identity_document_number_normalized,
        ).one_or_none()
        if athlete is not None:
            return athlete, False

    athlete = Athlete(
        user_id=user_id,
        display_name=display_name,
        club=club,
        identity_document_type=identity_document_type,
        identity_document_number_normalized=identity_document_number_normalized,
    )
    return create_object(session, athlete), True
