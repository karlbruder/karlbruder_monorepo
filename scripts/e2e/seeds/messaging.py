"""Seed a tournament with confirmed and unpaid message recipients."""

from datetime import UTC, datetime, timedelta, timezone
from decimal import Decimal

from app.tournaments.registrations.services.discipline_entries import allocate_discipline_entry_seats
from sqlalchemy.orm import Session
from seeds.disciplines import seed_tournament, seed_offering

from app.auth.models import User
from app.core.files import get_file_storage
from app.core.files.archiving import archive_file
from app.karlmart.catalog.models import Price, Product
from app.tournaments.models import TournamentDocument, TournamentDocumentVersion, TournamentPaymentSettings
from app.tournaments.registrations.schemas import RegistrationCreate
from app.tournaments.registrations.services.registration_acceptances import (
    build_registration_acceptance_content,
    calculate_registration_acceptance_digest,
    load_current_policy_versions,
)
from app.tournaments.registrations.services.tournament_registrations import (
    create_tournament_registration,
)


def seed_messaging(session: Session, accounts: dict) -> dict:
    now = datetime.now(UTC)
    today = now.astimezone(timezone(timedelta(hours=-3))).date()
    event = seed_tournament(session,name='E2E Messaging', slug='e2e-messaging', starts_at=now + timedelta(days=30),
                       registration_opens_on=today - timedelta(days=1), registration_closes_on=today + timedelta(days=10))
    product = Product(name='Messaging entry', description='Synthetic entry')
    session.add_all([event, product]); session.flush()
    offering = seed_offering(session,tournament_id=event.id, product_id=product.id)
    price = Price(product_id=product.id, amount=Decimal('100.00'))
    session.add_all([offering, price, TournamentPaymentSettings(tournament_id=event.id, pix_key='fixture@example.test')]); session.flush()
    for purpose in ('rules', 'cancellation_policy'):
        archive = archive_file(get_file_storage(), body=b'%PDF-1.4\n% synthetic policy\n%%EOF\n',
                               original_file_name=f'{purpose}.pdf', content_type='application/pdf')
        session.add(TournamentDocumentVersion(document=TournamentDocument(tournament_id=event.id, purpose=purpose, title=purpose), archive=archive))
    session.commit()
    for label in ('confirmed', 'unpaid'):
        account = accounts[f'messaging-{label}']
        actor = User(id=account['id'], email=account['email'], app_metadata={'karlbruder_role': 'regular_user'})
        payload = RegistrationCreate(tournament_product_id=offering.id, price_id=price.id, acceptance_language='pt',
            acceptance_token=calculate_registration_acceptance_digest(build_registration_acceptance_content(event, 'pt', load_current_policy_versions(session, [event.id])[event.id])),
            full_name=f'Messaging {label}', birth_date='2000-01-01', identity_document_type='passport',
            identity_document_number=f'E2E-MSG-{label}', email=actor.email, phone='+55 11 0000-0000',
            city='Fixture City', country='Brazil', hema_experience_description='3 years', previous_tournament_count=0,
            emergency_contact_name='Fixture Contact', emergency_contact_phone='+55 11 0000-0001',
            declares_truthful_information=True, declares_has_required_equipment=True, declares_physically_fit=True,
            accepts_rules=True, accepts_data_processing=True, acknowledges_inherent_risks=True, accepts_cancellation_policy=True)
        registration = create_tournament_registration(session, event.id, actor, payload, '127.0.0.1')
        if label == 'confirmed':
            allocate_discipline_entry_seats(session, registration)
        session.commit()
    return {'tournament_id': event.id}
