"""In-memory shape of one bracket while a change or a read works on it.

These are plain dictionaries at runtime. ``services/store.py`` builds and saves them.
"""

from datetime import date, datetime
from typing import Literal, NotRequired, TypedDict

from app.tournaments.configuration.schemas.bracket_settings import ArenaRecord

# Saved competitors have integer IDs. One added in this change has a temporary string ID.
CompetitorId = int | str
PhaseName = Literal["qualification", "finals", "qualification_ties", "final_ties", "tag_ties"]


PHASE_NAMES: tuple[PhaseName, ...] = ("qualification", "finals", "qualification_ties", "final_ties", "tag_ties")
TIE_PHASES: tuple[PhaseName, ...] = ("qualification_ties", "final_ties", "tag_ties")
# Phases whose ties are decided by extra matches.
DECIDING_PHASES: tuple[PhaseName, ...] = ("final_ties", "tag_ties")
SIDES: tuple[Literal["a", "b"], ...] = ("a", "b")


class Participant(TypedDict):
    """Public views drop registration, experience and birth date."""

    id: CompetitorId
    name: str
    club: str
    active: bool
    registration_id: NotRequired[int | None]
    # Only set while adding an entry without a registration. Never loaded back.
    identity_document_type: NotRequired[str | None]
    identity_document_number_normalized: NotRequired[str | None]
    experience: NotRequired[int | None]
    experience_known: NotRequired[bool]
    tags: NotRequired[list[str]]
    birth_date: NotRequired[date | None]
    disqualified: NotRequired[bool]
    publication_authorized: NotRequired[bool]


class Exchange(TypedDict):
    side: str
    kind: str
    occurred_at: NotRequired[datetime | None]
    points: NotRequired[int]
    number: NotRequired[int]


class MatchState(TypedDict):
    id: int | None
    a: CompetitorId
    b: CompetitorId
    exchanges: list[Exchange]
    score_a: int
    score_b: int
    confirmed: bool
    video: str
    outcome: str
    first_blood: CompetitorId | None
    started_at: datetime | None
    finished_at: datetime | None
    arena_number: NotRequired[int]
    judge_club_conflict_count: NotRequired[int]
    judge_or_competitor_club_missing: NotRequired[bool]


class MatchResultUpdate(TypedDict):
    """Fields a scored result writes onto a match."""

    exchanges: list[Exchange]
    confirmed: bool
    outcome: str
    video: str


class PairingRoundRecord(TypedDict):
    pairs: list[list[CompetitorId]]
    bye: CompetitorId | None


class PairingInputRecord(TypedDict):
    active_ids: list[CompetitorId]
    deficits: dict[CompetitorId, int]
    byes: dict[CompetitorId, int]
    remaining: int
    previous: list[list[object]]
    edge_costs: list[list[object]]
    club_conflicts: list[list[CompetitorId]]


class PairingEditRecord(TypedDict):
    actor: str
    at: str
    before: PairingRoundRecord
    after: PairingRoundRecord
    method: str
    authorized_by: str | None
    strict_future: bool
    certificate: list[PairingRoundRecord]


class PairingAuditRecord(TypedDict, total=False):
    """Dictionary form of ``schemas.pairing_audit.PairingAudit``."""

    algorithm: str
    networkx_version: str
    scipy_version: str
    seed: str
    method: str
    strict_future: bool
    rematches: int
    authorized_by: str | None
    objective_criteria: list[str]
    objective: list[int]
    weights: list[str]
    input: PairingInputRecord
    generated: PairingRoundRecord
    created_at: str
    created_by: str | None
    certificate: list[PairingRoundRecord]
    # A whole earlier audit, or only its generated round for legacy drafts.
    original: dict[str, object]
    edits: list[PairingEditRecord]


class RoundState(TypedDict):
    number: int
    matches: list[MatchState]
    bye: CompetitorId | None
    closed: bool
    published: bool
    id: NotRequired[int]
    # A published round may store no control value, limit or policy version.
    control_points: NotRequired[int | None]
    max_exchanges_per_match: NotRequired[int | None]
    policy_version: NotRequired[int | None]
    pairing_audit: NotRequired[PairingAuditRecord]
    points: NotRequired[dict[str, int]]
    match_time_limit_seconds: NotRequired[int]
    arenas: NotRequired[list[ArenaRecord]]


class PenaltyState(TypedDict, total=False):
    """Public views omit the reason and the issuer."""

    id: int
    competitor_id: int
    match_id: int | None
    phase_id: int | None
    color: str
    # Set for yellow and red cards. The database rejects any other combination.
    deduction: int | None
    reason: str | None
    issued_at: datetime | None
    issued_by_user_id: str | None


class TieBreakSet(TypedDict):
    id: int
    phase: PhaseName
    tag: str | None
    tag_id: int | None
    previous_id: int | None
    set_number: int
    match_ids: list[int]
    manual_order: list[int] | None


class TieBreakPlan(TypedDict):
    """A newly scheduled set, recorded once its matches have IDs."""

    tag: str | None
    previous_id: int | None
    set_number: int
    matches: list[MatchState]


class EarlyFinish(TypedDict):
    # Removed from public views.
    actor: NotRequired[str | None]
    at: str
    completed_rounds: int
    planned_rounds: int | None


class BracketState(TypedDict):
    points: dict[str, int]
    participants: list[Participant]
    qualification: list[RoundState]
    finals: list[RoundState]
    qualification_ties: list[RoundState]
    final_ties: list[RoundState]
    tag_ties: list[RoundState]
    qualification_round_count: int | None
    completed: bool
    published: bool
    penalties: list[PenaltyState]
    phase_ids: dict[str, int]
    capacity: NotRequired[int | None]
    discipline: NotRequired[str]
    avoid_club_opponents: NotRequired[bool]
    avoid_club_judges: NotRequired[bool]
    tie_break_sets: NotRequired[list[TieBreakSet]]
    qualification_planned_round_count: NotRequired[int | None]
    qualification_field_size: NotRequired[int]
    swiss_plan: NotRequired[list[PairingRoundRecord]]
    qualification_early_finish: NotRequired[EarlyFinish]
    final_order: NotRequired[list[CompetitorId]]
    # Set only on staff views, before the default round target is previewed.
    configured_round_count: NotRequired[int]
    # Set only on the copy handed to scoring.
    deciding_match: NotRequired[bool]
    max_exchanges_per_match: NotRequired[int | None]
    control_points: NotRequired[int | None]


StandingRow = TypedDict(
    "StandingRow",
    {
        "id": CompetitorId,
        "name": str,
        "club": str,
        "active": bool,
        "disqualified": bool,
        "tags": list[str],
        "for": int,
        "against": int,
        "wins": int,
        "losses": int,
        "draws": int,
        "balance": int,
        "units": int,
        "first_bloods": int,
        "byes": int,
        "fights": int,
        "display_rank": NotRequired[int | None],
        "tie_needs_review": NotRequired[bool],
    },
)


# Tied rows as (position in the standings, competitor ID).
TieGroup = list[tuple[int, CompetitorId]]
# The tag, if any, and the competitors level before any extra match.
SourceTieGroup = tuple[str | None, list[CompetitorId]]
# Tag, competitors, the set they came from and the next set number.
PendingTieGroup = tuple[str | None, list[CompetitorId], int | None, int]
