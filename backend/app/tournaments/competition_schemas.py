"""Inputs to staff competition actions."""

from typing import Annotated, Literal
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class MatchExchangeInput(StrictModel):
    side: Literal["a", "b", "none"]
    kind: Literal["limbs", "torso", "head", "control", "none", "inconclusive", "double", "afterblow", "ringout"]
    occurred_at: AwareDatetime | None = None


class ManualParticipant(StrictModel):
    name: str = Field(min_length=1, max_length=200)
    club: str = Field(min_length=1, max_length=200)
    experience: int | None = Field(default=None, ge=0, le=100, strict=True)


class Action(StrictModel):
    revision: int = Field(ge=0)
    action: Literal[
        "add",
        "import",
        "import_csv",
        "active",
        "set_round_count",
        "finish_qualification_early",
        "generate_round",
        "edit_pairing",
        "generate_finals",
        "generate_ties",
        "resolve_tie",
        "publish_round",
        "close_round",
        "start_match",
        "save_match",
        "video",
        "publish_results",
        "reopen_match",
        "restart_match",
        "invalidate_phase",
    ]
    qualification_round_count: int | None = Field(default=None, gt=0, strict=True)
    confirm_early_finish: bool = Field(default=False, strict=True)
    name: str = Field(default="", max_length=200)
    club: str = Field(default="", max_length=200)
    experience: int | None = Field(default=None, ge=0, le=100, strict=True)
    registration_ids: list[int] = Field(default_factory=list)
    pass_ids: list[int] = Field(default_factory=list)
    competitors: list[ManualParticipant] = Field(default_factory=list)
    participant_id: int | None = None
    active: bool = True
    publication_authorized: bool = False
    allow_rematches: bool = Field(default=False, strict=True)
    arena_count: int | None = Field(default=None, ge=1, le=60, strict=True)
    arena_numbers: list[Annotated[int, Field(strict=True, ge=1)]] | None = Field(
        default=None, max_length=60
    )
    pairing_seed: str | None = Field(default=None, min_length=1, max_length=128)
    pairs: list[tuple[int, int]] = Field(default_factory=list)
    bye: int | None = None
    phase: Literal[
        "qualification", "finals", "qualification_ties", "final_ties", "tag_ties"
    ] = "qualification"
    round_number: int = Field(default=1, ge=1)
    match_id: int | None = Field(default=None, gt=0, strict=True)
    tie_break_id: int | None = Field(default=None, gt=0, strict=True)
    confirm_resolution: bool = Field(default=False, strict=True)
    exchanges: list[MatchExchangeInput] = Field(default_factory=list)
    time_expired: bool = False
    confirmed: bool = False
    outcome: Literal[
        "normal",
        "a_absent",
        "b_absent",
        "both_absent",
        "a_walkover",
        "b_walkover",
    ] = "normal"
    video: str = Field(default="", max_length=1000)
    neither_can_continue: bool = False
    tag: str | None = Field(default=None, max_length=200)
    resolved_ids: list[Annotated[int, Field(gt=0, strict=True)]] = Field(default_factory=list)


class PenaltyWrite(StrictModel):
    revision: int = Field(ge=0)
    competitor_id: int = Field(gt=0, strict=True)
    color: Literal["warning", "yellow", "red", "black"]
    deduction: int | None = Field(default=None, strict=True)
    match_id: int | None = Field(default=None, gt=0, strict=True)
    phase: Literal[
        "qualification", "finals", "qualification_ties", "final_ties", "tag_ties"
    ] | None = None
    reason: str | None = Field(default=None, max_length=2000)
    issued_at: AwareDatetime | None = None


class PenaltyDelete(StrictModel):
    revision: int = Field(ge=0)
