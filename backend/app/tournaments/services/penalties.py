"""Create, edit and delete current disciplinary penalties."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.exceptions import AdminAccessRequiredException
from app.auth.models import User
from app.auth.supabase.roles import get_application_role
from app.tournaments.competition_schemas import PenaltyDelete, PenaltyWrite
from app.tournaments.models import Competitor, Match, Penalty, Phase, Round
from app.tournaments.services.bracket_settings import load_bracket_settings
from app.tournaments.services.competition_eligibility import (
    apply_published_walkovers,
    clear_publication,
)
from app.tournaments.services.competition_store import (
    PHASE_KINDS,
    load_bracket,
    load_competition_state,
    save_competition_state,
)
from app.tournaments.services.competition_views import (
    modality_for,
    points_for,
    projection,
)
from app.tournaments.services.match_scoring import rescore_saved_match
from app.tournaments.services.sporting_errors import CompetitionError, fail
from app.tournaments.services.tie_break_sets import invalidate_manual_orders
from app.tournaments.services.tournament_catalog import load_visible_tournament


def create_penalty(
    session: Session,
    tournament_id: int,
    modality: str,
    payload: PenaltyWrite,
    admin: User,
):
    return _mutate_penalty(
        session, tournament_id, modality, admin, payload.revision, payload, None, False
    )


def update_penalty(
    session: Session,
    tournament_id: int,
    modality: str,
    penalty_id: int,
    payload: PenaltyWrite,
    admin: User,
):
    return _mutate_penalty(
        session,
        tournament_id,
        modality,
        admin,
        payload.revision,
        payload,
        penalty_id,
        False,
    )


def delete_penalty(
    session: Session,
    tournament_id: int,
    modality: str,
    penalty_id: int,
    payload: PenaltyDelete,
    admin: User,
):
    return _mutate_penalty(
        session,
        tournament_id,
        modality,
        admin,
        payload.revision,
        None,
        penalty_id,
        True,
    )


def _mutate_penalty(
    session: Session,
    tournament_id: int,
    modality: str,
    admin: User,
    revision: int,
    payload: PenaltyWrite | None,
    penalty_id: int | None,
    deleting: bool,
):
    if get_application_role(admin) != "admin":
        raise AdminAccessRequiredException()
    tournament = load_visible_tournament(session, tournament_id, admin, lock=True)
    settings = load_bracket_settings(session, tournament) or {}
    points = points_for(settings, modality)
    bracket = load_bracket(session, tournament.id, modality)
    if bracket is None:
        fail("This discipline has no competition yet.")
    if revision != bracket.revision:
        fail("The data changed. Refresh the page before trying again.")
    _, state = load_competition_state(session, tournament, modality, points)
    try:
        sporting_change = True
        if deleting:
            penalty = _scoped_penalty(session, bracket.id, penalty_id)
            if penalty is None:
                session.commit()
                return projection(tournament, settings, bracket, state, True)
            if penalty.match_id is not None and _match_is_confirmed(state, penalty.match_id):
                fail("The result is confirmed. Reopen the match before changing a penalty.")
            match_id = penalty.match_id
            competitor_id, color, phase_id = penalty.competitor_id, penalty.color, penalty.phase_id
            session.delete(penalty)
            session.flush()
        else:
            competitor, match, phase = _validated_targets(session, bracket.id, payload)
            if (
                penalty_id is None
                and match is not None
                and not session.get(Round, match.round_id).published
            ):
                fail("Publish the round before recording a match penalty.")
            if (
                penalty_id is None
                and match is not None
                and not _match_has_clock_or_result(state, match.id)
            ):
                fail("Start the match before recording a penalty.")
            if (
                penalty_id is None
                and match is not None
                and _match_is_confirmed(state, match.id)
            ):
                fail("The result is confirmed. Reopen the match before changing a penalty.")
            if (
                penalty_id is None
                and match is None
                and payload.color == "black"
                and _has_match_in_progress(state, competitor.id)
            ):
                fail("Record the black card in the athlete's match in progress.")
            if penalty_id is None:
                penalty = Penalty(issued_by_user_id=admin.id)
                session.add(penalty)
            else:
                penalty = _scoped_penalty(session, bracket.id, penalty_id)
                if penalty is None:
                    fail("Penalty not found.")
                if (
                    payload.color != penalty.color
                    or competitor.id != penalty.competitor_id
                    or (match.id if match else None) != penalty.match_id
                    or (phase.id if phase else None) != penalty.phase_id
                ):
                    fail("Only the deduction and penalty reason can be edited.")
                sporting_change = penalty.deduction != payload.deduction
                if (
                    "occurred_at" in payload.model_fields_set
                    and payload.occurred_at != penalty.occurred_at
                    and match is not None
                    and _match_is_confirmed(state, match.id)
                ):
                    fail("The result is confirmed. Reopen the match before changing a penalty time.")
                if match is not None and _match_is_confirmed(state, match.id):
                    fail("The result is confirmed. Reopen the match before changing a penalty.")
            penalty.competitor_id = competitor.id
            penalty.match_id = match.id if match is not None else None
            penalty.phase_id = phase.id if phase is not None else None
            penalty.color = payload.color
            penalty.deduction = payload.deduction
            penalty.context = payload.context
            if penalty_id is None or "occurred_at" in payload.model_fields_set:
                penalty.occurred_at = payload.occurred_at
            session.flush()
            match_id = penalty.match_id
            competitor_id, color, phase_id = penalty.competitor_id, penalty.color, penalty.phase_id
        _, state = load_competition_state(session, tournament, modality, points)
        # Warnings have no sporting effect.
        if sporting_change and color != "warning":
            source_phase = next((kind for kind, identifier in state.get("phase_ids", {}).items() if identifier == phase_id), None)
            if match_id is not None:
                source_phase = next((kind for kind in ("qualification", "finals", "qualification_ties", "final_ties", "tag_ties") for round_data in state.get(kind, []) if any(match["id"] == match_id for match in round_data["matches"])), None)
            if color == "black":
                source_phase = "black"
            invalidate_manual_orders(session, state, source_phase, [competitor_id], match_id)
            if match_id is not None:
                _rescore_match_in_state(session, state, match_id, settings, modality)
            apply_published_walkovers(state)
            if state.get("completed") and source_phase != "tag_ties":
                clear_publication(state)
        save_competition_state(session, bracket, state)
        bracket.revision += 1
        session.flush()
        _, state = load_competition_state(session, tournament, modality, points)
        response = projection(tournament, settings, bracket, state, True)
        session.commit()
        return response
    except Exception:
        session.rollback()
        raise


def _has_match_in_progress(state, competitor_id: int) -> bool:
    """A card outside the match would not interrupt a started or scored, unconfirmed match."""
    return any(
        (match["exchanges"] or match.get("started_at") is not None) and not match["confirmed"]
        for phase in PHASE_KINDS
        for round_data in state.get(phase) or []
        if round_data["published"]
        for match in round_data["matches"]
        if competitor_id in (match["a"], match["b"])
    )


def _match_has_clock_or_result(state, match_id: int) -> bool:
    match = _state_match(state, match_id)
    return match is not None and bool(
        match.get("started_at") is not None
        or match.get("finished_at") is not None
        or match["exchanges"]
        or match["confirmed"]
    )


def _match_is_confirmed(state, match_id: int) -> bool:
    match = _state_match(state, match_id)
    return match is not None and bool(match["confirmed"])


def _state_match(state, match_id: int):
    for phase in PHASE_KINDS:
        for round_data in state.get(phase) or []:
            for match in round_data["matches"]:
                if match["id"] == match_id:
                    return match
    return None


def _scoped_penalty(session: Session, bracket_id: int, penalty_id: int | None):
    if penalty_id is None:
        return None
    return session.scalar(
        select(Penalty)
        .join(Competitor)
        .where(Penalty.id == penalty_id, Competitor.bracket_id == bracket_id)
    )


def _validated_targets(session: Session, bracket_id: int, payload: PenaltyWrite):
    competitor = session.get(Competitor, payload.competitor_id)
    if competitor is None or competitor.bracket_id != bracket_id:
        fail("The athlete does not belong to this discipline.")
    _validate_color_and_deduction(payload)
    match = None
    phase = None
    if payload.match_id is not None:
        match = session.get(Match, payload.match_id)
        if match is None:
            fail("Match not found.")
        round_row = session.get(Round, match.round_id)
        phase_row = session.get(Phase, round_row.phase_id)
        if phase_row.bracket_id != bracket_id:
            fail("The match does not belong to this discipline.")
        if competitor.id not in (match.competitor_a_id, match.competitor_b_id):
            fail("The athlete is not in this match.")
        if payload.phase is not None:
            fail("A match penalty cannot also name a phase.")
    elif payload.phase is not None:
        phase = session.scalar(
            select(Phase).where(
                Phase.bracket_id == bracket_id, Phase.kind == payload.phase
            )
        )
        if phase is None:
            fail("Phase not found.")
        if payload.color != "red":
            fail("Only an outside-match red card uses a phase.")
    elif payload.color in ("warning", "yellow", "red"):
        fail("This card needs a match or, for an outside red card, a phase.")
    return competitor, match, phase


def _validate_color_and_deduction(payload: PenaltyWrite) -> None:
    if payload.color in ("yellow", "red"):
        if payload.deduction not in (1, 2, 3):
            fail("Yellow and red deductions must be an integer from 1 to 3.")
        return
    if payload.deduction is not None:
        fail("Warnings and black cards have no deduction.")


def _rescore_match_in_state(session, state, match_id, settings, modality):
    option = modality_for(settings, modality)
    for kind in (
        "qualification",
        "finals",
        "qualification_ties",
        "final_ties",
        "tag_ties",
    ):
        for round_data in state.get(kind) or []:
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
    raise CompetitionError("Match not found.")
