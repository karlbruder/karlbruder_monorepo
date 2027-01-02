"""Link competitors that predate athletes. Safe to run more than once."""

from dataclasses import dataclass, field

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.athletes.services.athletes import get_or_create_athlete
from app.core.db.counters import object_exists
from app.core.db.crud import list_objects
from app.tournaments.brackets.models import Competitor
from app.tournaments.registrations.models import (
    TournamentDisciplineEntry,
    TournamentRegistration,
)


@dataclass
class AthleteBackfillReport:
    linked_count: int = 0
    # Their athlete is already in the same bracket. Staff must decide.
    skipped_competitor_ids: list[int] = field(default_factory=list)


def backfill_competitor_athletes(session: Session) -> AthleteBackfillReport:
    """Give every competitor without an athlete one. The caller commits."""
    report = AthleteBackfillReport()
    competitors = list_objects(
        session, Competitor, Competitor.athlete_id.is_(None), order_by=[Competitor.id]
    ).all()
    for competitor in competitors:
        registration = session.scalar(
            select(TournamentRegistration)
            .join(TournamentDisciplineEntry)
            .where(TournamentDisciplineEntry.id == competitor.discipline_entry_id)
        )
        athlete, _ = get_or_create_athlete(
            session,
            display_name=competitor.display_name,
            club=competitor.club,
            user_id=registration.user_id if registration else competitor.user_id,
            identity_document_type=registration.identity_document_type if registration else None,
            identity_document_number_normalized=(
                registration.identity_document_number_normalized if registration else None
            ),
        )
        if object_exists(
            session,
            Competitor,
            Competitor.bracket_id == competitor.bracket_id,
            Competitor.athlete_id == athlete.id,
        ):
            report.skipped_competitor_ids.append(competitor.id)
            continue
        competitor.athlete_id = athlete.id
        session.flush()
        report.linked_count += 1
    return report
