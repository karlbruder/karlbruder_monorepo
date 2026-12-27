"""Roster inputs."""

from pydantic import Field

from app.tournaments.brackets.schemas.revisions import RevisionedWrite, StrictModel


class ManualParticipant(StrictModel):
    name: str = Field(min_length=1, max_length=200)
    club: str = Field(min_length=1, max_length=200)
    experience: int | None = Field(default=None, ge=0, le=100, strict=True)


class CompetitorCreate(RevisionedWrite):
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
