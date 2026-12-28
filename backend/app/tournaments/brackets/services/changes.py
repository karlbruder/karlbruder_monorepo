"""Run one staff change under the tournament lock and bracket revision check."""

from collections.abc import Callable
from dataclasses import dataclass

from sqlalchemy.orm import Session

from app.auth.exceptions import AdminAccessRequiredException
from app.auth.models import User
from app.auth.supabase.roles import get_application_role
from app.tournaments.brackets.exceptions import BracketError, fail
from app.tournaments.brackets.models import Bracket
from app.tournaments.brackets.services.store import (
    get_or_create_bracket,
    load_bracket_state,
    save_bracket_state,
    is_tournament_finished,
)
from app.tournaments.brackets.services.views import get_discipline_settings, build_bracket_view
from app.tournaments.configuration.services.bracket_settings import load_bracket_settings
from app.tournaments.configuration.services.catalog import load_visible_tournament
from app.tournaments.models import Tournament
from app.tournaments.brackets.schemas.views import BracketView
from app.tournaments.brackets.schemas.state import TIE_PHASES, BracketState
from app.tournaments.configuration.schemas.bracket_settings import (
    BracketSettingsRecord,
    DisciplineOption,
)


@dataclass
class BracketChange:
    session: Session
    tournament: Tournament
    settings: BracketSettingsRecord
    option: DisciplineOption
    actor: str
    # None until the first change creates the bracket.
    row: Bracket | None
    state: BracketState


# A change may return work that needs the saved bracket rows.
Apply = Callable[[BracketChange], Callable[[Bracket], None] | None]


def apply_bracket_change(
    session: Session,
    tournament_id: int,
    discipline: str,
    admin: User,
    revision: int,
    apply: Apply,
    *,
    correction: bool = False,
) -> BracketView:
    """Apply a change and return the staff projection.

    Corrections stay allowed after the tournament or bracket is finished.
    """
    if get_application_role(admin) != "admin":
        raise AdminAccessRequiredException()
    # All mutations of this tournament serialize, including first creation.
    tournament = load_visible_tournament(session, tournament_id, admin, lock=True)
    settings = load_bracket_settings(session, tournament) or {}
    option = get_discipline_settings(settings, discipline)
    points = option["points"]
    qualification_format = settings.get("qualification_format")
    finals_format = settings.get("finals_format")
    if qualification_format not in ("none", "swiss") or finals_format not in ("none", "round_robin"):
        raise BracketError("Configure Swiss qualification and round-robin finals.")
    if qualification_format == "none" and finals_format == "none":
        raise BracketError("Configure at least one bracket phase.")
    if not correction and is_tournament_finished(session, tournament_id):
        raise BracketError("Tournament is finished and cannot be edited")
    row, state = load_bracket_state(session, tournament, discipline, points)
    if revision != (row.revision if row else 0):
        raise BracketError("The data changed. Refresh the page before trying again.")
    for phase in TIE_PHASES:
        state.setdefault(phase, [])
    try:
        if state["completed"] and not correction:
            fail("Final results are published. Sporting changes are locked.")
        change = BracketChange(session, tournament, settings, option, str(admin.id), row, state)
        after_save = apply(change)
        if row is None:
            row = get_or_create_bracket(session, tournament, discipline)
        save_bracket_state(session, row, state)
        if after_save:
            after_save(row)
        row.revision += 1
        session.flush()
        state = load_bracket_state(session, tournament, discipline, points)[1]
        response = build_bracket_view(tournament, settings, row, state, True)
        session.commit()
        return response
    except Exception:
        session.rollback()
        raise
