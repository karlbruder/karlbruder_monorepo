"""Tournament registration API contracts."""

from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, StrictBool, field_validator, model_validator

from app.tournaments.configuration.schemas.bracket_settings import DisciplineSlug
from app.tournaments.configuration.schemas.tournaments import TagRead
from app.tournaments.exceptions import CombinedFieldRuleError
from app.tournaments.schemas import OMITTED
from collections.abc import Sequence
from typing import TypedDict
from sqlalchemy import RowMapping
from app.tournaments.configuration.models import TournamentTag


def require_visible_text(value: str) -> str:
    value = value.strip()
    if not value:
        raise ValueError("Required text cannot be blank")
    return value


def require_hema_experience(description: str | None, started_year: int | None) -> None:
    if not (description or "").strip() and started_year is None:
        raise CombinedFieldRuleError("HEMA practice duration or start year is required")


_VISIBLE = AfterValidator(require_visible_text)
PersonName = Annotated[str, Field(min_length=1, max_length=200), _VISIBLE]
SocialName = Annotated[str, Field(max_length=200)]
IdentityDocumentType = Literal["cpf", "passport"]
IdentityDocumentNumber = Annotated[str, Field(min_length=1, max_length=100), _VISIBLE]
EmailAddress = Annotated[str, Field(min_length=1, max_length=320), _VISIBLE]
PhoneNumber = Annotated[str, Field(min_length=1, max_length=40), _VISIBLE]
PlaceName = Annotated[str, Field(min_length=1, max_length=150), _VISIBLE]
RegionName = Annotated[str, Field(max_length=150)]
ClubOrInstructorName = Annotated[str, Field(max_length=200)]
HemaExperienceDescription = Annotated[str, Field(max_length=100)]
HemaStartedYear = Annotated[int, Field(ge=1)]
PreviousTournamentCount = Annotated[int, Field(ge=0)]
HemaRatingsReference = Annotated[str, Field(max_length=300)]
Handedness = Literal["right", "left", "ambidextrous"]


class RegistrationUpdate(BaseModel):
    """Participant fields to correct. An omitted field keeps its stored value.

    The service checks the HEMA experience rule, which needs the stored values.
    """

    model_config = ConfigDict(extra="forbid")

    full_name: PersonName = OMITTED
    social_name: SocialName | None = None
    birth_date: date = OMITTED
    identity_document_type: IdentityDocumentType = OMITTED
    identity_document_number: IdentityDocumentNumber = OMITTED
    email: EmailAddress = OMITTED
    phone: PhoneNumber = OMITTED
    city: PlaceName = OMITTED
    state_or_province: RegionName | None = None
    country: PlaceName = OMITTED
    club: ClubOrInstructorName | None = None
    instructor_name: ClubOrInstructorName | None = None
    hema_experience_description: HemaExperienceDescription | None = None
    hema_started_year: HemaStartedYear | None = None
    previous_tournament_count: PreviousTournamentCount = OMITTED
    hema_ratings_reference: HemaRatingsReference | None = None
    handedness: Handedness | None = None
    category_or_eligibility_note: str | None = None
    emergency_contact_name: PersonName = OMITTED
    emergency_contact_phone: PhoneNumber = OMITTED


class RegistrationCreate(BaseModel):
    """Participant-supplied fields only. Ownership and acceptance evidence are server-owned."""

    model_config = ConfigDict(extra="forbid")

    disciplines: list[DisciplineSlug] = Field(default_factory=list)
    tag_ids: list[int] = Field(default_factory=list)
    tournament_product_id: int = Field(gt=0)
    price_id: int = Field(gt=0)
    acceptance_token: str = Field(pattern=r"^[a-f0-9]{64}$")
    acceptance_language: Literal["pt", "en"]
    full_name: PersonName
    social_name: SocialName | None = None
    birth_date: date
    identity_document_type: IdentityDocumentType
    identity_document_number: IdentityDocumentNumber
    email: EmailAddress
    phone: PhoneNumber
    city: PlaceName
    state_or_province: RegionName | None = None
    country: PlaceName
    club: ClubOrInstructorName | None = None
    instructor_name: ClubOrInstructorName | None = None
    hema_experience_description: HemaExperienceDescription | None = None
    hema_started_year: HemaStartedYear | None = None
    previous_tournament_count: PreviousTournamentCount
    hema_ratings_reference: HemaRatingsReference | None = None
    handedness: Handedness | None = None
    category_or_eligibility_note: str | None = None
    emergency_contact_name: PersonName
    emergency_contact_phone: PhoneNumber
    declares_truthful_information: StrictBool
    declares_has_required_equipment: StrictBool
    declares_physically_fit: StrictBool
    accepts_rules: StrictBool
    accepts_data_processing: StrictBool
    acknowledges_inherent_risks: StrictBool
    accepts_cancellation_policy: StrictBool
    parental_consent_form_storage_key: str | None = Field(default=None, max_length=512)
    parental_consent_form_original_file_name: str | None = Field(
        default=None, max_length=255
    )

    @field_validator(
        "declares_truthful_information",
        "declares_has_required_equipment",
        "declares_physically_fit",
        "accepts_rules",
        "accepts_data_processing",
        "acknowledges_inherent_risks",
        "accepts_cancellation_policy",
    )
    @classmethod
    def require_declaration(cls, value: bool) -> bool:
        if not value:
            raise ValueError("Required declaration must be accepted")
        return value

    @model_validator(mode="after")
    def validate_experience_and_consent_form(self) -> "RegistrationCreate":
        require_hema_experience(self.hema_experience_description, self.hema_started_year)
        if (
            self.parental_consent_form_storage_key
            and not (self.parental_consent_form_original_file_name or "").strip()
        ):
            raise ValueError(
                "Parental consent form original file name is required when a storage key is sent"
            )
        return self


class ParentalConsentFormUploadUrlRead(BaseModel):
    storage_key: str
    upload_url: str
    expires_in_seconds: int
    required_headers: dict[str, str]


class ParentalConsentFormDownloadUrlRead(BaseModel):
    download_url: str
    content_type: str
    expires_in_seconds: int


class ParentalConsentFormSubmitCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    storage_key: str = Field(min_length=1, max_length=512)
    original_file_name: str = Field(min_length=1, max_length=255)


class RegistrationRead(BaseModel):
    """Owner-only registration view. Never exposes staff-only safety notes or IP evidence."""

    model_config = ConfigDict(from_attributes=True)

    tournament_id: int
    registration_number: str
    registration_status: str
    discipline_entries: dict[str,str] = Field(default_factory=dict)
    product_name: str | None = None
    product_description: str | None = None
    upgrade_version: int = 0
    upgrade_history: list[dict] = []
    parental_consent_required: bool
    parental_consent_form_available: bool
    full_name: str
    social_name: str | None
    birth_date: date
    identity_document_type: str
    identity_document_number: str
    email: str
    phone: str
    city: str
    state_or_province: str | None
    country: str
    club: str | None
    instructor_name: str | None
    hema_experience_description: str | None
    hema_started_year: int | None
    previous_tournament_count: int
    hema_ratings_reference: str | None
    handedness: str | None
    category_or_eligibility_note: str | None
    emergency_contact_name: str
    emergency_contact_phone: str
    declares_truthful_information: bool
    declares_has_required_equipment: bool
    declares_physically_fit: bool
    accepts_rules: bool
    accepts_data_processing: bool
    acknowledges_inherent_risks: bool
    accepts_cancellation_policy: bool
    accepted_at: datetime
    rules_version_id: int | None
    cancellation_policy_version_id: int | None
    created_at: datetime
    updated_at: datetime


class StaffRegistrationRead(RegistrationRead):
    """Complete staff view, including restricted safety and acceptance evidence."""

    verified_amount_received: Decimal
    payment_status: Literal["awaiting_payment", "awaiting_payment_confirmation", "proof_rejected", "confirmed", "awaiting_refund", "refunded"]

    id: int
    user_id: UUID
    email_normalized: str
    identity_document_number_normalized: str
    accepted_from_ip: str
    staff_safety_note: str | None


class DisciplineCapacity(BaseModel):
    id: int
    discipline: str
    capacity: int | None
    occupied: int


class StaffRegistrationTotals(BaseModel):
    total: int
    confirmed_count: int


class StaffRegistrationSummaryRead(BaseModel):
    consumes_capacity: bool
    product_name: str | None
    parental_consent_required: bool
    registration_number: str
    full_name: str
    social_name: str | None
    registration_status: str
    tags: list[TagRead]


class StaffAthleteSummaryRead(StaffRegistrationSummaryRead):
    payment_status: Literal["awaiting_payment", "awaiting_payment_confirmation", "proof_rejected", "confirmed", "awaiting_refund", "refunded"]


class StaffWaitlistRead(BaseModel):
    disciplines: list[DisciplineCapacity]
    registrations: list[StaffRegistrationSummaryRead]


class WaitlistConfirmationRead(BaseModel):
    registration_status: str


class PersonalRegistrationSummary(BaseModel):
    tournament_id: int
    tournament_name: str
    registration_number: str
    registration_status: str


class SummaryCounts(BaseModel):
    total: int
    confirmed: int
    cancelled: int
    occupied_seats: int


class SummaryMetric(BaseModel):
    amount: str
    complete: bool
    missing_registration_count: int


class SummaryMoney(BaseModel):
    currency: Literal["BRL"]
    registration_prices: SummaryMetric
    discounts: SummaryMetric
    after_discounts: SummaryMetric
    received: SummaryMetric


class SummaryProduct(BaseModel):
    consumes_capacity: bool
    tournament_product_id: int | None
    name: str | None
    available_for_registration: bool
    counts: SummaryCounts
    money: SummaryMoney


class RegistrationSummaryRead(BaseModel):
    disciplines: list[DisciplineCapacity]
    tournament_id: int
    generated_at: datetime
    counts: SummaryCounts
    money: SummaryMoney
    products: list[SummaryProduct]


class UpgradeRequestCreate(BaseModel):
    target_offering_id: int = Field(gt=0)
    expected_version: int = Field(ge=0)


class UpgradeRequestRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    source_version: int
    source_offering_id: int
    target_offering_id: int
    price_id: int
    quoted_amount: Decimal
    product_name: str
    product_description: str
    status: str
    created_at: datetime


class UpgradeExecuteCreate(BaseModel):
    target_offering_id: int = Field(gt=0)
    mode: Literal["paid", "complimentary"]
    request_id: int | None = Field(default=None, gt=0)
    requirements_checked: bool
    expected_version: int = Field(ge=0)
    expected_price_amount: Decimal | None = Field(default=None, ge=0)
    expected_received: Decimal | None = Field(default=None, ge=0)


class UpgradeExecuteRead(BaseModel):
    version: int
    price_amount: Decimal
    received: Decimal
    previous_discount: Decimal
    discount_increment: Decimal
    total_discount: Decimal


class UpgradeTargetRead(BaseModel):
    offering_id: int
    name: str
    description: str
    price_id: int
    amount: Decimal


class StaffUpgradeRequestRead(BaseModel):
    id: int
    tournament_id: int
    tournament_name: str
    registration_number: str
    full_name: str
    product_name: str
    quoted_amount: Decimal
    created_at: datetime


class StaffUpgradeRequestQueue(BaseModel):
    items: list[StaffUpgradeRequestRead]
    total: int
    offset: int
    limit: int


class StaffMessageRecipient(BaseModel):
    user_id: UUID
    name: str
    email: str | None


class PersonalRegistrationRecord(TypedDict):
    tournament_id: int
    tournament_name: str
    registration_number: str
    registration_status: str


class StaffRegistrationSummaryRecord(TypedDict):
    registration_number: str
    full_name: str
    social_name: str | None
    registration_status: str
    payment_status: str
    product_name: str | None
    consumes_capacity: bool
    parental_consent_required: bool
    tags: list[TournamentTag]


class DisciplineCapacityRecord(TypedDict):
    id: int
    discipline: str
    capacity: int | None
    occupied: int


class WaitlistRecord(TypedDict):
    disciplines: list[DisciplineCapacityRecord]
    registrations: list[StaffRegistrationSummaryRecord]


class RegistrationStatusRecord(TypedDict):
    registration_status: str


class RegistrationTotalsRecord(TypedDict):
    total: int
    confirmed_count: int


class MessagingRecipientRecord(TypedDict):
    user_id: str
    name: str


class MessagingRecipientEmailRecord(MessagingRecipientRecord):
    email: str | None


class SummaryMetricRecord(TypedDict):
    amount: str
    complete: bool
    missing_registration_count: int


class SummaryCountsRecord(TypedDict):
    total: int
    confirmed: int
    cancelled: int
    occupied_seats: int


class SummaryMoneyRecord(TypedDict):
    currency: str
    registration_prices: SummaryMetricRecord
    discounts: SummaryMetricRecord
    after_discounts: SummaryMetricRecord
    received: SummaryMetricRecord


class SummaryProductRecord(TypedDict):
    tournament_product_id: int
    name: str
    available_for_registration: bool
    consumes_capacity: bool
    counts: SummaryCountsRecord
    money: SummaryMoneyRecord


class RegistrationSummaryRecord(TypedDict):
    tournament_id: int
    generated_at: datetime
    counts: SummaryCountsRecord
    disciplines: list[DisciplineCapacityRecord]
    money: SummaryMoneyRecord
    products: list[SummaryProductRecord]


class UpgradeExecutionRecord(TypedDict):
    version: int
    price_amount: Decimal
    received: Decimal
    previous_discount: Decimal
    discount_increment: Decimal
    total_discount: Decimal


class UpgradeTargetRecord(TypedDict):
    offering_id: int
    name: str
    description: str | None
    price_id: int
    amount: Decimal


class UpgradeRequestQueueRecord(TypedDict):
    items: Sequence[RowMapping]
    total: int
    offset: int
    limit: int
