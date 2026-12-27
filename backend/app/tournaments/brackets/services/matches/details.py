"""Read a match and its permitted sporting context."""

from sqlalchemy import select

from app.tournaments.brackets.models.bracket import Bracket
from app.tournaments.brackets.models.match import Match
from app.tournaments.brackets.models.penalty import Penalty
from app.tournaments.brackets.services.actions import apply_bracket_action
from app.tournaments.brackets.services.matches.penalties import create_penalty, delete_penalty, update_penalty
from app.tournaments.brackets.models.phase import Phase
from app.tournaments.brackets.models.round import Round
from app.tournaments.brackets.services.store import load_bracket_state
from app.tournaments.brackets.services.views import points_for, projection
from app.tournaments.configuration.models.discipline import Discipline
from app.tournaments.configuration.models.tournament_discipline import TournamentDiscipline
from app.tournaments.configuration.services.bracket_settings import load_bracket_settings
from app.tournaments.configuration.services.catalog import load_visible_tournament
from app.tournaments.exceptions import RegistrationResourceNotFoundError


def match_context(session, tournament_id, match_id, user, *, staff=False):
    tournament = load_visible_tournament(session, tournament_id, user)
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
    return tournament, context


def match_details(session, tournament_id, match_id, user, *, staff=False):
    tournament, (discipline, phase, number) = match_context(
        session, tournament_id, match_id, user, staff=staff
    )
    settings = load_bracket_settings(session, tournament)
    row, state = load_bracket_state(session, tournament, discipline, points_for(settings, discipline))
    data = projection(tournament, settings, row, state, staff)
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


def apply_match_action(session, tournament_id, match_id, payload, admin):
    _, (discipline, phase, number) = match_context(session, tournament_id, match_id, admin, staff=True)
    action = payload.model_copy(update={"match_id": match_id, "phase": phase, "round_number": number})
    apply_bracket_action(tournament_id, discipline, action, session, admin)
    return match_details(session, tournament_id, match_id, admin, staff=True)


def apply_match_penalty(session, tournament_id, match_id, payload, admin, *, penalty_id=None, delete=False):
    _, (discipline, _, _) = match_context(session, tournament_id, match_id, admin, staff=True)
    if penalty_id is not None:
        penalty = session.get(Penalty, penalty_id)
        if penalty is None or penalty.match_id != match_id:
            raise RegistrationResourceNotFoundError("Penalty not found")
    if delete:
        delete_penalty(session, tournament_id, discipline, penalty_id, payload, admin)
    else:
        payload = payload.model_copy(update={"match_id": match_id, "phase": None})
        if penalty_id is None:
            create_penalty(session, tournament_id, discipline, payload, admin)
        else:
            update_penalty(session, tournament_id, discipline, penalty_id, payload, admin)
    return match_details(session, tournament_id, match_id, admin, staff=True)
