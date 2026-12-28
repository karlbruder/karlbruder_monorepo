"""Tournament tag configuration and registration selections."""

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.auth.models import User
from app.auth.supabase.roles import get_application_role
from app.tournaments.configuration.schemas.tournaments import TagUpdate
from app.tournaments.exceptions import (
    RegistrationConflictError,
    RegistrationNotAllowedError,
    RegistrationResourceNotFoundError,
)
from app.tournaments.brackets.models import TieBreak
from app.tournaments.configuration.models import TournamentTag
from app.tournaments.registrations.models import RegistrationTag, TournamentRegistration
from app.tournaments.configuration.services import tournament_local_dates
from app.tournaments.configuration.services.catalog import load_visible_tournament


def _require_admin(actor: User) -> None:
    if get_application_role(actor) != "admin":
        raise RegistrationNotAllowedError("Guild staff access is required")


def list_tournament_tags(session: Session, tournament_id: int, actor: User) -> list[TournamentTag]:
    load_visible_tournament(session, tournament_id, actor)
    return list(session.scalars(select(TournamentTag).where(TournamentTag.tournament_id == tournament_id).order_by(TournamentTag.id)))


def create_tournament_tag(session: Session, tournament_id: int, actor: User, name: str, description: str) -> TournamentTag:
    _require_admin(actor)
    load_visible_tournament(session, tournament_id, actor, lock=True)
    tag = TournamentTag(tournament_id=tournament_id, name=name, eligibility_description=description)
    session.add(tag)
    session.commit()
    session.refresh(tag)
    return tag


def update_tournament_tag(session: Session, tournament_id: int, tag_id: int, actor: User, payload: TagUpdate) -> TournamentTag:
    _require_admin(actor)
    load_visible_tournament(session, tournament_id, actor, lock=True)
    tag = session.get(TournamentTag, tag_id, populate_existing=True)
    if tag is None or tag.tournament_id != tournament_id:
        raise RegistrationResourceNotFoundError("Tag not found")
    changes = payload.model_dump(exclude_unset=True)
    for field, value in changes.items():
        setattr(tag, field, value)
    session.commit()
    session.refresh(tag)
    return tag


def delete_tournament_tag(session: Session, tournament_id: int, tag_id: int, actor: User) -> None:
    _require_admin(actor)
    load_visible_tournament(session, tournament_id, actor, lock=True)
    tag = session.get(TournamentTag, tag_id)
    if tag is None or tag.tournament_id != tournament_id:
        raise RegistrationResourceNotFoundError("Tag not found")
    if session.scalar(select(RegistrationTag.id).where(RegistrationTag.tag_id == tag_id).limit(1)) is not None:
        raise RegistrationConflictError("Tag is in use")
    if session.scalar(select(TieBreak.id).where(TieBreak.tag_id == tag_id).limit(1)) is not None:
        raise RegistrationConflictError("Tag is in use")
    session.delete(tag)
    session.commit()


def validate_tournament_tag_ids(session: Session, tournament_id: int, tag_ids: list[int]) -> None:
    if len(set(tag_ids)) != len(tag_ids):
        raise RegistrationNotAllowedError("Duplicate tags are not allowed")
    found = set(session.scalars(select(TournamentTag.id).where(TournamentTag.tournament_id == tournament_id, TournamentTag.id.in_(tag_ids))))
    if found != set(tag_ids):
        raise RegistrationNotAllowedError("Tags must belong to the tournament")


def read_or_replace_registration_tags(session: Session, tournament_id: int, number: str, actor: User, tag_ids: list[int] | None = None, *, staff: bool = False) -> list[TournamentTag]:
    if staff:
        _require_admin(actor)
    tournament = load_visible_tournament(session, tournament_id, actor, lock=tag_ids is not None)
    registration = session.scalar(select(TournamentRegistration).where(TournamentRegistration.tournament_id == tournament_id, TournamentRegistration.registration_number == number))
    if registration is None or (not staff and registration.user_id != actor.id):
        raise RegistrationResourceNotFoundError("Registration not found")
    if tag_ids is not None:
        if not staff:
            today = tournament_local_dates.get_current_local_calendar_date()
            if (registration.registration_status == "cancelled" or tournament.is_registration_closed or tournament.registration_opens_on is None or tournament.registration_closes_on is None or not tournament.registration_opens_on <= today <= tournament.registration_closes_on):
                raise RegistrationNotAllowedError("Registration is closed")
        validate_tournament_tag_ids(session, tournament_id, tag_ids)
        session.execute(delete(RegistrationTag).where(RegistrationTag.registration_id == registration.id))
        session.add_all(RegistrationTag(registration_id=registration.id, tournament_id=tournament_id, tag_id=tag_id) for tag_id in tag_ids)
        session.commit()
    return list(session.scalars(select(TournamentTag).join(RegistrationTag, RegistrationTag.tag_id == TournamentTag.id).where(RegistrationTag.registration_id == registration.id).order_by(TournamentTag.id)))
