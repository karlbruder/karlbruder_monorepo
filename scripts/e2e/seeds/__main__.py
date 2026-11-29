"""Prepare fixture accounts and tournaments, then emit metadata for Playwright."""

import json

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

import app.main  # noqa: F401  # Register all mapped models.
from config import settings
from seeds.accounts import seed_accounts
from seeds.authorization import seed_authorization
from seeds.cancellation_refunds import seed_cancellation_refunds
from seeds.payment_resubmission import seed_payment_resubmission
from seeds.tournaments import seed_tournaments
from seeds.tournament_administration import seed_tournament_administration


def main() -> None:
    accounts = seed_accounts()
    engine = create_engine(settings.get_database_url())
    try:
        with Session(engine) as session:
            metadata = seed_tournaments(session, accounts)
            metadata['payment_resubmission'] = seed_payment_resubmission(session, accounts)
            metadata['cancellationRefunds'] = seed_cancellation_refunds(session, accounts)
            metadata['authorization'] = seed_authorization(session, accounts)
            metadata['tournament_administration'] = seed_tournament_administration(session, accounts)
            print(json.dumps(metadata))
    finally:
        engine.dispose()


if __name__ == '__main__':
    main()
