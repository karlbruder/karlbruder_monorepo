"""Explicit tournament API contracts. Private registration fields stay in the model."""

from __future__ import annotations

import re
from datetime import date, datetime
from typing import Annotated

from pydantic_core import PydanticCustomError

from pydantic import (
    AfterValidator,
    AwareDatetime,
    BaseModel,
    ConfigDict,
    Field,
    StrictBool,
    StringConstraints,
    model_validator,
)

from app.tournaments.configuration.schemas.bracket_settings import BracketSettings
from app.tournaments.configuration.services.slugs import TOURNAMENT_SLUG_PATTERN
from app.tournaments.exceptions import CombinedFieldRuleError
from app.tournaments.offerings.schemas import OfferingProductDraft
from app.tournaments.schemas import OMITTED
from typing import TypedDict


def strip_tournament_name(value: str) -> str:
    value = value.strip()
    if not value:
        raise ValueError("Tournament name cannot be blank")
    return value


def normalize_requested_slug(value: str) -> str | None:
    """A blank slug asks for a derived one."""
    value = value.strip()
    if not value:
        return None
    if not re.fullmatch(TOURNAMENT_SLUG_PATTERN, value) or len(value) > 100:
        raise ValueError(
            "Tournament slug must be lowercase words separated by single hyphens"
        )
    return value


def require_event_date_order(starts_at: datetime, ends_at: datetime | None) -> None:
    if ends_at is not None and ends_at < starts_at:
        raise CombinedFieldRuleError("ends_at must not precede starts_at")


def require_registration_window_order(opens_on: date | None, closes_on: date | None) -> None:
    if opens_on is not None and closes_on is not None and closes_on < opens_on:
        raise CombinedFieldRuleError(
            "registration_closes_on must not precede registration_opens_on"
        )


TournamentName = Annotated[str, Field(min_length=1, max_length=200), AfterValidator(strip_tournament_name)]
TournamentSlug = Annotated[str, AfterValidator(normalize_requested_slug)]
TournamentLocation = Annotated[str, Field(max_length=300)]
PixKey = Annotated[str, Field(max_length=512)]
TagName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
TagEligibility = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]


class BracketSettingsRules(BaseModel):
    """Which bracket settings are supported, for any body that carries them."""

    model_config = ConfigDict(extra="forbid")

    bracket_settings: BracketSettings | None = None

    @model_validator(mode="after")
    def validate_bracket_format(self):
        settings = self.bracket_settings

        if settings is not None:
            if settings.qualification_format == "none" and settings.finals_format == "none":
                raise PydanticCustomError(
                    "unsupported_bracket_format", "Unsupported bracket format"
                )
            if settings.qualification_format not in ("none", "swiss"):
                raise PydanticCustomError(
                    "unsupported_bracket_format", "Unsupported bracket format"
                )
            if settings.finals_format not in ("none", "round_robin"):
                raise PydanticCustomError(
                    "unsupported_bracket_format", "Unsupported bracket format"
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
            # An omitted value uses the shared one. An explicit null would leave nothing to score with.
            or any(
                item.control_points is None and "control_points" in item.model_fields_set
                for item in settings.disciplines
            )
        ):
            raise PydanticCustomError(
                "unsupported_control_points", "Unsupported control points"
            )

        return self


class TournamentCreate(BracketSettingsRules):
    name: TournamentName
    slug: TournamentSlug | None = None
    description: str | None = None
    starts_at: AwareDatetime
    ends_at: AwareDatetime | None = None
    is_internal: bool
    registration_opens_on: date | None = None
    registration_closes_on: date | None = None
    is_registration_closed: bool = False
    payment_due_at: AwareDatetime | None = None
    location: TournamentLocation | None = None
    schedule: str | None = None
    equipment_requirements: str | None = None
    refunds_allowed: StrictBool = False
    pix_key: PixKey | None = None

    @model_validator(mode="after")
    def validate_date_order(self) -> "TournamentCreate":
        require_event_date_order(self.starts_at, self.ends_at)
        require_registration_window_order(self.registration_opens_on, self.registration_closes_on)
        return self


class TournamentUpdate(BracketSettingsRules):
    """Fields to change. An omitted field keeps its stored value.

    The service checks the date order rules, which need the stored values.
    """

    bracket_settings: BracketSettings = OMITTED
    name: TournamentName = OMITTED
    slug: TournamentSlug | None = None
    description: str | None = None
    starts_at: AwareDatetime = OMITTED
    ends_at: AwareDatetime | None = None
    is_internal: bool = OMITTED
    registration_opens_on: date | None = None
    registration_closes_on: date | None = None
    is_registration_closed: bool = OMITTED
    payment_due_at: AwareDatetime | None = None
    location: TournamentLocation | None = None
    schedule: str | None = None
    equipment_requirements: str | None = None
    refunds_allowed: StrictBool = OMITTED
    pix_key: PixKey | None = None


class StaffTournamentCreate(TournamentCreate):
    bracket_settings: BracketSettings
    existing_product_ids: list[int] = Field(default_factory=list)
    new_products: list[OfferingProductDraft] = Field(default_factory=list)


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


class TagInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: TagName
    eligibility_description: TagEligibility


class TagUpdate(BaseModel):
    """Fields to change. An omitted field keeps its stored value."""

    model_config = ConfigDict(extra="forbid")
    name: TagName = OMITTED
    eligibility_description: TagEligibility = OMITTED


class TagRead(TagInput):
    model_config = ConfigDict(from_attributes=True)
    id: int
    tournament_id: int


class TagSelection(BaseModel):
    model_config = ConfigDict(extra="forbid")
    tag_ids: list[int]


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


def tournament_document_read(version) -> PolicyDocumentRead | AdditionalDocumentRead:
    """Policy documents have a purpose. Additional documents do not."""
    return policy_document_read(version) if version.document.purpose else additional_document_read(version)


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


class CoverFileRecord(TypedDict):
    original_file_name: str
    content_type: str | None


class CoverUrlRecord(TypedDict):
    url: str | None
