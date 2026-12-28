"""Find the bracket that owns a resource addressed by its own ID."""

from typing import TypeVarTuple, cast

from sqlalchemy import Row, Select, select
from sqlalchemy.orm import Session

from app.tournaments.brackets.models import Bracket, Competitor, Penalty, Phase, Round, TieBreak
from app.tournaments.configuration.models.discipline import Discipline
from app.tournaments.configuration.models.tournament_discipline import TournamentDiscipline
from app.tournaments.exceptions import RegistrationResourceNotFoundError
from app.tournaments.brackets.schemas.state import PhaseName


RecordTs = TypeVarTuple("RecordTs")


def _find_bracket_record_in_tournament(
    session: Session,
    tournament_id: int,
    query: Select[*RecordTs],
    missing: str,
) -> Row[*RecordTs]:
    """The query must already join Bracket."""
    found = session.execute(
        query.join(TournamentDiscipline, Bracket.tournament_discipline_id == TournamentDiscipline.id)
        .join(Discipline, TournamentDiscipline.discipline_id == Discipline.id)
        .where(TournamentDiscipline.tournament_id == tournament_id)
    ).one_or_none()
    if found is None:
        raise RegistrationResourceNotFoundError(missing)
    return found


def find_round_location(session: Session, tournament_id: int, round_id: int) -> tuple[str, PhaseName, int]:
    """Return the discipline, phase kind and round number."""
    query = (
        select(Discipline.slug, Phase.kind, Round.number)
        .select_from(Round)
        .join(Phase, Round.phase_id == Phase.id)
        .join(Bracket, Phase.bracket_id == Bracket.id)
        .where(Round.id == round_id)
    )
    found = _find_bracket_record_in_tournament(session, tournament_id, query, "Round not found.")
    discipline, kind, number = found
    # The column only stores phase names.
    return discipline, cast(PhaseName, kind), number


def find_competitor_discipline(session: Session, tournament_id: int, competitor_id: int) -> str:
    query = (
        select(Discipline.slug)
        .select_from(Competitor)
        .join(Bracket, Competitor.bracket_id == Bracket.id)
        .where(Competitor.id == competitor_id)
    )
    return _find_bracket_record_in_tournament(session, tournament_id, query, "Athlete not found.")[0]


def find_tie_break_discipline(session: Session, tournament_id: int, tie_break_id: int) -> str:
    query = (
        select(Discipline.slug)
        .select_from(TieBreak)
        .join(Bracket, TieBreak.bracket_id == Bracket.id)
        .where(TieBreak.id == tie_break_id)
    )
    return _find_bracket_record_in_tournament(session, tournament_id, query, "Tie-break not found.")[0]


def find_penalty_discipline(session: Session, tournament_id: int, penalty_id: int) -> str:
    query = (
        select(Discipline.slug)
        .select_from(Penalty)
        .join(Competitor, Penalty.competitor_id == Competitor.id)
        .join(Bracket, Competitor.bracket_id == Bracket.id)
        .where(Penalty.id == penalty_id)
    )
    return _find_bracket_record_in_tournament(session, tournament_id, query, "Penalty not found.")[0]
