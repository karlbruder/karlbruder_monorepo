"""Link competitors saved before athletes existed.

Run `python -m app.scripts.backfills.backfill_competitor_athletes`, with
`--dry-run` to change nothing. A competitor whose athlete is already in the same
bracket is skipped and listed.
"""

import argparse

import app.core.files.models  # noqa: F401 - registers related tables
import app.karlmart.catalog.models  # noqa: F401 - registers related tables
import app.karlmart.orders.models  # noqa: F401 - registers related tables
import app.karlmart.payments.models  # noqa: F401 - registers related tables
import app.messaging.models  # noqa: F401 - registers related tables
import app.tournaments.models  # noqa: F401 - registers related tables
from app.core.db import create_sync_engine
from app.core.db.session import create_sync_session_maker, get_sync_session
from app.tournaments.brackets.services.roster.athlete_backfill import backfill_competitor_athletes
from config import settings


def run_athlete_backfill() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dry-run", action="store_true", help="report without saving")
    dry_run = parser.parse_args().dry_run

    engine = create_sync_engine(settings.get_database_url())
    try:
        with get_sync_session(create_sync_session_maker(engine)) as session:
            report = backfill_competitor_athletes(session)
            if dry_run:
                session.rollback()
            else:
                session.commit()
    finally:
        engine.dispose()
    print(f"{'Would link' if dry_run else 'Linked'} {report.linked_count} competitors.")
    if report.skipped_competitor_ids:
        print(f"Skipped, athlete already in the bracket: {report.skipped_competitor_ids}")


if __name__ == "__main__":
    run_athlete_backfill()
