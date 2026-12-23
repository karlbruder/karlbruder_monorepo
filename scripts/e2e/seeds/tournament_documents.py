"""Seed an isolated tournament for document publication and acceptance."""

from datetime import UTC, datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy.orm import Session
from seeds.disciplines import seed_tournament, seed_offering

from app.karlmart.catalog.models import Price, Product
from app.tournaments.models import TournamentPaymentSettings


def seed_tournament_documents(session: Session, accounts: dict) -> dict:
    now = datetime.now(UTC)
    today = now.astimezone(timezone(timedelta(hours=-3))).date()
    tournament = seed_tournament(session,
        name='E2E Tournament Documents', slug='e2e-tournament-documents',
        starts_at=now + timedelta(days=30), registration_opens_on=today - timedelta(days=1),
        registration_closes_on=today + timedelta(days=10), location='Fixture venue',
    )
    product = Product(name='Documents entry', description='Synthetic tournament entry')
    session.add_all([tournament, product])
    session.flush()
    session.add_all([
        seed_offering(session,tournament_id=tournament.id, product_id=product.id),
        Price(product_id=product.id, amount=Decimal('100.00')),
        TournamentPaymentSettings(tournament_id=tournament.id, pix_key='documents@example.test'),
    ])
    session.commit()
    return {'tournament_id': tournament.id}
