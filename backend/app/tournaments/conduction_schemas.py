"""Supported sporting policies for a complete tournament configuration."""

from decimal import Decimal
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StrictBool, ValidationInfo, field_validator, model_validator


class Policy(BaseModel):
    model_config = ConfigDict(extra="forbid")


Identifier = Annotated[str, Field(min_length=1, pattern=r"^[a-z][a-z0-9_]*$")]
PositiveInt = Annotated[int, Field(strict=True, gt=0)]
NonnegativeInt = Annotated[int, Field(strict=True, ge=0)]
Credit = Annotated[Decimal, Field(ge=0, allow_inf_nan=False)]
Divisor = Annotated[Decimal, Field(gt=0, allow_inf_nan=False)]


class BoundOutcome(Policy):
    id: Identifier
    points: NonnegativeInt
    side: Literal["one", "none"]
    valid_bound: StrictBool

    @model_validator(mode="after")
    def scoring_requires_one_side(self):
        if self.points > 0 and self.side != "one":
            raise ValueError("positive points require one scoring side")
        return self


class OutcomeTable(Policy):
    strategy: Literal["outcome_table"]
    outcomes: Annotated[list[BoundOutcome], Field(min_length=2)]

    @field_validator("outcomes")
    @classmethod
    def validate_outcomes(cls, outcomes):
        ids = [outcome.id for outcome in outcomes]
        if len(ids) != len(set(ids)):
            raise ValueError("outcome IDs must be unique")
        if not any(outcome.points > 0 for outcome in outcomes):
            raise ValueError("at least one scoring outcome is required")
        if not any(outcome.points == 0 for outcome in outcomes):
            raise ValueError("at least one non-scoring outcome is required")
        return outcomes


class Discipline(Policy):
    strategy: Literal["paired_warnings_cards"]
    warnings_per_yellow: PositiveInt
    yellows_per_red: PositiveInt
    yellow_score_deduction: NonnegativeInt
    red_ranking_deduction: Credit
    reds_for_expulsion: PositiveInt


class MatchOutcome(Policy):
    strategy: Literal["net_score"]


class ExceptionalOutcome(Policy):
    strategy: Literal["explicit_wo_pending_exception"]


class RegularEnding(Policy):
    strategy: Literal["time_or_valid_bounds"]
    running_seconds: PositiveInt
    valid_bound_limit: PositiveInt


class RankingCredit(Policy):
    strategy: Literal["win_margin"]
    win_base: Credit
    draw: Credit
    margin_divisor: Divisor
    defeat: Credit
    bye: Credit
    wo_winner: Credit
    wo_loser: Credit


Criterion = Literal[
    "ranking_points", "first_bloods", "three_point_bounds", "sporting_tie", "verified_age"
]


class StandingCriteria(Policy):
    strategy: Literal["ordered_criteria"]
    criteria: Annotated[list[Criterion], Field(min_length=1)]

    @field_validator("criteria")
    @classmethod
    def validate_criteria(cls, criteria):
        if len(criteria) != len(set(criteria)):
            raise ValueError("standing criteria must be distinct")
        if criteria[0] != "ranking_points":
            raise ValueError("ranking_points must be first")
        if "sporting_tie" in criteria and "verified_age" in criteria:
            if criteria.index("sporting_tie") > criteria.index("verified_age"):
                raise ValueError("sporting_tie must precede verified_age")
        return criteria


class SportingTie(Policy):
    strategy: Literal["duel_or_minigroup"]
    duel_ending: Literal["first_scoring_attack"]
    scoring_outcome_ids: Annotated[list[Identifier], Field(min_length=1)]

    @field_validator("scoring_outcome_ids")
    @classmethod
    def unique_scoring_outcomes(cls, ids):
        if len(ids) != len(set(ids)):
            raise ValueError("scoring outcome IDs must be unique")
        return ids


class SwissPairing(Policy):
    strategy: Literal["swiss_min_repeats"]
    round_count: PositiveInt


class RoundRobin(Policy):
    strategy: Literal["round_robin_once"]
    podium_places: PositiveInt


class Advancement(Policy):
    strategy: Literal["top_eligible"]
    qualifier_count: PositiveInt
    target_phase: Identifier


class Phase(Policy):
    key: Identifier
    format: SwissPairing | RoundRobin
    regular_ending: RegularEnding
    ranking_credit: RankingCredit
    standings: StandingCriteria
    sporting_tie: SportingTie
    advancement: Advancement | None


class ConductionConfiguration(Policy):
    outcomes: OutcomeTable
    discipline: Discipline
    match_outcome: MatchOutcome
    exceptional_outcome: ExceptionalOutcome
    phases: Annotated[list[Phase], Field(min_length=1)]

    @field_validator("phases")
    @classmethod
    def validate_phase_references(cls, phases, info: ValidationInfo):
        keys = [phase.key for phase in phases]
        if len(keys) != len(set(keys)):
            raise ValueError("phase keys must be unique")
        positions = {key: index for index, key in enumerate(keys)}
        targets = set()
        for index, phase in enumerate(phases):
            if phase.advancement is None:
                if isinstance(phase.format, SwissPairing):
                    raise ValueError(f"phase {phase.key} requires an advancement target")
                continue
            if isinstance(phase.format, RoundRobin):
                raise ValueError(f"final phase {phase.key} cannot advance to another phase")
            target = phase.advancement.target_phase
            if target not in positions:
                raise ValueError(f"phase {phase.key} references unknown phase {target}")
            if positions[target] <= index:
                raise ValueError(f"phase {phase.key} must advance to a later phase")
            target_format = phases[positions[target]].format
            if not isinstance(target_format, RoundRobin):
                raise ValueError(f"phase {phase.key} must advance to a round-robin final")
            if phase.advancement.qualifier_count < target_format.podium_places:
                raise ValueError(f"phase {phase.key} has fewer qualifiers than podium places")
            targets.add(target)
        for phase in phases:
            if isinstance(phase.format, RoundRobin) and phase.key not in targets:
                raise ValueError(f"final phase {phase.key} has no qualifying phase")
        if "outcomes" in info.data:
            scoring = {outcome.id for outcome in info.data["outcomes"].outcomes if outcome.points > 0}
            for phase in phases:
                invalid = set(phase.sporting_tie.scoring_outcome_ids) - scoring
                if invalid:
                    raise ValueError(
                        f"phase {phase.key} references unknown or non-scoring outcomes: "
                        f"{', '.join(sorted(invalid))}"
                    )
        return phases


class ConductionVersionRead(BaseModel):
    id: int
    version: int
    configuration: ConductionConfiguration


class ConductionRead(BaseModel):
    tournament_id: int
    state: Literal["preparing", "running", "completed", "cancelled"]
    revision: int
    draft: ConductionVersionRead | None
    bound: ConductionVersionRead | None
