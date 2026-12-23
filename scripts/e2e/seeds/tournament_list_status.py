"""Seed tournaments that cover each catalog status on the public and staff lists."""

from datetime import UTC, datetime, timedelta, timezone

from sqlalchemy.orm import Session
from seeds.disciplines import seed_tournament



def seed_tournament_list_status(session: Session, accounts: dict) -> dict:
    now = datetime.now(UTC)
    today = now.astimezone(timezone(timedelta(hours=-3))).date()
    tournaments = {
        'future': seed_tournament(session,
            name='E2E Status Future', slug='e2e-status-future',
            starts_at=now + timedelta(days=200), ends_at=now + timedelta(days=201),
            registration_opens_on=today + timedelta(days=150),
            registration_closes_on=today + timedelta(days=190),
        ),
        'upcoming': seed_tournament(session,
            name='E2E Status Upcoming', slug='e2e-status-upcoming',
            starts_at=now + timedelta(days=40), ends_at=now + timedelta(days=41),
            registration_opens_on=today + timedelta(days=10),
            registration_closes_on=today + timedelta(days=30),
        ),
        'registration_open': seed_tournament(session,
            name='E2E Status Registration Open', slug='e2e-status-registration-open',
            starts_at=now + timedelta(days=30), ends_at=now + timedelta(days=31),
            registration_opens_on=today - timedelta(days=1),
            registration_closes_on=today + timedelta(days=10),
        ),
        'coming_soon': seed_tournament(session,
            name='E2E Status Coming Soon', slug='e2e-status-coming-soon',
            starts_at=now + timedelta(days=20), ends_at=now + timedelta(days=21),
            registration_opens_on=today - timedelta(days=10),
            registration_closes_on=today - timedelta(days=1),
        ),
        'live': seed_tournament(session,
            name='E2E Status Live', slug='e2e-status-live',
            starts_at=now - timedelta(hours=2), ends_at=now + timedelta(days=1),
            registration_opens_on=today - timedelta(days=10),
            registration_closes_on=today - timedelta(days=1),
        ),
        'concluded': seed_tournament(session,
            name='E2E Status Concluded', slug='e2e-status-concluded',
            starts_at=now - timedelta(days=10), ends_at=now - timedelta(days=9),
            registration_opens_on=today - timedelta(days=20),
            registration_closes_on=today - timedelta(days=12),
        ),
    }
    session.add_all(tournaments.values())
    session.commit()
    return {f'{key}_tournament_id': tournament.id for key, tournament in tournaments.items()}
