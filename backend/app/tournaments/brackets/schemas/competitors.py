"""Roster inputs and candidate shapes."""

from typing import TypedDict

from pydantic import Field, model_validator

from app.tournaments.brackets.schemas.revisions import RevisionedWrite, StrictModel
from app.tournaments.registrations.schemas import IdentityDocumentNumber, IdentityDocumentType


class OptionalIdentityDocument(StrictModel):
    """Identifies the athlete of an entry without a registration. Never returned."""

    identity_document_type: IdentityDocumentType | None = None
    identity_document_number: IdentityDocumentNumber | None = None

    @model_validator(mode="after")
    def require_document_type_with_number(self):
        if (self.identity_document_type is None) != (self.identity_document_number is None):
            raise ValueError("Enter both the identity document type and number, or neither.")
        return self


class ManualParticipant(OptionalIdentityDocument):
    name: str = Field(min_length=1, max_length=200)
    club: str = Field(min_length=1, max_length=200)
    experience: int | None = Field(default=None, ge=0, le=100, strict=True)


class CompetitorCreate(RevisionedWrite, OptionalIdentityDocument):
    name: str = Field(max_length=200)
    club: str = Field(max_length=200)
    experience: int | None = Field(default=None, ge=0, le=100, strict=True)


class CompetitorBatchCreate(RevisionedWrite):
    competitors: list[ManualParticipant]


class CompetitorRegistrationImport(RevisionedWrite):
    registration_ids: list[int] = Field(default_factory=list)
    pass_ids: list[int] = Field(default_factory=list)


class CompetitorUpdate(RevisionedWrite):
    active: bool


# Registration ID, name, club and years of experience.
CompetitorEntry = tuple[int | None, str, str, int | None]


class CompetitorCandidate(TypedDict):
    id: int
    name: str
    club: str
    pass_id: int
    pass_name: str
    registration_status: str
    source_tournament_id: int
    source_tournament_name: str


class CompetitorRegistrationRow(CompetitorCandidate):
    """A candidate plus what is needed to import it. Never sent to the browser."""

    hema_started_year: int | None
