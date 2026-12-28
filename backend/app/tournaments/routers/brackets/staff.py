"""Bracket and phase operations requiring guild staff."""

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.auth.dependencies import require_admin
from app.auth.models import User
from app.core.db.session import get_session
from app.tournaments.brackets.services import bracket_reads
from app.tournaments.brackets.schemas.brackets import (
    BracketUpdate,
    FinalsCreate,
    QualificationFinish,
    QualificationRoundCreate,
    ResultsPublication,
    TieBreakCreate,
    TieBreakPlacementsWrite,
)
from app.tournaments.brackets.schemas.revisions import RevisionedWrite
from app.tournaments.brackets.services.phases import changes as phase_changes
from app.tournaments.brackets.schemas.views import BracketView

router = APIRouter(prefix="/api/staff/tournaments")
DB = Annotated[Session, Depends(get_session)]
Admin = Annotated[User, Depends(require_admin)]
BRACKET = "/{tournament_id}/brackets/{discipline}"


@router.get(BRACKET, response_model=None)
def read_staff_discipline_bracket(tournament_id: int, discipline: str, session: DB, admin: Admin) -> BracketView:
    return bracket_reads.read_discipline_bracket(
        session, tournament_id, discipline, admin, staff=True
    )


@router.patch(BRACKET, response_model=None)
def update_bracket_round_count(tournament_id: int, discipline: str, payload: BracketUpdate, session: DB, admin: Admin) -> BracketView:
    return phase_changes.set_qualification_round_count(session, tournament_id, discipline, payload, admin)


@router.post(BRACKET + "/qualification-rounds", response_model=None)
def create_qualification_round(
    tournament_id: int, discipline: str, payload: QualificationRoundCreate, session: DB, admin: Admin
) -> BracketView:
    return phase_changes.create_qualification_round_in_bracket(session, tournament_id, discipline, payload, admin)


@router.post(BRACKET + "/finish-qualification", response_model=None)
def finish_bracket_qualification_early(
    tournament_id: int, discipline: str, payload: QualificationFinish, session: DB, admin: Admin
) -> BracketView:
    return phase_changes.finish_bracket_qualification(session, tournament_id, discipline, payload, admin)


@router.post(BRACKET + "/finals", response_model=None)
def create_bracket_finals(tournament_id: int, discipline: str, payload: FinalsCreate, session: DB, admin: Admin) -> BracketView:
    return phase_changes.create_finals_phase(session, tournament_id, discipline, payload, admin)


@router.post(BRACKET + "/tie-breaks", response_model=None)
def create_bracket_tie_breaks(tournament_id: int, discipline: str, payload: TieBreakCreate, session: DB, admin: Admin) -> BracketView:
    return phase_changes.create_tie_break_matches(session, tournament_id, discipline, payload, admin)


@router.put("/{tournament_id}/tie-breaks/{tie_break_id}/placements", response_model=None)
def replace_tie_break_placements(
    tournament_id: int, tie_break_id: int, payload: TieBreakPlacementsWrite, session: DB, admin: Admin
) -> BracketView:
    return phase_changes.resolve_tie_break_order(session, tournament_id, tie_break_id, payload, admin)


@router.post(BRACKET + "/publish-results", response_model=None)
def publish_discipline_results(tournament_id: int, discipline: str, payload: ResultsPublication, session: DB, admin: Admin) -> BracketView:
    return phase_changes.publish_bracket_results(session, tournament_id, discipline, payload, admin)


@router.post(BRACKET + "/phases/{phase}/invalidate", response_model=None)
def invalidate_bracket_phase(
    tournament_id: int, discipline: str, phase: str, payload: RevisionedWrite, session: DB, admin: Admin
) -> BracketView:
    return phase_changes.invalidate_later_bracket_phase(session, tournament_id, discipline, phase, payload, admin)
