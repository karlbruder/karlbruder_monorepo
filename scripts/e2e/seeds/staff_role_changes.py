"""Create isolated tournaments for staff account role transitions."""

from datetime import UTC, datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy.orm import Session
from seeds.disciplines import seed_tournament, seed_offering

from app.karlmart.catalog.models import Price, Product
from app.tournaments.models import TournamentPaymentSettings


def seed_staff_role_changes(session: Session, accounts: dict) -> dict:
    now = datetime.now(UTC)
    today = now.astimezone(timezone(timedelta(hours=-3))).date()
    ids = {}
    for kind in ('public', 'internal'):
        tournament = seed_tournament(session,
            name=f'E2E Staff Roles {kind}', slug=f'e2e-staff-roles-{kind}',
            starts_at=now + timedelta(days=30), registration_opens_on=today - timedelta(days=1),
            registration_closes_on=today + timedelta(days=10), competitor_capacity=3,
            location='Fixture venue', is_internal=kind == 'internal',
        )
        product = Product(name=f'Staff roles entry {kind}', description='Synthetic entry')
        session.add_all([tournament, product])
        session.flush()
        session.add_all([
            seed_offering(session,tournament_id=tournament.id, product_id=product.id),
            Price(product_id=product.id, amount=Decimal('100.00')),
            TournamentPaymentSettings(tournament_id=tournament.id, pix_key='fixture@example.test'),
        ])
        ids[f'{kind}_tournament_id'] = tournament.id
    session.commit()
    for kind in ('manager', 'target'):
        account = accounts[f'staff-role-{kind}']
        ids[f'{kind}_id'] = account['id']
        ids[f'{kind}_email'] = account['email']
    return ids
