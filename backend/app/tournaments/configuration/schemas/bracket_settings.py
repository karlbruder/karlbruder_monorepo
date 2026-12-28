from __future__ import annotations

from typing import Annotated, Literal, NotRequired, TypedDict

from pydantic import BaseModel, ConfigDict, Field, model_validator


DisciplineSlug = Literal[
    "longsword",
    "sabre",
    "rapier",
    "rapier_dagger",
    "singlestick",
    "sword_buckler",
    "sidesword",
]

BracketFormat = Literal[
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


class DisciplinePoints(BaseModel):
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


class TournamentDisciplineSettings(BaseModel):
    model_config = ConfigDict(extra="forbid")

    discipline: DisciplineSlug
    points: DisciplinePoints = Field(default_factory=lambda: DisciplinePoints(limbs=1, torso=2, head=3))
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

    disciplines: list[TournamentDisciplineSettings] = Field(
        min_length=1,
        max_length=7,
    )

    avoid_club_opponents: bool = False
    avoid_club_judges: bool = False
    qualification_format: QualificationFormat = "swiss"
    finals_format: BracketFormat = "round_robin"
    arenas: list[ArenaDefinition] = Field(default_factory=list, max_length=60)

    @model_validator(mode="after")
    def validate_disciplines(self):
        names = [
            item.discipline
            for item in self.disciplines
        ]

        if len(names) != len(set(names)):
            raise ValueError("Duplicate disciplines")

        numbers = [arena.number for arena in self.arenas]
        if numbers != list(range(1, len(numbers) + 1)):
            raise ValueError("Arenas must be numbered consecutively from 1")

        return self


class ArenaRecord(TypedDict):
    """An arena as stored. Public views keep only its number."""

    number: int
    name: NotRequired[str]
    club: NotRequired[str]
    judge_name: NotRequired[str]


class ControlPointsRecord(TypedDict):
    mode: str
    value: int | None


class ScoringRecord(TypedDict):
    method: str
    double_enabled: bool
    control_points: ControlPointsRecord


class DisciplineOption(TypedDict):
    """One discipline's rules as loaded for bracket work."""

    discipline: str
    competitor_capacity: int | None
    control_points: int | None
    max_exchanges_per_match: int
    max_exchanges_per_match_by_phase: dict[str, int]
    points: dict[str, int]
    match_time_limit_seconds: int


class BracketSettingsRecord(TypedDict, total=False):
    """Loaded sporting settings. Empty when a tournament has no disciplines."""

    avoid_club_opponents: bool
    avoid_club_judges: bool
    scoring: ScoringRecord
    disciplines: list[DisciplineOption]
    qualification_format: str
    finals_format: str
    arenas: list[ArenaRecord]
