"""Registration routes requiring a signed-in account."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.auth.dependencies import AuthenticatedUser, require_authenticated_user
from app.core.db.session import get_session
from app.core.files import FileStorage, get_file_storage
from app.tournaments.configuration.schemas.tournaments import TagRead, TagSelection
from app.tournaments.registrations.schemas import (
    ParentalConsentFormDownloadUrlRead,
    ParentalConsentFormUploadUrlRead,
    ParentalConsentFormSubmitCreate,
    PersonalRegistrationSummary,
    RegistrationCreate,
    RegistrationUpdate,
    RegistrationRead,
    StaffRegistrationRead,
    UpgradeRequestCreate,
    UpgradeRequestRead,
    UpgradeTargetRead,
)
from app.tournaments.registrations.services import registration_cancellations, registration_upgrades
from app.tournaments.configuration.services import tournament_tags
from app.tournaments.registrations.services.tournament_registrations import (
    build_tournament_registration_read,
    create_tournament_registration,
    issue_registration_parental_consent_form_upload_url,
    list_personal_registrations,
    list_tournament_registrations,
    read_tournament_registration,
    read_tournament_registration_parental_consent_form_download,
    submit_registration_parental_consent_form,
    update_tournament_registration,
)
from app.tournaments.configuration.models import TournamentTag
from app.tournaments.registrations.models import RegistrationUpgradeRequest
from app.tournaments.registrations.schemas import PersonalRegistrationRecord, UpgradeTargetRecord

router = APIRouter(
    prefix="/api", dependencies=[Depends(require_authenticated_user)]
)


@router.post(
    "/tournaments/{tournament_id}/registrations/parental-consent-form/upload-url",
    response_model=ParentalConsentFormUploadUrlRead,
)
def issue_parental_consent_form_upload_url(
    tournament_id: int,
    user: AuthenticatedUser,
    session: Annotated[Session, Depends(get_session)],
    file_storage: Annotated[FileStorage, Depends(get_file_storage)],
) -> ParentalConsentFormUploadUrlRead:
    storage_key, upload_url, expires_in_seconds, required_headers = (
        issue_registration_parental_consent_form_upload_url(
            session, tournament_id, user, file_storage
        )
    )
    return ParentalConsentFormUploadUrlRead(
        storage_key=storage_key,
        upload_url=upload_url,
        expires_in_seconds=expires_in_seconds,
        required_headers=required_headers,
    )


@router.post(
    "/tournaments/{tournament_id}/registrations",
    response_model=RegistrationRead,
    status_code=status.HTTP_201_CREATED,
)
def register_for_tournament(
    tournament_id: int,
    payload: RegistrationCreate,
    request: Request,
    user: AuthenticatedUser,
    session: Annotated[Session, Depends(get_session)],
    file_storage: Annotated[FileStorage, Depends(get_file_storage)],
) -> RegistrationRead:
    if request.client is None:
        raise HTTPException(status_code=503, detail="Client address unavailable")
    tournament_registration = create_tournament_registration(
        session,
        tournament_id,
        user,
        payload,
        request.client.host,
        file_storage=file_storage,
    )
    return build_tournament_registration_read(tournament_registration)


@router.get(
    "/tournaments/{tournament_id}/registrations",
    response_model=list[RegistrationRead | StaffRegistrationRead],
)
def list_visible_tournament_registrations(
    tournament_id: int,
    user: AuthenticatedUser,
    session: Annotated[Session, Depends(get_session)],
) -> list[RegistrationRead | StaffRegistrationRead]:
    return list_tournament_registrations(session, tournament_id, user)


@router.get(
    "/tournaments/{tournament_id}/registrations/{registration_number}",
    response_model=RegistrationRead | StaffRegistrationRead,
)
def get_tournament_registration_details(
    tournament_id: int,
    registration_number: str,
    user: AuthenticatedUser,
    session: Annotated[Session, Depends(get_session)],
) -> RegistrationRead | StaffRegistrationRead:
    return read_tournament_registration(session, tournament_id, registration_number, user)


@router.patch(
    "/tournaments/{tournament_id}/registrations/{registration_number}",
    response_model=RegistrationRead,
)
def correct_tournament_registration(
    tournament_id: int,
    registration_number: str,
    payload: RegistrationUpdate,
    user: AuthenticatedUser,
    session: Annotated[Session, Depends(get_session)],
) -> RegistrationRead:
    registration = update_tournament_registration(
        session, tournament_id, registration_number, user, payload
    )
    return build_tournament_registration_read(registration)


@router.post(
    "/tournaments/{tournament_id}/registrations/{registration_number}/cancel",
    status_code=status.HTTP_204_NO_CONTENT,
)
def cancel_registration_for_tournament(
    tournament_id: int,
    registration_number: str,
    user: AuthenticatedUser,
    session: Annotated[Session, Depends(get_session)],
) -> None:
    registration_cancellations.cancel_tournament_registration(
        session, tournament_id, registration_number, user
    )


@router.post(
    "/tournaments/{tournament_id}/registrations/{registration_number}/parental-consent-form",
    response_model=RegistrationRead,
)
def submit_parental_consent_form(
    tournament_id: int,
    registration_number: str,
    payload: ParentalConsentFormSubmitCreate,
    user: AuthenticatedUser,
    session: Annotated[Session, Depends(get_session)],
    file_storage: Annotated[FileStorage, Depends(get_file_storage)],
) -> RegistrationRead:
    registration = submit_registration_parental_consent_form(
        session, tournament_id, registration_number, user,
        storage_key=payload.storage_key, original_file_name=payload.original_file_name,
        file_storage=file_storage,
    )
    return build_tournament_registration_read(registration)


@router.get(
    "/tournaments/{tournament_id}/registrations/{registration_number}/parental-consent-form",
    response_model=ParentalConsentFormDownloadUrlRead,
)
def get_parental_consent_form_download_url(
    tournament_id: int,
    registration_number: str,
    user: AuthenticatedUser,
    session: Annotated[Session, Depends(get_session)],
    file_storage: Annotated[FileStorage, Depends(get_file_storage)],
) -> ParentalConsentFormDownloadUrlRead:
    download_url, content_type, expires_in_seconds = (
        read_tournament_registration_parental_consent_form_download(
            session, tournament_id, registration_number, user, file_storage
        )
    )
    return ParentalConsentFormDownloadUrlRead(
        download_url=download_url,
        content_type=content_type,
        expires_in_seconds=expires_in_seconds,
    )


@router.get("/tournaments/{tournament_id}/registrations/{number}/tags", response_model=list[TagRead])
def get_registration_tags(
    tournament_id: int,
    number: str,
    user: AuthenticatedUser,
    session: Annotated[Session, Depends(get_session)],
) -> list[TournamentTag]:
    return tournament_tags.read_or_replace_registration_tags(session, tournament_id, number, user)


@router.patch("/tournaments/{tournament_id}/registrations/{number}/tags", response_model=list[TagRead])
def update_registration_tags(
    tournament_id: int,
    number: str,
    payload: TagSelection,
    user: AuthenticatedUser,
    session: Annotated[Session, Depends(get_session)],
) -> list[TournamentTag]:
    return tournament_tags.read_or_replace_registration_tags(session, tournament_id, number, user, payload.tag_ids)


@router.get("/tournaments/registrations", response_model=list[PersonalRegistrationSummary])
def list_my_registrations(
    user: AuthenticatedUser, session: Annotated[Session, Depends(get_session)]
) -> list[PersonalRegistrationRecord]:
    return list_personal_registrations(session, user)


@router.post("/tournaments/{tournament_id}/registrations/{registration_number}/upgrade-requests", response_model=UpgradeRequestRead, status_code=201)
def request_registration_upgrade(tournament_id: int, registration_number: str, payload: UpgradeRequestCreate,
                                 user: AuthenticatedUser, session: Annotated[Session, Depends(get_session)]) -> RegistrationUpgradeRequest:
    return registration_upgrades.create_upgrade_request(session, user, tournament_id, registration_number,
        payload.target_offering_id, payload.expected_version)


@router.get("/tournaments/{tournament_id}/registrations/{registration_number}/upgrade-requests", response_model=list[UpgradeRequestRead])
def list_registration_upgrade_requests(tournament_id: int, registration_number: str,
                                       user: AuthenticatedUser, session: Annotated[Session, Depends(get_session)]) -> list[RegistrationUpgradeRequest]:
    return registration_upgrades.list_upgrade_requests(session, user, tournament_id, registration_number)


@router.get("/tournaments/{tournament_id}/registrations/{registration_number}/upgrade-targets", response_model=list[UpgradeTargetRead])
def list_registration_upgrade_targets(tournament_id: int, registration_number: str,
                                      user: AuthenticatedUser, session: Annotated[Session, Depends(get_session)]) -> list[UpgradeTargetRecord]:
    return registration_upgrades.list_upgrade_target_offerings(session, user, tournament_id, registration_number)
