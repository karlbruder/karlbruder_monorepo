"""Tournament tag configuration and registration selections."""

from app.core.db.counters import object_exists
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db.bulk import bulk_create_objects, bulk_delete_objects
from app.core.db.crud import create_object, delete_object, list_objects, retrieve_object, update_object
from app.auth.exceptions import AdminAccessRequiredException
from app.auth.models import User
from app.auth.supabase.roles import get_application_role
from app.tournaments.configuration.schemas.tournaments import TagUpdate
from app.tournaments.exceptions import (
    RegistrationConflictError,
    RegistrationInvalidError,
    RegistrationResourceNotFoundError,
)
from app.tournaments.brackets.models import TieBreak
from app.tournaments.configuration.models import TournamentTag
from app.tournaments.registrations.models import RegistrationTag, TournamentRegistration
from app.tournaments.configuration.services import tournament_local_dates
from app.tournaments.configuration.services.catalog import load_visible_tournament


def _require_admin(actor: User) -> None:
    if get_application_role(actor) != "admin":
        raise AdminAccessRequiredException()


def list_tournament_tags(session: Session, tournament_id: int, actor: User) -> list[TournamentTag]:
    load_visible_tournament(session, tournament_id, actor)
    return list(list_objects(session, TournamentTag, TournamentTag.tournament_id == tournament_id, order_by=[TournamentTag.id]))


def create_tournament_tag(session: Session, tournament_id: int, actor: User, name: str, description: str) -> TournamentTag:
    _require_admin(actor)
    load_visible_tournament(session, tournament_id, actor, lock=True)
    tag = TournamentTag(tournament_id=tournament_id, name=name, eligibility_description=description)
    create_object(session, tag)
    session.commit()
    session.refresh(tag)
    return tag


def _lock_tournament_tag(session: Session, tournament_id: int, tag_id: int) -> TournamentTag:
    return retrieve_object(
        session, TournamentTag, TournamentTag.tournament_id == tournament_id, TournamentTag.id == tag_id,
        missing=RegistrationResourceNotFoundError("Tag not found"), lock=True,
    )


def update_tournament_tag(session: Session, tournament_id: int, tag_id: int, actor: User, payload: TagUpdate) -> TournamentTag:
    _require_admin(actor)
    load_visible_tournament(session, tournament_id, actor, lock=True)
    tag = _lock_tournament_tag(session, tournament_id, tag_id)
    changes = payload.model_dump(exclude_unset=True)
    update_object(session, tag, changes)
    session.commit()
    session.refresh(tag)
    return tag


def delete_tournament_tag(session: Session, tournament_id: int, tag_id: int, actor: User) -> None:
    _require_admin(actor)
    load_visible_tournament(session, tournament_id, actor, lock=True)
    tag = _lock_tournament_tag(session, tournament_id, tag_id)
    if object_exists(session, RegistrationTag, RegistrationTag.tag_id == tag_id):
        raise RegistrationConflictError("Tag is in use")
    if object_exists(session, TieBreak, TieBreak.tag_id == tag_id):
        raise RegistrationConflictError("Tag is in use")
    delete_object(session, tag)
    session.commit()


def validate_tournament_tag_ids(session: Session, tournament_id: int, tag_ids: list[int]) -> None:
    if len(set(tag_ids)) != len(tag_ids):
        raise RegistrationInvalidError("Duplicate tags are not allowed")
    found = set(session.scalars(select(TournamentTag.id).where(TournamentTag.tournament_id == tournament_id, TournamentTag.id.in_(tag_ids))))
    if found != set(tag_ids):
        raise RegistrationInvalidError("Tags must belong to the tournament")


def read_or_replace_registration_tags(session: Session, tournament_id: int, number: str, actor: User, tag_ids: list[int] | None = None, *, staff: bool = False) -> list[TournamentTag]:
    if staff:
        _require_admin(actor)
    tournament = load_visible_tournament(session, tournament_id, actor, lock=tag_ids is not None)
    registration = list_objects(
        session,
        TournamentRegistration,
        TournamentRegistration.tournament_id == tournament_id,
        TournamentRegistration.registration_number == number,
    ).one_or_none()
    if registration is None or (not staff and registration.user_id != actor.id):
        raise RegistrationResourceNotFoundError("Registration not found")
    if tag_ids is not None:
        if not staff:
            today = tournament_local_dates.get_current_local_calendar_date()
            if (registration.registration_status == "cancelled" or tournament.is_registration_closed or tournament.registration_opens_on is None or tournament.registration_closes_on is None or not tournament.registration_opens_on <= today <= tournament.registration_closes_on):
                raise RegistrationConflictError("Registration is closed")
        validate_tournament_tag_ids(session, tournament_id, tag_ids)
        bulk_delete_objects(session, RegistrationTag, RegistrationTag.registration_id == registration.id)
        bulk_create_objects(
            session,
            [
                RegistrationTag(registration_id=registration.id, tournament_id=tournament_id, tag_id=tag_id)
                for tag_id in tag_ids
            ],
        )
        session.commit()
    return list(session.scalars(select(TournamentTag).join(RegistrationTag, RegistrationTag.tag_id == TournamentTag.id).where(RegistrationTag.registration_id == registration.id).order_by(TournamentTag.id)))
