"""Change which phases a bracket has and what it publishes."""

from sqlalchemy.orm import Session

from app.core.db.bulk import bulk_create_objects, bulk_delete_objects
from app.core.db.crud import create_object, list_objects
from app.tournaments.exceptions import RegistrationResourceNotFoundError
from app.tournaments.brackets.exceptions import fail_input
from app.auth.models import User
from app.tournaments.brackets.exceptions import fail
from app.tournaments.brackets.models import Phase, TieBreak, TieBreakMatch, TieBreakPlacement
from app.tournaments.brackets.schemas.brackets import (
    ArenaSelection,
    BracketUpdate,
    FinalsCreate,
    QualificationFinish,
    QualificationRoundCreate,
    ResultsPublication,
    TieBreakCreate,
    TieBreakPlacementsWrite,
)
from app.tournaments.brackets.schemas.revisions import RevisionedWrite
from app.tournaments.brackets.services.arena_allocation import select_arenas
from app.tournaments.brackets.services.changes import BracketChange, apply_bracket_change
from app.tournaments.brackets.services.phases import (
    finals,
    qualification,
    qualification_pairings,
    tie_break_sets,
)
from app.tournaments.brackets.services.phases.invalidation import (
    LATER_PHASES,
    detach_penalties_from_discarded_matches,
    collect_discarded_match_ids,
    remove_later_phase_from_state,
)
from app.tournaments.brackets.services.publication import clear_published_results
from app.tournaments.brackets.services.resources import find_tie_break_discipline
from app.tournaments.configuration.models import TournamentTag
from app.tournaments.configuration.schemas.bracket_settings import ArenaRecord
from app.tournaments.brackets.models import Bracket
from app.tournaments.brackets.schemas.views import BracketView
from collections.abc import Callable
from app.tournaments.brackets.schemas.state import CompetitorId, TieBreakPlan


def _select_payload_arenas(change: BracketChange, payload: ArenaSelection) -> list[ArenaRecord]:
    return select_arenas(change.settings, payload.arena_count, payload.arena_numbers)


def _require_qualification_phase(change: BracketChange) -> None:
    if change.settings["qualification_format"] == "none":
        fail("The qualification phase is not configured.")


def set_qualification_round_count(
    session: Session,
    tournament_id: int,
    discipline: str,
    payload: BracketUpdate,
    admin: User,
) -> BracketView:
    count = payload.qualification_round_count

    def apply_round_count(change: BracketChange) -> None:
        _require_qualification_phase(change)
        state = change.state
        if state["finals"] or state.get("qualification_ties") or state.get("qualification_early_finish"):
            fail("Qualification has already ended.")
        if state["qualification"] and not state["qualification"][-1]["closed"]:
            fail("Close the current round before changing the number of rounds.")
        if state["qualification"] and (count is None or count <= len(state["qualification"])):
            fail(
                "Enter a number greater than the rounds already generated. To finish now, use early completion."
            )
        state["qualification_round_count"] = count
        state.pop("swiss_plan", None)

    return apply_bracket_change(session, tournament_id, discipline, admin, payload.revision, apply_round_count)


def finish_bracket_qualification(
    session: Session,
    tournament_id: int,
    discipline: str,
    payload: QualificationFinish,
    admin: User,
) -> BracketView:
    def apply_qualification_finish(change: BracketChange) -> None:
        _require_qualification_phase(change)
        qualification.finish_qualification_early_in_state(
            change.state, confirmed=payload.confirm_early_finish, actor=change.actor
        )

    return apply_bracket_change(session, tournament_id, discipline, admin, payload.revision, apply_qualification_finish)


def create_qualification_round_in_bracket(
    session: Session,
    tournament_id: int,
    discipline: str,
    payload: QualificationRoundCreate,
    admin: User,
) -> BracketView:
    def apply_qualification_round(change: BracketChange) -> None:
        arenas = _select_payload_arenas(change, payload)
        _require_qualification_phase(change)
        qualification_pairings.add_qualification_round_to_state(
            change.state,
            allow_rematches=payload.allow_rematches,
            actor=change.actor,
            seed=payload.pairing_seed,
            arenas=arenas,
            require_finalists=change.settings["finals_format"] != "none",
        )

    return apply_bracket_change(session, tournament_id, discipline, admin, payload.revision, apply_qualification_round)


def create_finals_phase(
    session: Session,
    tournament_id: int,
    discipline: str,
    payload: FinalsCreate,
    admin: User,
) -> BracketView:
    def apply_finals_creation(change: BracketChange) -> None:
        arenas = _select_payload_arenas(change, payload)
        if change.settings["finals_format"] == "none":
            fail("The finals phase is not configured.")
        finals.add_finals_to_state(
            change.state,
            arenas=arenas,
            qualification_configured=change.settings["qualification_format"] != "none",
            resolved_ids=payload.resolved_ids,
        )

    return apply_bracket_change(
        session, tournament_id, discipline, admin, payload.revision, apply_finals_creation, correction=True
    )


def create_tie_break_matches(
    session: Session,
    tournament_id: int,
    discipline: str,
    payload: TieBreakCreate,
    admin: User,
) -> BracketView:
    def apply_tie_break_creation(change: BracketChange) -> Callable[[Bracket], None]:
        arenas = _select_payload_arenas(change, payload)
        if payload.phase == "final_ties" and change.settings["finals_format"] != "round_robin":
            fail("The configured final format does not allow extra matches.")
        plans = tie_break_sets.schedule_tie_break_matches(change.state, payload.phase, arenas)
        if payload.phase == "final_ties" and change.state.get("completed"):
            clear_published_results(change.state)
        return lambda row: _save_tie_break_records(session, row, change.tournament.id, payload.phase, plans)

    return apply_bracket_change(
        session, tournament_id, discipline, admin, payload.revision, apply_tie_break_creation, correction=True
    )


def _save_tie_break_records(
    session: Session,
    row: Bracket,
    tournament_id: int,
    phase_kind: str,
    plans: list[TieBreakPlan],
) -> None:
    """Record which saved matches decide each tie."""
    tie_phase = list_objects(
        session,
        Phase,
        Phase.bracket_id == row.id,
        Phase.kind == phase_kind,
    ).one_or_none()
    for plan in plans:
        tag_id = None
        if plan["tag"] is not None:
            tags = list_objects(
                session, TournamentTag,
                TournamentTag.tournament_id == tournament_id, TournamentTag.name == plan["tag"],
            ).all()
            if len(tags) != 1:
                fail("The tag is missing or ambiguous.")
            tag_id = tags[0].id
        assert tie_phase is not None
        tie_set = TieBreak(
            bracket_id=row.id,
            phase_id=tie_phase.id,
            tag_id=tag_id,
            previous_tie_break_id=plan["previous_id"],
            set_number=plan["set_number"],
        )
        create_object(session, tie_set)
        bulk_create_objects(
            session,
            [
                TieBreakMatch(tie_break_id=tie_set.id, match_id=match["id"])
                for match in plan["matches"]
            ],
        )


def resolve_tie_break_order(
    session: Session,
    tournament_id: int,
    tie_break_id: int,
    payload: TieBreakPlacementsWrite,
    admin: User,
) -> BracketView:
    discipline = find_tie_break_discipline(session, tournament_id, tie_break_id)
    order: list[CompetitorId] = list(payload.competitor_ids)

    def apply_tie_break_order(change: BracketChange) -> Callable[[Bracket], None]:
        state = change.state
        if not payload.confirm_resolution:
            fail_input("Confirm the tie-break order before saving.")
        tie_set = next((item for item in state["tie_break_sets"] if item["id"] == tie_break_id), None)
        if tie_set is None or tie_set["phase"] not in ("final_ties", "tag_ties"):
            raise RegistrationResourceNotFoundError("Tie-break not found.")
        pending = tie_break_sets.find_pending_tie_groups(state, tie_set["phase"])
        if not any(previous_id == tie_set["id"] for _, _, previous_id, _ in pending):
            fail("There is no deciding tie in this phase.")
        groups = tie_break_sets.rank_groups_for_tie_set(state, tie_set)
        expected = {competitor for group in groups for competitor in group}
        if len(order) != len(expected) or set(order) != expected:
            fail("The tie-break ended in a tie. Staff must record the remaining order.")
        indexes: dict[CompetitorId, int] = {competitor: index for index, competitor in enumerate(order)}
        if any(
            max(indexes[i] for i in left) >= min(indexes[i] for i in right)
            for left, right in zip(groups, groups[1:])
        ):
            fail("The tie-break order cannot change already decided positions.")
        if tie_set["phase"] == "final_ties":
            clear_published_results(state)
        return lambda _row: _save_tie_break_placements(session, tie_break_id, order)

    return apply_bracket_change(
        session, tournament_id, discipline, admin, payload.revision, apply_tie_break_order, correction=True
    )


def _save_tie_break_placements(
    session: Session,
    tie_break_id: int,
    order: list[CompetitorId],
) -> None:
    list_objects(session, TieBreak, TieBreak.id == tie_break_id).one().manual_resolution_confirmed = True
    bulk_create_objects(
        session,
        [
            TieBreakPlacement(tie_break_id=tie_break_id, competitor_id=competitor_id, position=position)
            for position, competitor_id in enumerate(order, 1)
        ],
    )


def publish_bracket_results(
    session: Session,
    tournament_id: int,
    discipline: str,
    payload: ResultsPublication,
    admin: User,
) -> BracketView:
    def apply_results_publication(change: BracketChange) -> None:
        finals.record_final_results_in_state(
            change.state,
            finals_configured=change.settings["finals_format"] != "none",
            resolved_ids=payload.resolved_ids,
        )

    return apply_bracket_change(
        session, tournament_id, discipline, admin, payload.revision, apply_results_publication, correction=True
    )


def invalidate_later_bracket_phase(
    session: Session,
    tournament_id: int,
    discipline: str,
    phase: str,
    payload: RevisionedWrite,
    admin: User,
) -> BracketView:
    """Discard a later phase and every phase that depends on it."""

    def apply_phase_invalidation(change: BracketChange) -> None:
        state, row = change.state, change.row
        match_ids = collect_discarded_match_ids(state, phase)
        remove_later_phase_from_state(state, phase)
        phase_ids = [state["phase_ids"][kind] for kind in LATER_PHASES[phase] if kind in state["phase_ids"]]
        if row is not None and phase_ids:
            bulk_delete_objects(session, TieBreak, TieBreak.bracket_id == row.id, TieBreak.phase_id.in_(phase_ids))
            state["tie_break_sets"] = [
                item for item in state.get("tie_break_sets", []) if item["phase"] not in LATER_PHASES[phase]
            ]
        detach_penalties_from_discarded_matches(session, state, match_ids)

    return apply_bracket_change(
        session, tournament_id, discipline, admin, payload.revision, apply_phase_invalidation, correction=True
    )
