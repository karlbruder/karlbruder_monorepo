"""Shapes of the bracket reads returned to the browser."""

from datetime import datetime
from typing import NotRequired, TypedDict

from app.tournaments.brackets.schemas.state import (
    BracketState,
    MatchState,
    Participant,
    PenaltyState,
    PhaseName,
    RoundState,
    StandingRow,
)
from app.tournaments.configuration.schemas.bracket_settings import ArenaRecord, DisciplineOption


class TournamentHeading(TypedDict):
    id: int
    name: str
    description: str | None
    location: str | None


class ManualTieOption(TypedDict):
    id: int
    phase: str
    tag: str | None
    competitor_ids: list[int | str]


class BracketView(TypedDict):
    """One discipline's bracket, redacted unless the caller is staff."""

    tournament: TournamentHeading
    disciplines: list[DisciplineOption]
    qualification_format: str | None
    finals_format: str | None
    discipline: str | None
    revision: int
    state: BracketState
    standings: list[StandingRow]
    final_standings: list[StandingRow]
    round_standings: dict[str, list[StandingRow]]
    tag_standings: NotRequired[dict[str, list[StandingRow]]]
    available_arenas: NotRequired[list[ArenaRecord]]
    manual_tie_options: NotRequired[list[ManualTieOption]]
    promotion_tied_ids: NotRequired[list[int | str]]
    tie_break_can_generate: NotRequired[dict[str, bool]]


class BracketOverview(TournamentHeading):
    starts_at: datetime
    disciplines: list[DisciplineOption]


class MatchDetails(TypedDict):
    revision: int
    discipline: str
    phase: PhaseName
    round: RoundState
    match: MatchState
    participants: list[Participant]
    penalties: list[PenaltyState]
    points: dict[str, int]
    time_limit: int
