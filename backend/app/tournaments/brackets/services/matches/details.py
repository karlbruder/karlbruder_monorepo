"""Read a match and its permitted sporting context."""

from sqlalchemy import select

from app.tournaments.brackets.models.bracket import Bracket
from app.tournaments.brackets.models.match import Match
from app.tournaments.brackets.models.phase import Phase
from app.tournaments.brackets.models.round import Round
from app.tournaments.brackets.services.store import load_bracket_state
from app.tournaments.brackets.services.views import get_discipline_points, build_bracket_view
from app.tournaments.configuration.models.discipline import Discipline
from app.tournaments.configuration.models.tournament_discipline import TournamentDiscipline
from app.tournaments.configuration.services.bracket_settings import load_bracket_settings
from app.tournaments.configuration.services.catalog import load_visible_tournament, require_internal_tournament_started
from app.tournaments.exceptions import RegistrationResourceNotFoundError
from app.auth.models import AnonymousUser, User
from app.tournaments.brackets.schemas.views import MatchDetails
from app.tournaments.brackets.schemas.state import PhaseName
from sqlalchemy.orm import Session
from app.tournaments.models import Tournament
from typing import cast


def load_visible_match_context(
    session: Session,
    tournament_id: int,
    match_id: int,
    user: User | AnonymousUser,
    *,
    staff: bool = False,
) -> tuple[Tournament, tuple[str, PhaseName, int]]:
    tournament = load_visible_tournament(session, tournament_id, user)
    if not staff:
        require_internal_tournament_started(tournament)
    query = (
        select(Discipline.slug, Phase.kind, Round.number)
        .select_from(Match)
        .join(Round, Match.round_id == Round.id)
        .join(Phase, Round.phase_id == Phase.id)
        .join(Bracket, Phase.bracket_id == Bracket.id)
        .join(TournamentDiscipline, Bracket.tournament_discipline_id == TournamentDiscipline.id)
        .join(Discipline, TournamentDiscipline.discipline_id == Discipline.id)
        .where(Match.id == match_id, TournamentDiscipline.tournament_id == tournament_id)
    )
    if not staff:
        query = query.where(Round.published.is_(True))
    context = session.execute(query).one_or_none()
    if context is None:
        raise RegistrationResourceNotFoundError("Match not found")
    discipline, kind, number = context
    # The column only stores phase names.
    return tournament, (discipline, cast(PhaseName, kind), number)


def read_match_details(
    session: Session,
    tournament_id: int,
    match_id: int,
    user: User | AnonymousUser,
    *,
    staff: bool = False,
) -> MatchDetails:
    tournament, (discipline, phase, number) = load_visible_match_context(
        session, tournament_id, match_id, user, staff=staff
    )
    settings = load_bracket_settings(session, tournament)
    row, state = load_bracket_state(session, tournament, discipline, get_discipline_points(settings, discipline))
    data = build_bracket_view(tournament, settings, row, state, staff)
    round_data = next(item for item in data["state"][phase] if item["number"] == number)
    match = next(item for item in round_data["matches"] if item["id"] == match_id)
    participants = [item for item in data["state"]["participants"] if item["id"] in (match["a"], match["b"])]
    return {
        "revision": data["revision"],
        "discipline": discipline,
        "phase": phase,
        "round": {**round_data, "matches": [match]},
        "match": match,
        "participants": participants,
        "penalties": [item for item in data["state"].get("penalties", []) if item["competitor_id"] in (match["a"], match["b"])],
        "points": round_data.get("points") or state["points"],
        "time_limit": round_data.get("match_time_limit_seconds") or next((item.get("match_time_limit_seconds", 180) for item in data["disciplines"] if item["discipline"] == discipline), 180),
    }
