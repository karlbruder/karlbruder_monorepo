"""Staff tournament configuration with serialized capacity and deletion checks."""

from sqlalchemy import delete, func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from app.auth.models import User
from app.auth.supabase.roles import get_application_role
from app.tournaments.exceptions import (
    RegistrationConflictError,
    RegistrationNotAllowedError,
    RegistrationResourceNotFoundError,
)
from app.core.files.models import ArchivedFile
from app.tournaments.brackets.models import Bracket
from app.tournaments.configuration.models import TournamentDiscipline, TournamentTag
from app.tournaments.models import Tournament
from app.tournaments.offerings.models import TournamentProduct
from app.tournaments.payments.models import TournamentPaymentSettings
from app.tournaments.registrations.models import TournamentRegistration
from app.tournaments.configuration.services.bracket_settings import (
    load_bracket_settings,
    replace_bracket_settings,
)
from app.tournaments.brackets.services.store import is_tournament_finished
from app.tournaments.offerings.schemas import OfferingInput
from app.tournaments.configuration.schemas.tournaments import (
    StaffTournamentList,
    StaffTournamentRead,
    TournamentCreate,
    TournamentUpdate,
    StaffTournamentCreate,
    TournamentRead,
    require_event_date_order,
    require_registration_window_order,
)
from app.tournaments.registrations.services.registration_acceptances import (
    PolicyVersions,
    load_current_policy_versions,
)
from app.tournaments.offerings.services.tournament_products import add_tournament_offerings
from app.tournaments.configuration.services.catalog import build_tournament_read
from app.tournaments.payments.services.tournament_payment_settings import (
    create_tournament_payment_settings,
)
from app.tournaments.configuration.services.slugs import resolve_tournament_slug
from app.tournaments.configuration.schemas.bracket_settings import BracketSettings, BracketSettingsRecord


def _require_admin(actor: User) -> None:
    if get_application_role(actor) != "admin":
        raise RegistrationNotAllowedError("Guild staff access is required")


def _build_staff_tournament_read(
    session: Session, tournament: Tournament, pix_key: str | None, versions: PolicyVersions
) -> StaffTournamentRead:
    values = build_tournament_read(tournament, versions).model_dump()
    values["bracket_settings"] = load_bracket_settings(session, tournament)
    cover = tournament.cover_archive.file if tournament.cover_archive is not None else None
    return StaffTournamentRead(
        **values,
        pix_key=pix_key,
        cover_file_name=cover.original_file_name if cover is not None else None,
        cover_content_type=cover.content_type if cover is not None else None,
    )


def list_staff_tournaments(
    session: Session, actor: User, *, limit: int, offset: int
) -> StaffTournamentList:
    _require_admin(actor)
    total = session.scalar(select(func.count()).select_from(Tournament)) or 0
    rows = session.execute(
        select(Tournament, TournamentPaymentSettings.pix_key)
        .outerjoin(
            TournamentPaymentSettings,
            TournamentPaymentSettings.tournament_id == Tournament.id,
        )
        .order_by(Tournament.starts_at, Tournament.id)
        .limit(limit)
        .offset(offset)
    ).all()
    snapshots = load_current_policy_versions(session, [event.id for event, _ in rows])
    return StaffTournamentList(
        items=[_build_staff_tournament_read(session, event, pix_key, snapshots[event.id]) for event, pix_key in rows],
        total=total,
        limit=limit,
        offset=offset,
    )


def read_staff_tournament(
    session: Session, actor: User, tournament_id: int
) -> StaffTournamentRead:
    _require_admin(actor)
    row = session.execute(
        select(Tournament, TournamentPaymentSettings.pix_key)
        .outerjoin(
            TournamentPaymentSettings,
            TournamentPaymentSettings.tournament_id == Tournament.id,
        )
        .options(joinedload(Tournament.cover_archive).joinedload(ArchivedFile.file))
        .where(Tournament.id == tournament_id)
    ).one_or_none()
    if row is None:
        raise RegistrationResourceNotFoundError("Tournament not found")
    tournament, pix_key = row
    versions = load_current_policy_versions(session, [tournament_id])[tournament_id]
    return _build_staff_tournament_read(session, tournament, pix_key, versions)


def update_tournament(
    session: Session,
    actor: User,
    tournament_id: int,
    payload: TournamentUpdate,
) -> StaffTournamentRead:
    """Change the supplied fields. An explicit null slug derives a new one."""
    _require_admin(actor)
    if (
        session.scalar(select(Tournament.id).where(Tournament.id == tournament_id))
        is None
    ):
        raise RegistrationResourceNotFoundError("Tournament not found")

    changes = payload.model_dump(exclude_unset=True, exclude={"pix_key", "bracket_settings"})
    try:
        tournament = session.scalar(
            select(Tournament)
            .where(Tournament.id == tournament_id)
            .with_for_update(of=Tournament)
            .execution_options(populate_existing=True)
        )
        if tournament is None:
            raise RegistrationResourceNotFoundError("Tournament not found")
        if is_tournament_finished(session, tournament_id):
            raise RegistrationConflictError("Tournament is finished and cannot be edited")
        payment = session.scalar(
            select(TournamentPaymentSettings)
            .where(TournamentPaymentSettings.tournament_id == tournament_id)
            .execution_options(populate_existing=True)
        )
        starts_at = changes.get("starts_at", tournament.starts_at)
        require_event_date_order(starts_at, changes.get("ends_at", tournament.ends_at))
        require_registration_window_order(
            changes.get("registration_opens_on", tournament.registration_opens_on),
            changes.get("registration_closes_on", tournament.registration_closes_on),
        )
        if "slug" in changes:
            changes["slug"] = resolve_tournament_slug(
                changes.get("name", tournament.name), starts_at, changes["slug"]
            )
        duplicate = session.scalar(
            select(Tournament.id).where(
                Tournament.slug == changes.get("slug", tournament.slug),
                Tournament.id != tournament_id,
            )
        )
        if duplicate is not None:
            raise RegistrationConflictError("Tournament slug already exists")
        versions = load_current_policy_versions(session, [tournament.id])[tournament.id]
        refunds_allowed = changes.get("refunds_allowed", tournament.refunds_allowed)
        if refunds_allowed and "cancellation_policy" not in versions:
            raise ValueError("Refunds require a cancellation policy")
        for name, value in changes.items():
            setattr(tournament, name, value)
        previous_settings = load_bracket_settings(session, tournament)
        _apply_tournament_disciplines(session, tournament, payload)
        if previous_settings != load_bracket_settings(session, tournament):
            # A staff member may still have the previous draft rules open.
            session.execute(
                update(Bracket)
                .where(Bracket.tournament_discipline_id.in_(
                    select(TournamentDiscipline.id).where(TournamentDiscipline.tournament_id == tournament_id)
                ))
                .values(revision=Bracket.revision + 1)
            )
        pix_key = payment.pix_key if payment is not None else None
        if "pix_key" in payload.model_fields_set:
            pix_key = (payload.pix_key or "").strip() or None
            if payment is not None:
                payment.pix_key = pix_key
            elif pix_key is not None:
                session.add(
                    TournamentPaymentSettings(tournament_id=tournament_id, pix_key=pix_key)
                )
        session.flush()
        result = _build_staff_tournament_read(session, tournament, pix_key, versions)
        session.commit()
        return result
    except Exception as error:
        session.rollback()
        if (
            isinstance(error, IntegrityError)
            and getattr(getattr(error.orig, "diag", None), "constraint_name", None)
            == "uq_tournaments_slug"
        ):
            raise RegistrationConflictError("Tournament slug already exists") from error
        raise


def delete_tournament(session: Session, actor: User, tournament_id: int) -> None:
    _require_admin(actor)
    try:
        tournament = session.scalar(
            select(Tournament)
            .where(Tournament.id == tournament_id)
            .with_for_update(of=Tournament)
        )
        if tournament is None:
            raise RegistrationResourceNotFoundError("Tournament not found")
        if (
            session.scalar(
                select(TournamentRegistration.id)
                .where(TournamentRegistration.tournament_id == tournament_id)
                .limit(1)
            )
            is not None
        ):
            raise RegistrationConflictError(
                "Tournament with registrations cannot be deleted"
            )
        session.execute(delete(TournamentTag).where(TournamentTag.tournament_id == tournament_id))
        session.execute(delete(TournamentProduct).where(TournamentProduct.tournament_id == tournament_id))
        session.delete(tournament)
        session.commit()
    except Exception:
        session.rollback()
        raise

def create_tournament_configuration(
    session: Session,
    payload: StaffTournamentCreate,
    actor: User,
) -> TournamentRead:
    if get_application_role(actor) != "admin":
        raise RegistrationNotAllowedError("Guild staff access is required")
    if payload.refunds_allowed:
        raise ValueError("Refunds require a cancellation policy")
    slug = resolve_tournament_slug(
        payload.name, payload.starts_at, payload.slug
    )
    if session.scalar(select(Tournament.id).where(Tournament.slug == slug)) is not None:
        raise RegistrationConflictError("Tournament slug already exists")
    tournament = Tournament(**{**payload.model_dump(exclude={"pix_key", "existing_product_ids", "new_products", "bracket_settings"}), "slug": slug})
    try:
        session.add(tournament)
        session.flush()
        _apply_tournament_disciplines(session, tournament, payload)
        create_tournament_payment_settings(session, tournament.id, payload.pix_key)
        add_tournament_offerings(session, actor, tournament, OfferingInput(
            existing_product_ids=payload.existing_product_ids, new_products=payload.new_products
        ))
        response = build_tournament_read(tournament)
        session.commit()
    except Exception as error:
        session.rollback()
        if (
            isinstance(error, IntegrityError)
            and getattr(getattr(error.orig, "diag", None), "constraint_name", None)
            == "uq_tournaments_slug"
        ):
            raise RegistrationConflictError("Tournament slug already exists") from error
        raise
    return response

def _apply_tournament_disciplines(session: Session, tournament: Tournament, payload: TournamentCreate | TournamentUpdate) -> None:
    settings = payload.bracket_settings
    if settings is None:
        if "bracket_settings" in payload.model_fields_set:
            raise RegistrationConflictError("Select at least one discipline.")
        values: BracketSettingsRecord | BracketSettings | None = load_bracket_settings(session, tournament)
    else:
        values = settings
    if not values:
        raise RegistrationConflictError("Select at least one discipline.")
    replace_bracket_settings(session, tournament, values)
