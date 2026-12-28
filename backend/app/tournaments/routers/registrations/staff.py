"""Registration, waitlist, upgrade and recipient routes requiring guild staff."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.orm import Session

from app.auth.dependencies import require_admin
from app.auth.models import User
from app.core.db.session import get_session
from app.tournaments.registrations.services import (
    registration_upgrades,
    tournament_registrations,
    waitlist,
)
from app.tournaments.registrations.services.registration_summary import (
    read_tournament_registration_summary,
)
from app.tournaments.registrations.schemas import (
    RegistrationSummaryRead,
    StaffAthleteSummaryRead,
    StaffMessageRecipient,
    StaffRegistrationTotals,
    StaffUpgradeRequestQueue,
    StaffWaitlistRead,
    UpgradeExecuteCreate,
    UpgradeExecuteRead,
    WaitlistConfirmationRead,
)
from app.tournaments.registrations.services.messaging_recipients import (
    list_messaging_recipients_with_emails,
)
from app.tournaments.configuration.schemas.tournaments import TagRead, TagSelection
from app.tournaments.configuration.services import tournament_tags
from app.tournaments.configuration.models import TournamentTag
from app.tournaments.registrations.schemas import (
    MessagingRecipientEmailRecord,
    RegistrationStatusRecord,
    RegistrationSummaryRecord,
    RegistrationTotalsRecord,
    StaffRegistrationSummaryRecord,
    UpgradeExecutionRecord,
    UpgradeRequestQueueRecord,
    WaitlistRecord,
)

router = APIRouter(prefix="/api/staff/tournaments")


@router.get("/upgrade-requests", response_model=StaffUpgradeRequestQueue)
def list_staff_pending_upgrade_requests(
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
) -> UpgradeRequestQueueRecord:
    return registration_upgrades.list_pending_upgrade_requests(session, admin, offset=offset, limit=limit)


@router.get(
    "/{tournament_id}/registrations",
    response_model=list[StaffAthleteSummaryRead],
)
def list_staff_tournament_registrations(
    tournament_id: int,
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
) -> list[StaffRegistrationSummaryRecord]:
    return tournament_registrations.list_tournament_registrations_for_staff(session, tournament_id, admin)


@router.get("/{tournament_id}/waitlist", response_model=StaffWaitlistRead)
def get_tournament_waitlist(
    tournament_id: int,
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
) -> WaitlistRecord:
    return waitlist.read_waitlist(session, tournament_id, admin)


@router.post(
    "/{tournament_id}/registrations/{registration_number}/confirm",
    response_model=WaitlistConfirmationRead,
)
def confirm_waitlist_registration(
    tournament_id: int,
    registration_number: str,
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
    discipline_id: int | None = None,
) -> RegistrationStatusRecord:
    return waitlist.confirm_waitlist_registration(session, tournament_id, registration_number, admin, discipline_id)


@router.get("/{tournament_id}/registrations/{number}/tags", response_model=list[TagRead])
def get_staff_registration_tags(
    tournament_id: int,
    number: str,
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
) -> list[TournamentTag]:
    return tournament_tags.read_or_replace_registration_tags(session, tournament_id, number, admin, staff=True)


@router.patch("/{tournament_id}/registrations/{number}/tags", response_model=list[TagRead])
def update_staff_registration_tags(
    tournament_id: int,
    number: str,
    payload: TagSelection,
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
) -> list[TournamentTag]:
    return tournament_tags.read_or_replace_registration_tags(session, tournament_id, number, admin, payload.tag_ids, staff=True)


@router.get("/{tournament_id}/registration-totals", response_model=StaffRegistrationTotals)
def get_registration_totals(tournament_id: int, admin: Annotated[User, Depends(require_admin)], session: Annotated[Session, Depends(get_session)]) -> RegistrationTotalsRecord:
    return tournament_registrations.count_tournament_registrations(session, admin, tournament_id)


@router.get("/{tournament_id}/registration-summary", response_model=RegistrationSummaryRead)
def get_registration_summary(tournament_id: int, admin: Annotated[User, Depends(require_admin)], session: Annotated[Session, Depends(get_session)]) -> RegistrationSummaryRecord:
    return read_tournament_registration_summary(session, admin, tournament_id)


@router.post("/{tournament_id}/registrations/{registration_number}/upgrade", response_model=UpgradeExecuteRead)
def upgrade_registration(tournament_id: int, registration_number: str, payload: UpgradeExecuteCreate,
                         admin: Annotated[User, Depends(require_admin)],
                         session: Annotated[Session, Depends(get_session)]) -> UpgradeExecutionRecord:
    return registration_upgrades.execute_registration_upgrade(session, admin, tournament_id, registration_number,
        target_id=payload.target_offering_id, expected_version=payload.expected_version,
        mode=payload.mode, request_id=payload.request_id, requirements_checked=payload.requirements_checked,
        expected_price_amount=payload.expected_price_amount, expected_received=payload.expected_received)


@router.get("/{tournament_id}/messaging-recipients", response_model=list[StaffMessageRecipient])
def list_message_recipients(
    tournament_id: int,
    request: Request,
    admin: Annotated[User, Depends(require_admin)],
    session: Annotated[Session, Depends(get_session)],
) -> list[MessagingRecipientEmailRecord]:
    return list_messaging_recipients_with_emails(
        session, admin, tournament_id, request.app.state.account_email_reader
    )
