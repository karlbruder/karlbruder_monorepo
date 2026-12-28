"""Create, edit and delete current disciplinary penalties."""

from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db.crud import create_object, delete_object, list_objects
from app.tournaments.brackets.exceptions import fail, fail_input
from app.auth.exceptions import AdminAccessRequiredException
from app.auth.models import User
from app.auth.supabase.roles import get_application_role
from app.tournaments.brackets.schemas.penalties import (
    MatchPenaltyCreate,
    OutsidePenaltyCreate,
    PenaltyUpdate,
)
from app.tournaments.brackets.schemas.revisions import RevisionedWrite
from app.tournaments.brackets.models import Competitor, Match, Penalty, Phase, Round
from app.tournaments.configuration.services.bracket_settings import load_bracket_settings
from app.tournaments.brackets.services.matches.walkovers import apply_published_walkovers
from app.tournaments.brackets.services.publication import clear_published_results
from app.tournaments.brackets.services.resources import find_penalty_discipline
from app.tournaments.brackets.services.matches.details import load_visible_match_context, read_match_details
from app.tournaments.exceptions import RegistrationResourceNotFoundError
from app.tournaments.brackets.services.store import (
    PHASE_KINDS,
    load_bracket,
    load_bracket_state,
    save_bracket_state,
)
from app.tournaments.brackets.services.views import get_discipline_settings, get_discipline_points, build_bracket_view
from app.tournaments.brackets.services.matches.scoring import rescore_saved_match
from app.tournaments.brackets.services.phases.tie_break_sets import invalidate_manual_tie_orders
from app.tournaments.configuration.services.catalog import load_visible_tournament
from app.tournaments.configuration.schemas.bracket_settings import BracketSettingsRecord
from app.tournaments.brackets.schemas.state import BracketState, MatchState
from app.tournaments.brackets.schemas.views import BracketView, MatchDetails


def create_match_penalty(
    session: Session,
    tournament_id: int,
    match_id: int,
    payload: MatchPenaltyCreate,
    admin: User,
) -> MatchDetails:
    _, (discipline, _, _) = load_visible_match_context(session, tournament_id, match_id, admin, staff=True)
    _apply_penalty_change(session, tournament_id, discipline, admin, payload, None, match_id=match_id)
    return read_match_details(session, tournament_id, match_id, admin, staff=True)


def create_outside_match_penalty(
    session: Session,
    tournament_id: int,
    discipline: str,
    payload: OutsidePenaltyCreate,
    admin: User,
) -> BracketView:
    return _apply_penalty_change(session, tournament_id, discipline, admin, payload, None)


def update_penalty(
    session: Session,
    tournament_id: int,
    penalty_id: int,
    payload: PenaltyUpdate,
    admin: User,
) -> BracketView:
    discipline = find_penalty_discipline(session, tournament_id, penalty_id)
    return _apply_penalty_change(session, tournament_id, discipline, admin, payload, penalty_id)


def delete_penalty(
    session: Session,
    tournament_id: int,
    penalty_id: int,
    payload: RevisionedWrite,
    admin: User,
) -> BracketView:
    discipline = find_penalty_discipline(session, tournament_id, penalty_id)
    return _apply_penalty_change(
        session, tournament_id, discipline, admin, payload, penalty_id, deleting=True
    )


def _apply_penalty_change(
    session: Session,
    tournament_id: int,
    discipline: str,
    admin: User,
    payload: RevisionedWrite,
    penalty_id: int | None,
    *,
    match_id: int | None = None,
    deleting: bool = False,
) -> BracketView:
    if get_application_role(admin) != "admin":
        raise AdminAccessRequiredException()
    tournament = load_visible_tournament(session, tournament_id, admin, lock=True)
    settings = load_bracket_settings(session, tournament) or {}
    points = get_discipline_points(settings, discipline)
    bracket = load_bracket(session, tournament.id, discipline)
    if bracket is None:
        fail("This discipline has no bracket yet.")
    if payload.revision != bracket.revision:
        fail("The data changed. Refresh the page before trying again.")
    _, state = load_bracket_state(session, tournament, discipline, points)
    try:
        sporting_change = True
        if penalty_id is None:
            assert isinstance(payload, MatchPenaltyCreate | OutsidePenaltyCreate)
            penalty = _add_penalty_record(session, bracket.id, state, payload, match_id, admin)
        else:
            existing = _load_bracket_penalty(session, bracket.id, penalty_id)
            if existing is None:
                raise RegistrationResourceNotFoundError("Penalty not found.")
            penalty = existing
            if not deleting:
                assert isinstance(payload, PenaltyUpdate)
                sporting_change = _apply_penalty_edits(penalty, payload)
            if penalty.match_id is not None and _is_match_confirmed(state, penalty.match_id):
                fail("The result is confirmed. Reopen the match before changing a penalty.")
        match_id = penalty.match_id
        competitor_id, color, phase_id = penalty.competitor_id, penalty.color, penalty.phase_id
        if deleting:
            delete_object(session, penalty)
        session.flush()
        _, state = load_bracket_state(session, tournament, discipline, points)
        # White cards have no sporting effect.
        if sporting_change and color != "white":
            source_phase: str | None = next((kind for kind, identifier in state.get("phase_ids", {}).items() if identifier == phase_id), None)
            if match_id is not None:
                source_phase = next((kind for kind in PHASE_KINDS for round_data in state[kind] if any(match["id"] == match_id for match in round_data["matches"])), None)
            if color == "black":
                source_phase = "black"
            invalidate_manual_tie_orders(session, state, source_phase, [competitor_id], match_id)
            if match_id is not None:
                _rescore_match_in_state(session, state, match_id, settings, discipline)
            apply_published_walkovers(state)
            if state.get("completed") and source_phase != "tag_ties":
                clear_published_results(state)
        save_bracket_state(session, bracket, state)
        bracket.revision += 1
        session.flush()
        _, state = load_bracket_state(session, tournament, discipline, points)
        response = build_bracket_view(tournament, settings, bracket, state, True)
        session.commit()
        return response
    except Exception:
        session.rollback()
        raise


def _add_penalty_record(
    session: Session,
    bracket_id: int,
    state: BracketState,
    payload: MatchPenaltyCreate | OutsidePenaltyCreate,
    match_id: int | None,
    admin: User,
) -> Penalty:
    phase_kind = payload.phase if isinstance(payload, OutsidePenaltyCreate) else None
    competitor, match, phase = _validate_penalty_targets(session, bracket_id, payload, match_id, phase_kind)
    if match is not None:
        match_round = list_objects(session, Round, Round.id == match.round_id).one()
        if not match_round.published:
            fail("Publish the round before recording a match penalty.")
        if _is_match_confirmed(state, match.id):
            fail("The result is confirmed. Reopen the match before changing a penalty.")
        if not _has_match_clock_or_result(state, match.id):
            fail("Start the match before recording a penalty.")
    elif payload.color == "black" and _has_match_in_progress(state, competitor.id):
        fail("Record the black card in the athlete's match in progress.")
    penalty = Penalty(
        issued_by_user_id=admin.id,
        competitor_id=competitor.id,
        match_id=match.id if match is not None else None,
        phase_id=phase.id if phase is not None else None,
        color=payload.color,
        deduction=payload.deduction,
        reason=payload.reason,
        issued_at=payload.issued_at or datetime.now(UTC),
    )
    return create_object(session, penalty)


def _apply_penalty_edits(penalty: Penalty, payload: PenaltyUpdate) -> bool:
    """Apply supplied fields and report whether scores can change."""
    supplied = payload.model_fields_set
    if "issued_at" in supplied:
        if payload.issued_at is None:
            fail_input("The penalty time cannot be cleared.")
        penalty.issued_at = payload.issued_at
    if "reason" in supplied:
        penalty.reason = payload.reason
    if "deduction" not in supplied:
        return False
    _validate_color_and_deduction(penalty.color, payload.deduction)
    changed = penalty.deduction != payload.deduction
    penalty.deduction = payload.deduction
    return changed


def _has_match_in_progress(state: BracketState, competitor_id: int) -> bool:
    """A card outside the match would not interrupt a started or scored, unconfirmed match."""
    return any(
        (match["exchanges"] or match.get("started_at") is not None) and not match["confirmed"]
        for phase in PHASE_KINDS
        for round_data in state[phase]
        if round_data["published"]
        for match in round_data["matches"]
        if competitor_id in (match["a"], match["b"])
    )


def _has_match_clock_or_result(state: BracketState, match_id: int) -> bool:
    match = _find_match_in_state(state, match_id)
    return match is not None and bool(
        match.get("started_at") is not None
        or match["exchanges"]
    )


def _is_match_confirmed(state: BracketState, match_id: int) -> bool:
    match = _find_match_in_state(state, match_id)
    return match is not None and bool(match["confirmed"])


def _find_match_in_state(state: BracketState, match_id: int) -> MatchState | None:
    for phase in PHASE_KINDS:
        for round_data in state[phase]:
            for match in round_data["matches"]:
                if match["id"] == match_id:
                    return match
    return None


def _load_bracket_penalty(
    session: Session,
    bracket_id: int,
    penalty_id: int | None,
) -> Penalty | None:
    if penalty_id is None:
        return None
    return session.scalar(
        select(Penalty)
        .join(Competitor)
        .where(Penalty.id == penalty_id, Competitor.bracket_id == bracket_id)
    )


def _validate_penalty_targets(
    session: Session,
    bracket_id: int,
    payload: MatchPenaltyCreate | OutsidePenaltyCreate,
    match_id: int | None,
    phase_kind: str | None,
) -> tuple[Competitor, Match | None, Phase | None]:
    competitor = list_objects(session, Competitor, Competitor.id == payload.competitor_id).one_or_none()
    if competitor is None or competitor.bracket_id != bracket_id:
        fail_input("The athlete does not belong to this discipline.")
    _validate_color_and_deduction(payload.color, payload.deduction)
    match = None
    phase = None
    if match_id is not None:
        match = list_objects(session, Match, Match.id == match_id).one_or_none()
        if match is None:
            raise RegistrationResourceNotFoundError("Match not found.")
        if competitor.id not in (match.competitor_a_id, match.competitor_b_id):
            fail_input("The athlete is not in this match.")
    elif phase_kind is not None:
        phase = list_objects(
            session,
            Phase,
            Phase.bracket_id == bracket_id,
            Phase.kind == phase_kind,
        ).one_or_none()
        if phase is None:
            raise RegistrationResourceNotFoundError("Phase not found.")
        if payload.color != "red":
            fail_input("Only an outside-match red card uses a phase.")
    elif payload.color in ("white", "yellow", "red"):
        fail_input("This card needs a match or, for an outside red card, a phase.")
    return competitor, match, phase


def _validate_color_and_deduction(color: str, deduction: int | None) -> None:
    if color in ("yellow", "red"):
        if deduction not in (1, 2, 3):
            fail_input("Yellow and red deductions must be an integer from 1 to 3.")
        return
    if deduction is not None:
        fail_input("White and black cards have no deduction.")


def _rescore_match_in_state(
    session: Session,
    state: BracketState,
    match_id: int,
    settings: BracketSettingsRecord,
    discipline: str,
) -> None:
    option = get_discipline_settings(settings, discipline)
    for kind in PHASE_KINDS:
        for round_data in state[kind]:
            for match in round_data.get("matches") or []:
                if match["id"] != match_id:
                    continue
                rescore_saved_match(
                    state,
                    match,
                    round_data.get("points") or option["points"],
                    round_data.get("control_points") or option["control_points"],
                )
                return
    raise RegistrationResourceNotFoundError("Match not found.")
