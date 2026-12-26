"""Prepare fixture accounts and tournaments, then emit metadata for Playwright."""

import json

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

import app.main  # noqa: F401  # Register all mapped models.
from app.tournaments.configuration.services.bracket_settings import ensure_discipline_catalog
from config import settings
from seeds.accounts import seed_accounts
from seeds.seeder import seed_features


def main() -> None:
    accounts = seed_accounts()
    engine = create_engine(settings.get_database_url())
    try:
        with Session(engine) as session:
            ensure_discipline_catalog(session)
            session.commit()
            metadata = seed_features(session, accounts)
            print(json.dumps(metadata))
    finally:
        engine.dispose()


if __name__ == '__main__':
    main()
