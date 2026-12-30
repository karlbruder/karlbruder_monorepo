"""Tournament visibility, catalog reads, and public projection."""

from __future__ import annotations

from datetime import date, datetime, time, timedelta
from typing import TYPE_CHECKING

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db.crud import list_objects_paginated, retrieve_object
from app.auth.models import AnonymousUser, User
from app.auth.supabase.roles import get_application_role
from app.tournaments.exceptions import RegistrationResourceNotFoundError
from app.tournaments.models import Tournament
from app.tournaments.registrations.services.registration_acceptances import (
    PolicyVersions,
    build_registration_acceptance_content,
    calculate_registration_acceptance_digest,
    load_current_policy_versions,
)
from app.tournaments.configuration.services.tournament_local_dates import TOURNAMENT_LOCAL_TIMEZONE

if TYPE_CHECKING:
    from app.tournaments.configuration.schemas.tournaments import TournamentList, TournamentRead


def can_view_internal_tournaments(user: User | AnonymousUser) -> bool:
    return get_application_role(user) in ("guild_member", "admin")


def require_internal_tournament_started(tournament: Tournament) -> None:
    if tournament.is_internal and tournament.starts_at.astimezone(TOURNAMENT_LOCAL_TIMEZONE).date() > datetime.now(TOURNAMENT_LOCAL_TIMEZONE).date():
        raise RegistrationResourceNotFoundError("Tournament not started")


def load_visible_tournament(
    session: Session,
    tournament_id: int,
    user: User | AnonymousUser,
    *,
    lock: bool = False,
) -> Tournament:
    """Load a tournament the caller may see, optionally with a row lock.

    Regular users receive 404 for internal events. Missing rows also return 404.
    """

    conditions = [Tournament.id == tournament_id]
    if not can_view_internal_tournaments(user):
        conditions.append(Tournament.is_internal.is_(False))
    return retrieve_object(
        session, Tournament, *conditions,
        missing=RegistrationResourceNotFoundError("Tournament not found"), lock=lock,
    )


def read_visible_tournament(
    session: Session, tournament_id: int, user: User | AnonymousUser
) -> TournamentRead:
    tournament = load_visible_tournament(session, tournament_id, user)
    versions = load_current_policy_versions(
        session, [tournament_id], public_only=isinstance(user, AnonymousUser)
    )[tournament_id]
    return build_tournament_read(tournament, versions)


def build_tournament_read(
    tournament: Tournament, versions: PolicyVersions | None = None
) -> TournamentRead:
    from app.tournaments.configuration.schemas.tournaments import TournamentRead

    values = {
        name: getattr(tournament, name)
        for name in TournamentRead.model_fields
        if name
        not in {
            "acceptance_content",
            "acceptance_tokens",
        }
    }
    contents = {
        language: build_registration_acceptance_content(tournament, language, versions) for language in ("pt", "en")
    }
    values.update(
        acceptance_content=contents,
        acceptance_tokens={
            language: calculate_registration_acceptance_digest(content) for language, content in contents.items()
        },
    )
    return TournamentRead(**values)


def list_visible_tournaments(
    session: Session,
    user: User | AnonymousUser,
    *,
    name: str | None,
    starts_from: date | None,
    starts_to: date | None,
    limit: int,
    offset: int,
) -> TournamentList:
    from app.tournaments.configuration.schemas.tournaments import TournamentList

    query = select(Tournament)
    if not can_view_internal_tournaments(user):
        query = query.where(Tournament.is_internal.is_(False))
    if name is not None:
        escaped = name.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        query = query.where(Tournament.name.ilike(f"%{escaped}%", escape="\\"))
    if starts_from is not None:
        query = query.where(
            Tournament.starts_at
            >= datetime.combine(starts_from, time.min, TOURNAMENT_LOCAL_TIMEZONE)
        )
    if starts_to is not None:
        query = query.where(
            Tournament.starts_at
            < datetime.combine(
                starts_to + timedelta(days=1), time.min, TOURNAMENT_LOCAL_TIMEZONE
            )
        )
    total, result = list_objects_paginated(
        session, query.order_by(Tournament.starts_at, Tournament.id), limit=limit, offset=offset
    )
    items = result.scalars().all()
    snapshots = load_current_policy_versions(
        session, [item.id for item in items], public_only=isinstance(user, AnonymousUser)
    )
    return TournamentList(
        items=[build_tournament_read(item, snapshots[item.id]) for item in items],
        total=total,
        limit=limit,
        offset=offset,
    )
