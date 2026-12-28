"""Penalty inputs."""

from typing import Literal

from pydantic import AwareDatetime, Field

from app.tournaments.brackets.schemas.revisions import RevisionedWrite


class MatchPenaltyCreate(RevisionedWrite):
    competitor_id: int = Field(gt=0, strict=True)
    color: Literal["white", "yellow", "red", "black"]
    deduction: int | None = Field(default=None, strict=True)
    reason: str | None = Field(default=None, max_length=2000)
    issued_at: AwareDatetime | None = None


class OutsidePenaltyCreate(MatchPenaltyCreate):
    phase: Literal[
        "qualification", "finals", "qualification_ties", "final_ties", "tag_ties"
    ] | None = None


class PenaltyUpdate(RevisionedWrite):
    """Only supplied fields change. The card itself stays where it was issued."""

    deduction: int | None = Field(default=None, strict=True)
    reason: str | None = Field(default=None, max_length=2000)
    issued_at: AwareDatetime | None = None
