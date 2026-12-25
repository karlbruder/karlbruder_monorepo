"""Tournament registration identities available to staff messaging."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.exceptions import AdminAccessRequiredException
from app.auth.models import User
from app.auth.supabase.roles import get_application_role
from app.tournaments.exceptions import RegistrationResourceNotFoundError
from app.tournaments.models import Tournament
from app.tournaments.registrations.models import TournamentRegistration


def list_messaging_recipients(session: Session, actor: User, tournament_id: int) -> list[dict]:
    if get_application_role(actor) != "admin":
        raise AdminAccessRequiredException()
    if session.get(Tournament, tournament_id) is None:
        raise RegistrationResourceNotFoundError("Tournament not found")
    rows = session.execute(
        select(
            TournamentRegistration.user_id,
            TournamentRegistration.full_name,
            TournamentRegistration.social_name,
        )
        .where(TournamentRegistration.tournament_id == tournament_id)
        .order_by(TournamentRegistration.full_name, TournamentRegistration.id)
    ).all()
    return [
        {"user_id": str(row.user_id), "name": row.social_name or row.full_name}
        for row in rows
    ]
