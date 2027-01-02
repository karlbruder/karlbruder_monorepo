"""Add competitors and record attendance."""

from sqlalchemy.orm import Session

from app.tournaments.exceptions import RegistrationResourceNotFoundError
from app.tournaments.brackets.exceptions import fail_input
from app.auth.models import User
from app.tournaments.brackets.exceptions import fail
from app.tournaments.brackets.schemas.competitors import (
    CompetitorBatchCreate,
    CompetitorCreate,
    CompetitorRegistrationImport,
    CompetitorUpdate,
    OptionalIdentityDocument,
)
from app.tournaments.registrations.services.tournament_registrations import (
    normalize_tournament_registration_identity,
)
from app.tournaments.brackets.services.changes import BracketChange, apply_bracket_change
from app.tournaments.brackets.services.resources import find_competitor_discipline
from app.tournaments.brackets.services.roster.competitors import build_new_competitors
from app.tournaments.brackets.services.roster.eligibility import apply_disqualification_flags
from app.tournaments.brackets.services.roster.registrations import (
    load_competitor_registration_rows,
    build_competitor_entries_from_registrations,
)
from app.tournaments.brackets.schemas.state import BracketState, CompetitorId
from app.tournaments.brackets.schemas.views import BracketView
from app.tournaments.brackets.schemas.competitors import CompetitorEntry
from app.tournaments.configuration.schemas.bracket_settings import DisciplineOption


def _add_competitor_entries(change: BracketChange, entries: list[CompetitorEntry]) -> None:
    additions = build_new_competitors(
        change.state["participants"], entries, change.option["competitor_capacity"]
    )
    change.state["participants"].extend(additions)


def _add_manual_competitor_entries(
    change: BracketChange,
    entries: list[CompetitorEntry],
    documents: list[OptionalIdentityDocument],
) -> None:
    first_added = len(change.state["participants"])
    _add_competitor_entries(change, entries)
    # Entries without a registration are never skipped, so both lists align.
    added = change.state["participants"][first_added:]
    for person, document in zip(added, documents, strict=True):
        if document.identity_document_number is None:
            continue
        number = normalize_tournament_registration_identity(document.identity_document_number)
        if not number:
            fail_input("Enter a valid identity document number.")
        person["identity_document_type"] = document.identity_document_type
        person["identity_document_number_normalized"] = number


def create_single_competitor(
    session: Session,
    tournament_id: int,
    discipline: str,
    payload: CompetitorCreate,
    admin: User,
) -> BracketView:
    entries: list[CompetitorEntry] = [(None, payload.name, payload.club, payload.experience)]
    return apply_bracket_change(
        session, tournament_id, discipline, admin, payload.revision,
        lambda change: _add_manual_competitor_entries(change, entries, [payload]),
    )


def create_competitor_batch(
    session: Session,
    tournament_id: int,
    discipline: str,
    payload: CompetitorBatchCreate,
    admin: User,
) -> BracketView:
    entries: list[CompetitorEntry] = [(None, item.name, item.club, item.experience) for item in payload.competitors]
    return apply_bracket_change(
        session, tournament_id, discipline, admin, payload.revision,
        lambda change: _add_manual_competitor_entries(change, entries, list(payload.competitors)),
    )


def import_registered_competitors(
    session: Session,
    tournament_id: int,
    discipline: str,
    payload: CompetitorRegistrationImport,
    admin: User,
) -> BracketView:
    def apply_registration_import(change: BracketChange) -> None:
        if not payload.pass_ids or not payload.registration_ids:
            fail_input("Select the passes and registrations to import.")
        registrations = load_competitor_registration_rows(
            session, change.tournament, payload.registration_ids, payload.pass_ids, discipline
        )
        if {registration["id"] for registration in registrations} != set(payload.registration_ids):
            fail(
                "A registration is not confirmed or does not belong to this tournament and the selected passes."
            )
        _add_competitor_entries(change, build_competitor_entries_from_registrations(registrations))

    return apply_bracket_change(session, tournament_id, discipline, admin, payload.revision, apply_registration_import)


def update_competitor_attendance(
    session: Session,
    tournament_id: int,
    competitor_id: int,
    payload: CompetitorUpdate,
    admin: User,
) -> BracketView:
    discipline = find_competitor_discipline(session, tournament_id, competitor_id)

    def apply_attendance_update(change: BracketChange) -> None:
        _apply_attendance_change(change.state, competitor_id, payload.active, change.option)

    return apply_bracket_change(session, tournament_id, discipline, admin, payload.revision, apply_attendance_update)


def _apply_attendance_change(
    state: BracketState,
    competitor_id: CompetitorId,
    active: bool,
    option: DisciplineOption,
) -> None:
    if state["finals"] or state["qualification_ties"]:
        fail("Attendance cannot change after tie-breaks have been generated.")
    if state["qualification"] and not state["qualification"][-1]["closed"]:
        fail("Close the round before changing attendance.")
    person = next((item for item in state["participants"] if item["id"] == competitor_id), None)
    if not person:
        raise RegistrationResourceNotFoundError("Athlete not found.")
    limit = option["competitor_capacity"]
    if (
        active
        and not person["active"]
        and limit is not None
        and sum(item["active"] for item in state["participants"]) >= limit
    ):
        fail("Capacity reached. No competitors from this batch were added.")
    apply_disqualification_flags(state)
    if active and person.get("disqualified"):
        fail("A black card still disqualifies this athlete.")
    person["active"] = active
