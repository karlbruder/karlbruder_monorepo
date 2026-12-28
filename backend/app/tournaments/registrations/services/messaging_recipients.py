"""Tournament registration identities available to staff messaging."""

from uuid import UUID

from app.core.db.counters import object_exists
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.exceptions import AdminAccessRequiredException
from app.auth.models import User
from app.auth.services.account_email import AccountEmailReader
from app.auth.supabase.roles import get_application_role
from app.tournaments.exceptions import RegistrationResourceNotFoundError
from app.tournaments.models import Tournament
from app.tournaments.registrations.models import TournamentRegistration
from app.tournaments.registrations.schemas import MessagingRecipientEmailRecord, MessagingRecipientRecord


def list_messaging_recipients_with_emails(
    session: Session, actor: User, tournament_id: int, accounts: AccountEmailReader
) -> list[MessagingRecipientEmailRecord]:
    recipients = list_messaging_recipients(session, actor, tournament_id)
    emails = accounts.read_emails([UUID(recipient["user_id"]) for recipient in recipients])
    return [
        {**recipient, "email": emails.get(UUID(recipient["user_id"]))} for recipient in recipients
    ]


def list_messaging_recipients(session: Session, actor: User, tournament_id: int) -> list[MessagingRecipientRecord]:
    if get_application_role(actor) != "admin":
        raise AdminAccessRequiredException()
    if not object_exists(session, Tournament, Tournament.id == tournament_id):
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
