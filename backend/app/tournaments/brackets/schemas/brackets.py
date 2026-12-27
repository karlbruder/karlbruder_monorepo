"""Inputs that change a bracket's phases and results."""

from typing import Annotated, Literal

from pydantic import Field

from app.tournaments.brackets.schemas.revisions import RevisionedWrite

CompetitorOrder = list[Annotated[int, Field(gt=0, strict=True)]]


class BracketUpdate(RevisionedWrite):
    # Null restores the default derived from the discipline capacity.
    qualification_round_count: int | None = Field(gt=0, strict=True)


class QualificationFinish(RevisionedWrite):
    confirm_early_finish: bool = Field(default=False, strict=True)


class ArenaSelection(RevisionedWrite):
    arena_count: int | None = Field(default=None, ge=1, le=60, strict=True)
    arena_numbers: list[Annotated[int, Field(strict=True, ge=1)]] | None = Field(
        default=None, max_length=60
    )


class QualificationRoundCreate(ArenaSelection):
    allow_rematches: bool = Field(default=False, strict=True)
    pairing_seed: str | None = Field(default=None, min_length=1, max_length=128)


class FinalsCreate(ArenaSelection):
    resolved_ids: CompetitorOrder = Field(default_factory=list)


class TieBreakCreate(ArenaSelection):
    phase: Literal["final_ties", "tag_ties"]


class TieBreakPlacementsWrite(RevisionedWrite):
    competitor_ids: CompetitorOrder
    confirm_resolution: bool = Field(default=False, strict=True)


class ResultsPublication(RevisionedWrite):
    resolved_ids: CompetitorOrder = Field(default_factory=list)
