"""Explicit tournament API contracts. Private registration fields stay in the model."""

from __future__ import annotations

import re
from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Literal
from uuid import UUID

from pydantic_core import PydanticCustomError

from pydantic import (
    AwareDatetime,
    BaseModel,
    ConfigDict,
    Field,
    StrictBool,
    StringConstraints,
    field_validator,
    model_validator,
)

from app.karlmart.catalog.schemas import ProductDraft
from app.tournaments.configuration.slugs import TOURNAMENT_SLUG_PATTERN


Modality = Literal[
    "longsword",
    "sabre",
    "rapier",
    "rapier_dagger",
    "singlestick",
    "sword_buckler",
    "sidesword",
]

CompetitionFormat = Literal[
    "none",
    "round_robin",
    "double_elimination",
    "single_elimination",
    "swiss",
]

QualificationFormat = Literal[
    "none",
    "round_robin",
    "double_elimination",
    "single_elimination",
    "swiss",
]


class ModalityPoints(BaseModel):
    model_config = ConfigDict(extra="forbid")

    limbs: int = Field(ge=0, le=3, strict=True)
    torso: int = Field(ge=0, le=3, strict=True)
    head: int = Field(ge=0, le=3, strict=True)

    @model_validator(mode="after")
    def validate_points(self):
        if self.limbs == self.torso == self.head == 0:
            raise ValueError(
                "At least one region must award points"
            )

        return self


class TournamentModality(BaseModel):
    model_config = ConfigDict(extra="forbid")

    modality: Modality
    points: ModalityPoints = Field(default_factory=lambda: ModalityPoints(limbs=1, torso=2, head=3))
    competitor_capacity: int | None = Field(default=None, ge=0)
    control_points: int | None = Field(default=None, ge=0, strict=True)
    max_exchanges_per_match: int = Field(default=7, gt=0, strict=True)
    max_exchanges_per_match_by_phase: dict[Literal["qualification","finals","qualification_ties","final_ties"], Annotated[int, Field(gt=0, strict=True)]] = Field(default_factory=dict)
    match_time_limit_seconds: int = Field(default=180, gt=0, strict=True)


ScoringMethod = Literal[
    "clean",
    "subtraction",
    "afterblow",
]


ControlPointsMode = Literal["unchanged", "add_one", "specific"]


class ControlPointsConfig(BaseModel):
    model_config = ConfigDict(extra="forbid")

    mode: ControlPointsMode = "specific"
    value: int | None = Field(default=3, strict=True)


class ScoringConfig(BaseModel):
    model_config = ConfigDict(extra="forbid")

    method: ScoringMethod = "clean"

    double_enabled: bool = Field(
        default=False,
        strict=True,
    )

    control_points: ControlPointsConfig = Field(default_factory=ControlPointsConfig)


class ArenaDefinition(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    number: int = Field(ge=1, le=60, strict=True)
    club: str = Field(default="", max_length=200)
    name: str = Field(default="", max_length=200)
    judge_name: str = Field(default="", max_length=200)


class BracketSettings(BaseModel):
    model_config = ConfigDict(extra="forbid")

    scoring: ScoringConfig = Field(
        default_factory=ScoringConfig
    )

    modalities: list[TournamentModality] = Field(
        min_length=1,
        max_length=7,
    )

    avoid_club_opponents: bool = False
    avoid_club_judges: bool = False
    qualification_format: QualificationFormat = "swiss"
    finals_format: CompetitionFormat = "round_robin"
    arenas: list[ArenaDefinition] = Field(default_factory=list, max_length=60)

    @model_validator(mode="after")
    def validate_modalities(self):
        names = [
            item.modality
            for item in self.modalities
        ]

        if len(names) != len(set(names)):
            raise ValueError("Duplicate modalities")

        numbers = [arena.number for arena in self.arenas]
        if numbers != list(range(1, len(numbers) + 1)):
            raise ValueError("Arenas must be numbered consecutively from 1")

        return self
    

class DisciplineCapacity(BaseModel):
    id: int
    discipline: str
    capacity: int | None
    occupied: int


class TournamentCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    bracket_settings: BracketSettings | None = None

    name: str = Field(min_length=1, max_length=200)
    slug: str | None = None
    description: str | None = None
    starts_at: AwareDatetime
    ends_at: AwareDatetime | None = None
    is_internal: bool
    registration_opens_on: date | None = None
    registration_closes_on: date | None = None
    is_registration_closed: bool = False
    payment_due_at: AwareDatetime | None = None
    location: str | None = Field(default=None, max_length=300)
    schedule: str | None = None
    equipment_requirements: str | None = None
    refunds_allowed: StrictBool = False
    pix_key: str | None = Field(default=None, max_length=512)

    @model_validator(mode="after")
    def validate_competition_format(self):
        settings = self.bracket_settings

        if settings is not None:
            if settings.qualification_format == "none" and settings.finals_format == "none":
                raise PydanticCustomError(
                    "unsupported_competition_format", "Unsupported competition format"
                )
            if settings.qualification_format not in ("none", "swiss"):
                raise PydanticCustomError(
                    "unsupported_competition_format", "Unsupported competition format"
                )
            if settings.finals_format not in ("none", "round_robin"):
                raise PydanticCustomError(
                    "unsupported_competition_format", "Unsupported competition format"
                )

        return self


    @model_validator(mode="after")
    def validate_scoring_method(self):
        settings = self.bracket_settings

        if settings is None:
            return self

        scoring = settings.scoring

        if (
            scoring.method != "clean"
            or scoring.double_enabled
        ):
            raise PydanticCustomError(
                "unsupported_scoring_method", "Unsupported scoring method"
            )

        if (
            scoring.control_points.mode != "specific"
            or scoring.control_points.value is None or scoring.control_points.value < 0
        ):
            raise PydanticCustomError(
                "unsupported_control_points", "Unsupported control points"
            )

        return self

    @field_validator("name")
    @classmethod
    def strip_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Tournament name cannot be blank")
        return value

    @field_validator("slug")
    @classmethod
    def validate_slug(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        if not value:
            return None
        if not re.fullmatch(TOURNAMENT_SLUG_PATTERN, value) or len(value) > 100:
            raise ValueError(
                "Tournament slug must be lowercase words separated by single hyphens"
            )
        return value

    @model_validator(mode="after")
    def validate_date_order(self) -> "TournamentCreate":
        if self.ends_at is not None and self.ends_at < self.starts_at:
            raise ValueError("ends_at must not precede starts_at")
        if (
            self.registration_opens_on is not None
            and self.registration_closes_on is not None
            and self.registration_closes_on < self.registration_opens_on
        ):
            raise ValueError(
                "registration_closes_on must not precede registration_opens_on"
            )
        return self


class OfferingProductDraft(ProductDraft):
    disciplines: list[Modality] = Field(default_factory=list)
    max_disciplines_per_registration: int = Field(default=1, ge=1)
    consumes_capacity: bool = True


class StaffTournamentCreate(TournamentCreate):
    bracket_settings: BracketSettings
    existing_product_ids: list[int] = Field(default_factory=list)
    new_products: list[OfferingProductDraft] = Field(default_factory=list)


class OfferingInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    existing_product_ids: list[int] = Field(default_factory=list)
    new_products: list[OfferingProductDraft] = Field(default_factory=list)


class LinkedTournamentRead(BaseModel):
    id: int
    name: str
    offering_id: int
    consumes_capacity: bool
    capacity_editable: bool
    bracket_settings: BracketSettings | None = None


class StaffProductRead(BaseModel):
    id: int
    name: str
    description: str
    is_active: bool
    price_id: int | None
    amount: Decimal | None
    currency: str | None
    tournaments: list[LinkedTournamentRead]


class StaffRegistrationTotals(BaseModel):
    total: int
    confirmed_count: int


class TournamentRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    slug: str
    description: str | None
    starts_at: datetime
    ends_at: datetime | None
    is_internal: bool
    registration_opens_on: date | None
    registration_closes_on: date | None
    is_registration_closed: bool
    payment_due_at: datetime | None
    location: str | None
    schedule: str | None
    equipment_requirements: str | None
    refunds_allowed: bool
    acceptance_content: dict[str, dict]
    acceptance_tokens: dict[str, str]
    created_at: datetime


class TournamentList(BaseModel):
    items: list[TournamentRead]
    total: int
    limit: int
    offset: int


class StaffTournamentRead(TournamentRead):
    pix_key: str | None
    bracket_settings: BracketSettings | None = None
    cover_file_name: str | None = None
    cover_content_type: str | None = None


class StaffTournamentList(BaseModel):
    items: list[StaffTournamentRead]
    total: int
    limit: int
    offset: int


class RegistrationDetails(BaseModel):
    """Participant-editable registration information."""

    model_config = ConfigDict(extra="forbid")

    full_name: str = Field(min_length=1, max_length=200)
    social_name: str | None = Field(default=None, max_length=200)
    birth_date: date
    identity_document_type: Literal["cpf", "passport"]
    identity_document_number: str = Field(min_length=1, max_length=100)
    email: str = Field(min_length=1, max_length=320)
    phone: str = Field(min_length=1, max_length=40)
    city: str = Field(min_length=1, max_length=150)
    state_or_province: str | None = Field(default=None, max_length=150)
    country: str = Field(min_length=1, max_length=150)
    club: str | None = Field(default=None, max_length=200)
    instructor_name: str | None = Field(default=None, max_length=200)
    hema_experience_description: str | None = Field(default=None, max_length=100)
    hema_started_year: int | None = Field(default=None, ge=1)
    previous_tournament_count: int = Field(ge=0)
    hema_ratings_reference: str | None = Field(default=None, max_length=300)
    handedness: Literal["right", "left", "ambidextrous"] | None = None
    category_or_eligibility_note: str | None = None
    emergency_contact_name: str = Field(min_length=1, max_length=200)
    emergency_contact_phone: str = Field(min_length=1, max_length=40)

    @field_validator("full_name", "identity_document_number", "email", "phone", "city", "country", "emergency_contact_name", "emergency_contact_phone")
    @classmethod
    def require_visible_text(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Required text cannot be blank")
        return value

    @model_validator(mode="after")
    def require_hema_experience(self) -> "RegistrationDetails":
        if not (self.hema_experience_description or "").strip() and self.hema_started_year is None:
            raise ValueError("HEMA practice duration or start year is required")
        return self


class RegistrationCreate(BaseModel):
    """Participant-supplied fields only. Ownership and acceptance evidence are server-owned."""

    model_config = ConfigDict(extra="forbid")

    disciplines: list[Modality] = Field(default_factory=list)
    tag_ids: list[int] = Field(default_factory=list)
    tournament_product_id: int = Field(gt=0)
    price_id: int = Field(gt=0)
    acceptance_token: str = Field(pattern=r"^[a-f0-9]{64}$")
    acceptance_language: Literal["pt", "en"]
    full_name: str = Field(min_length=1, max_length=200)
    social_name: str | None = Field(default=None, max_length=200)
    birth_date: date
    identity_document_type: Literal["cpf", "passport"]
    identity_document_number: str = Field(min_length=1, max_length=100)
    email: str = Field(min_length=1, max_length=320)
    phone: str = Field(min_length=1, max_length=40)
    city: str = Field(min_length=1, max_length=150)
    state_or_province: str | None = Field(default=None, max_length=150)
    country: str = Field(min_length=1, max_length=150)
    club: str | None = Field(default=None, max_length=200)
    instructor_name: str | None = Field(default=None, max_length=200)
    hema_experience_description: str | None = Field(default=None, max_length=100)
    hema_started_year: int | None = Field(default=None, ge=1)
    previous_tournament_count: int = Field(ge=0)
    hema_ratings_reference: str | None = Field(default=None, max_length=300)
    handedness: Literal["right", "left", "ambidextrous"] | None = None
    category_or_eligibility_note: str | None = None
    emergency_contact_name: str = Field(min_length=1, max_length=200)
    emergency_contact_phone: str = Field(min_length=1, max_length=40)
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
        "full_name",
        "identity_document_number",
        "email",
        "phone",
        "city",
        "country",
        "emergency_contact_name",
        "emergency_contact_phone",
    )
    @classmethod
    def require_visible_text(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Required text cannot be blank")
        return value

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
    def require_hema_experience(self) -> "RegistrationCreate":
        if (
            not (self.hema_experience_description or "").strip()
            and self.hema_started_year is None
        ):
            raise ValueError("HEMA practice duration or start year is required")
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


class PaymentProofUploadUrlCreate(BaseModel):
    original_file_name: str = Field(default="", max_length=255)


class PaymentProofUploadUrlRead(BaseModel):
    storage_key: str
    upload_url: str
    expires_in_seconds: int
    required_headers: dict[str, str]


class PaymentProofSubmitCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    storage_key: str = Field(min_length=1, max_length=512)
    original_file_name: str = Field(min_length=1, max_length=255)


class ParentalConsentFormSubmitCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    storage_key: str = Field(min_length=1, max_length=512)
    original_file_name: str = Field(min_length=1, max_length=255)


class PaymentProofDownloadUrlRead(BaseModel):
    download_url: str
    content_type: str
    expires_in_seconds: int


class RegistrationPaymentProofSummary(BaseModel):
    original_file_name: str
    content_type: str
    size_bytes: int
    submitted_at: datetime


class RegistrationPaymentProofHistory(RegistrationPaymentProofSummary):
    id: int
    review: CurrentPaymentProofReview | None = None


class PixPaymentOptionRead(BaseModel):
    pix_key: str | None


class RegistrationPaymentOptions(BaseModel):
    pix: PixPaymentOptionRead


class CurrentPaymentProofReview(BaseModel):
    document_id: int
    decision: str
    rejection_reason: str | None
    reviewed_at: datetime


class RegistrationPaymentInstructions(BaseModel):
    registration_number: str
    registration_fee_amount: Decimal | None
    amount_received: Decimal | None = None
    payment_due_at: datetime | None
    payment_options: RegistrationPaymentOptions
    latest_payment_proof: RegistrationPaymentProofSummary | None
    current_review: CurrentPaymentProofReview | None = None
    proof_history: list[RegistrationPaymentProofHistory] = []


class RegistrationRefundRead(BaseModel):
    amount_owed: Decimal
    refund_status: str
    due_on: date
    completed_at: datetime | None


class StaffRegistrationRefundRead(RegistrationRefundRead):
    id: int
    tournament_id: int
    tournament_name: str
    registration_number: str
    full_name: str
    obligated_at: datetime


class RegistrationRefundObligationRead(RegistrationRefundRead):
    id: int


class RegistrationRefundCollectionRead(BaseModel):
    refund_status: Literal["awaiting_refund", "completed"] | None
    obligations: list[RegistrationRefundObligationRead]


class StaffRegistrationRefundQueue(BaseModel):
    items: list[StaffRegistrationRefundRead]
    total: int
    limit: int
    offset: int


class RefundCompletionCreate(BaseModel):
    completed_at: datetime


class RefundCompletionRead(BaseModel):
    notification_result: str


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


class StaffPaymentReviewQueueItem(BaseModel):
    registration_number: str
    tournament_id: int
    tournament_name: str
    full_name: str
    registration_status: str
    document_id: int
    submitted_at: datetime


class StaffPaymentReviewQueue(BaseModel):
    items: list[StaffPaymentReviewQueueItem]
    total: int
    limit: int
    offset: int


class PaymentProofReviewRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    document_id: int
    decision: str
    reviewed_by_user_id: UUID
    reviewed_at: datetime
    rejection_reason: str | None


class StaffReviewDocumentRead(BaseModel):
    id: int
    document_type: str
    original_file_name: str
    content_type: str
    size_bytes: int
    submitted_at: datetime


class StaffPaymentReviewDetail(BaseModel):
    consumes_capacity: bool
    registration: StaffRegistrationRead
    tournament_name: str
    registration_fee_amount: Decimal | None
    payment_due_at: datetime | None
    disciplines: list[DisciplineCapacity]
    equipment_requirements: str | None
    latest_document_id: int | None
    documents: list[StaffReviewDocumentRead]
    reviews: list[PaymentProofReviewRead]


class PaymentReviewDecisionCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    document_id: int = Field(gt=0)
    decision: Literal["approved", "rejected"]
    amount_received: Decimal | None = Field(
        default=None, ge=0, max_digits=12, decimal_places=2, allow_inf_nan=False
    )
    requirements_checked: StrictBool = False
    rejection_reason: str | None = None

    @model_validator(mode="after")
    def require_decision_evidence(self) -> "PaymentReviewDecisionCreate":
        if self.decision == "approved":
            if self.amount_received is None or not self.requirements_checked:
                raise ValueError(
                    "Approval requires amount_received and checked participation requirements"
                )
            if self.rejection_reason is not None:
                raise ValueError("Approval cannot include a rejection reason")
        else:
            self.rejection_reason = (self.rejection_reason or "").strip()
            if not self.rejection_reason:
                raise ValueError("Rejection requires a reason")
            if self.amount_received is not None:
                raise ValueError("Rejection cannot include a received amount")
        return self


class PaymentReviewDecisionRead(BaseModel):
    review: PaymentProofReviewRead
    registration_status: str
    notification_result: Literal[
        "not_required", "sent", "lookup_failed", "unavailable", "send_failed"
    ]


class TournamentProductRead(BaseModel):
    capacity_full: bool = False
    consumes_capacity: bool = True
    id: int
    product_id: int
    name: str
    description: str
    price_id: int | None
    amount: Decimal | None
    currency: str | None


class TagInput(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    name: str = Field(min_length=1, max_length=200)
    eligibility_description: str = Field(min_length=1)


class TagRead(TagInput):
    model_config = ConfigDict(from_attributes=True)
    id: int
    tournament_id: int


class TagSelection(BaseModel):
    model_config = ConfigDict(extra="forbid")
    tag_ids: list[int]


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


class PolicyDocumentPublish(BaseModel):
    model_config = ConfigDict(extra="forbid")
    storage_key: str = Field(min_length=1, max_length=512)
    original_file_name: str = Field(min_length=1, max_length=255)


class AdditionalDocumentPublish(PolicyDocumentPublish):
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]


class DocumentUpdate(BaseModel):
    """Staff change to one document. Supply a title, a visibility, or both."""

    model_config = ConfigDict(extra="forbid")
    title: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)] | None = None
    is_public: StrictBool | None = None

    @model_validator(mode="after")
    def require_a_change(self) -> DocumentUpdate:
        supplied = {name: getattr(self, name) for name in self.model_fields_set}
        if not supplied or any(value is None for value in supplied.values()):
            raise ValueError("Supply a title or is_public, without null values")
        return self


class AdditionalDocumentRead(BaseModel):
    id: int
    document_id: int
    title: str
    is_public: bool
    original_file_name: str
    content_type: str
    size_bytes: int


def additional_document_read(version) -> AdditionalDocumentRead:
    file = version.archive.file
    return AdditionalDocumentRead(
        id=version.id,
        document_id=version.document.id,
        title=version.document.title,
        is_public=version.document.is_public,
        original_file_name=file.original_file_name,
        content_type=file.content_type,
        size_bytes=file.size_bytes,
    )


class PolicyDocumentRead(BaseModel):
    id: int
    document_id: int
    title: str
    purpose: str
    is_public: bool
    original_file_name: str
    content_type: str
    size_bytes: int


def policy_document_read(document) -> PolicyDocumentRead:
    file = document.archive.file
    return PolicyDocumentRead(
        id=document.id,
        document_id=document.document.id,
        title=document.document.title,
        purpose=document.document.purpose,
        is_public=document.document.is_public,
        original_file_name=file.original_file_name,
        content_type=file.content_type,
        size_bytes=file.size_bytes,
    )


class PublicDocumentRead(BaseModel):
    """A document staff made public. Carries no registration or payment data."""

    document_id: int
    tournament_id: int
    tournament_name: str
    title: str
    purpose: str | None
    original_file_name: str
    content_type: str
    size_bytes: int


class PublicDocumentList(BaseModel):
    items: list[PublicDocumentRead]
    total: int
    limit: int
    offset: int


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


class OfferingCapacityUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    consumes_capacity: bool


class OfferingCapacityRead(BaseModel):
    id: int
    consumes_capacity: bool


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
