"""Seed isolated data for tournament administration journeys."""

from datetime import UTC, datetime, timedelta, timezone
from decimal import Decimal

from app.tournaments.registrations.services.discipline_entries import allocate_discipline_entry_seats
from sqlalchemy.orm import Session
from seeds.disciplines import seed_tournament, seed_offering

from app.auth.models import User
from app.karlmart.catalog.models import Price, Product
from app.tournaments.models import TournamentPaymentSettings
from app.tournaments.registrations.schemas import RegistrationCreate
from app.tournaments.registrations.services.registration_acceptances import (
    build_registration_acceptance_content,
    calculate_registration_acceptance_digest,
)
from app.tournaments.registrations.services.tournament_registrations import (
    create_tournament_registration,
)


def seed_tournament_administration(session: Session, accounts: dict) -> dict:
    tournament = seed_tournament(session,
        name='E2E Administration Sentinel', slug='e2e-administration-sentinel',
        starts_at=datetime.now(UTC) + timedelta(days=60),
        location='Sentinel venue', description='Sentinel description',
    )
    session.add(tournament)
    session.flush()
    session.add(TournamentPaymentSettings(tournament_id=tournament.id, pix_key='sentinel@example.test'))
    session.commit()
    now = datetime.now(UTC)
    today = now.astimezone(timezone(timedelta(hours=-3))).date()
    capacity_event = seed_tournament(session,
        name='E2E Capacity Safeguards', slug='e2e-capacity-safeguards',
        starts_at=now + timedelta(days=45), registration_opens_on=today - timedelta(days=5),
        registration_closes_on=today + timedelta(days=20), competitor_capacity=2,
        location='Capacity venue',
    )
    product = Product(name='Capacity entry', description='Synthetic entry')
    session.add_all([capacity_event, product])
    session.flush()
    option = seed_offering(session,tournament_id=capacity_event.id, product_id=product.id)
    price = Price(product_id=product.id, amount=Decimal('100.00'))
    session.add_all([option, price, TournamentPaymentSettings(tournament_id=capacity_event.id, pix_key='capacity-original@example.test')])
    session.commit()
    registrations = []
    for account in ('capacity-confirmed-a', 'capacity-confirmed-b', 'capacity-unpaid'):
        owner = User(id=accounts[account]['id'], email=accounts[account]['email'], app_metadata={'karlbruder_role': 'regular_user'})
        payload = RegistrationCreate(
            tournament_product_id=option.id, price_id=price.id,
            acceptance_language='pt', acceptance_token=calculate_registration_acceptance_digest(build_registration_acceptance_content(capacity_event, 'pt')),
            full_name=f'Fixture {account}', birth_date='2000-01-01', identity_document_type='passport',
            identity_document_number=f'E2E-{account}', email=owner.email, phone='+55 11 0000-0000',
            city='Fixture City', country='Brazil', hema_experience_description='3 years', previous_tournament_count=0,
            emergency_contact_name='Fixture Contact', emergency_contact_phone='+55 11 0000-0001',
            declares_truthful_information=True, declares_has_required_equipment=True, declares_physically_fit=True,
            accepts_rules=True, accepts_data_processing=True, acknowledges_inherent_risks=True, accepts_cancellation_policy=True,
        )
        registration = create_tournament_registration(session, capacity_event.id, owner, payload, '127.0.0.1')
        if account != 'capacity-unpaid':
            allocate_discipline_entry_seats(session, registration)
            session.commit()
        registrations.append(registration.registration_number)
    return {'sentinel_tournament_id': tournament.id, 'capacity_tournament_id': capacity_event.id,
            'confirmed_registration_numbers': registrations[:2], 'unpaid_registration_number': registrations[2]}
