"""Admin-only competition operations."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.auth.dependencies import require_admin
from app.auth.models import User
from app.core.db.session import get_session
from app.tournaments.brackets.schemas.brackets import (
    BracketUpdate,
    FinalsCreate,
    QualificationFinish,
    QualificationRoundCreate,
    ResultsPublication,
    TieBreakCreate,
    TieBreakPlacementsWrite,
)
from app.tournaments.brackets.schemas.competitors import (
    CompetitorBatchCreate,
    CompetitorCreate,
    CompetitorRegistrationImport,
    CompetitorUpdate,
)
from app.tournaments.brackets.schemas.matches import MatchResultWrite, MatchVideoWrite
from app.tournaments.brackets.schemas.penalties import (
    MatchPenaltyCreate,
    OutsidePenaltyCreate,
    PenaltyUpdate,
)
from app.tournaments.brackets.schemas.revisions import RevisionedWrite
from app.tournaments.brackets.schemas.rounds import PairingsWrite, RoundPublication
from app.tournaments.brackets.services.matches import changes as match_changes
from app.tournaments.brackets.services.matches import penalties
from app.tournaments.brackets.services.matches.details import match_details
from app.tournaments.brackets.services.phases import changes as phase_changes
from app.tournaments.brackets.services.phases import round_changes
from app.tournaments.brackets.services.roster import changes as roster_changes
from app.tournaments.brackets.services.roster.registrations import competitor_registration_rows
from app.tournaments.brackets.services.store import load_bracket_state
from app.tournaments.brackets.services.views import points_for, projection
from app.tournaments.configuration.services.bracket_settings import load_bracket_settings
from app.tournaments.configuration.services.catalog import load_visible_tournament

router = APIRouter(prefix="/api/staff/tournaments")
DB = Annotated[Session, Depends(get_session)]
Admin = Annotated[User, Depends(require_admin)]
BRACKET = "/{tournament_id}/brackets/{discipline}"
ROUND = "/{tournament_id}/rounds/{round_id}"
MATCH = "/{tournament_id}/matches/{match_id}"
PENALTY = "/{tournament_id}/penalties/{penalty_id}"


@router.get(BRACKET)
def staff_bracket(tournament_id: int, discipline: str, session: DB, admin: Admin):
    t = load_visible_tournament(session, tournament_id, admin)
    settings = load_bracket_settings(session, t)
    row, state = load_bracket_state(
        session, t, discipline, points_for(settings, discipline)
    )
    return projection(t, settings, row, state, True)


@router.patch(BRACKET)
def update_bracket(tournament_id: int, discipline: str, payload: BracketUpdate, session: DB, admin: Admin):
    return phase_changes.set_round_count(session, tournament_id, discipline, payload, admin)


@router.get("/{tournament_id}/competitor-candidates")
def eligible_registrations(
    tournament_id: int,
    session: DB,
    admin: Admin,
    request: Request,
    discipline: str | None = None,
):
    if "modality" in request.query_params:
        raise HTTPException(422, "Use the discipline query parameter.")
    tournament = load_visible_tournament(session, tournament_id, admin)
    return [
        {
            key: row[key]
            for key in (
                "id",
                "name",
                "club",
                "pass_id",
                "pass_name",
                "registration_status",
                "source_tournament_id",
                "source_tournament_name",
            )
        }
        for row in competitor_registration_rows(session, tournament, discipline=discipline)
    ]


@router.post(BRACKET + "/competitors")
def create_competitor(tournament_id: int, discipline: str, payload: CompetitorCreate, session: DB, admin: Admin):
    return roster_changes.create_competitor(session, tournament_id, discipline, payload, admin)


@router.post(BRACKET + "/competitors/batch")
def create_competitors(tournament_id: int, discipline: str, payload: CompetitorBatchCreate, session: DB, admin: Admin):
    return roster_changes.create_competitors(session, tournament_id, discipline, payload, admin)


@router.post(BRACKET + "/competitors/import-registrations")
def import_registrations(
    tournament_id: int, discipline: str, payload: CompetitorRegistrationImport, session: DB, admin: Admin
):
    return roster_changes.import_registered_competitors(session, tournament_id, discipline, payload, admin)


@router.patch("/{tournament_id}/competitors/{competitor_id}")
def update_competitor(tournament_id: int, competitor_id: int, payload: CompetitorUpdate, session: DB, admin: Admin):
    return roster_changes.update_competitor(session, tournament_id, competitor_id, payload, admin)


@router.post(BRACKET + "/qualification-rounds")
def create_qualification_round(
    tournament_id: int, discipline: str, payload: QualificationRoundCreate, session: DB, admin: Admin
):
    return phase_changes.generate_qualification_round(session, tournament_id, discipline, payload, admin)


@router.post(BRACKET + "/finish-qualification")
def finish_qualification(
    tournament_id: int, discipline: str, payload: QualificationFinish, session: DB, admin: Admin
):
    return phase_changes.finish_qualification(session, tournament_id, discipline, payload, admin)


@router.post(BRACKET + "/finals")
def create_finals(tournament_id: int, discipline: str, payload: FinalsCreate, session: DB, admin: Admin):
    return phase_changes.generate_finals(session, tournament_id, discipline, payload, admin)


@router.post(BRACKET + "/tie-breaks")
def create_tie_breaks(tournament_id: int, discipline: str, payload: TieBreakCreate, session: DB, admin: Admin):
    return phase_changes.generate_tie_breaks(session, tournament_id, discipline, payload, admin)


@router.put("/{tournament_id}/tie-breaks/{tie_break_id}/placements")
def replace_tie_break_placements(
    tournament_id: int, tie_break_id: int, payload: TieBreakPlacementsWrite, session: DB, admin: Admin
):
    return phase_changes.resolve_tie_break(session, tournament_id, tie_break_id, payload, admin)


@router.post(BRACKET + "/publish-results")
def publish_results(tournament_id: int, discipline: str, payload: ResultsPublication, session: DB, admin: Admin):
    return phase_changes.publish_results(session, tournament_id, discipline, payload, admin)


@router.post(BRACKET + "/phases/{phase}/invalidate")
def invalidate_phase(
    tournament_id: int, discipline: str, phase: str, payload: RevisionedWrite, session: DB, admin: Admin
):
    return phase_changes.invalidate_phase(session, tournament_id, discipline, phase, payload, admin)


@router.put(ROUND + "/pairings")
def replace_pairings(tournament_id: int, round_id: int, payload: PairingsWrite, session: DB, admin: Admin):
    return round_changes.replace_pairings(session, tournament_id, round_id, payload, admin)


@router.post(ROUND + "/publish")
def publish_round(tournament_id: int, round_id: int, payload: RoundPublication, session: DB, admin: Admin):
    return round_changes.publish_round(session, tournament_id, round_id, payload, admin)


@router.post(ROUND + "/close")
def close_round(tournament_id: int, round_id: int, payload: RevisionedWrite, session: DB, admin: Admin):
    return round_changes.close_round(session, tournament_id, round_id, payload, admin)


@router.get(MATCH)
def staff_match(tournament_id: int, match_id: int, session: DB, admin: Admin):
    return match_details(session, tournament_id, match_id, admin, staff=True)


@router.post(MATCH + "/start")
def start_match(tournament_id: int, match_id: int, payload: RevisionedWrite, session: DB, admin: Admin):
    return match_changes.start_match(session, tournament_id, match_id, payload, admin)


@router.put(MATCH + "/result")
def replace_match_result(tournament_id: int, match_id: int, payload: MatchResultWrite, session: DB, admin: Admin):
    return match_changes.save_match_result(session, tournament_id, match_id, payload, admin)


@router.put(MATCH + "/video")
def replace_match_video(tournament_id: int, match_id: int, payload: MatchVideoWrite, session: DB, admin: Admin):
    return match_changes.save_match_video(session, tournament_id, match_id, payload, admin)


@router.post(MATCH + "/reopen")
def reopen_match(tournament_id: int, match_id: int, payload: RevisionedWrite, session: DB, admin: Admin):
    return match_changes.reopen_match(session, tournament_id, match_id, payload, admin)


@router.post(MATCH + "/restart")
def restart_match(tournament_id: int, match_id: int, payload: RevisionedWrite, session: DB, admin: Admin):
    return match_changes.restart_match(session, tournament_id, match_id, payload, admin)


@router.post(MATCH + "/penalties")
def create_match_penalty(tournament_id: int, match_id: int, payload: MatchPenaltyCreate, session: DB, admin: Admin):
    return penalties.create_match_penalty(session, tournament_id, match_id, payload, admin)


@router.post(BRACKET + "/penalties")
def create_outside_penalty(
    tournament_id: int, discipline: str, payload: OutsidePenaltyCreate, session: DB, admin: Admin
):
    return penalties.create_outside_penalty(session, tournament_id, discipline, payload, admin)


@router.patch(PENALTY)
def update_penalty(tournament_id: int, penalty_id: int, payload: PenaltyUpdate, session: DB, admin: Admin):
    return penalties.update_penalty(session, tournament_id, penalty_id, payload, admin)


@router.delete(PENALTY)
def delete_penalty(tournament_id: int, penalty_id: int, payload: RevisionedWrite, session: DB, admin: Admin):
    return penalties.delete_penalty(session, tournament_id, penalty_id, payload, admin)
