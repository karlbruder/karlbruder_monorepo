"""Seed isolated registrations for staff corrections and tag management."""

from datetime import UTC, datetime, timedelta, timezone
from decimal import Decimal

from app.tournaments.registrations.services.discipline_entries import allocate_discipline_entry_seats
from sqlalchemy.orm import Session
from seeds.disciplines import seed_tournament, seed_offering

from app.auth.models import User
from app.core.files import get_file_storage
from app.core.files.archiving import archive_file
from app.karlmart.catalog.models import Price, Product
from app.tournaments.models import (RegistrationTag, TournamentDocument, TournamentDocumentVersion,
                                    TournamentPaymentSettings, TournamentTag)
from app.tournaments.registrations.schemas import RegistrationCreate
from app.tournaments.registrations.services.registration_acceptances import (
    build_registration_acceptance_content,
    calculate_registration_acceptance_digest,
    load_current_policy_versions,
)
from app.tournaments.registrations.services.tournament_registrations import (
    create_tournament_registration,
)


def seed_staff_athlete_management(session: Session, accounts: dict) -> dict:
    now = datetime.now(UTC)
    today = now.astimezone(timezone(timedelta(hours=-3))).date()
    events = []
    for label in ('owner', 'unrelated'):
        event = seed_tournament(session,name=f'E2E Athlete Management {label}', slug=f'e2e-athlete-management-{label}',
            starts_at=now + timedelta(days=30), registration_opens_on=today - timedelta(days=1),
            registration_closes_on=today + timedelta(days=10), competitor_capacity=5, location='Fixture venue')
        product = Product(name=f'Athlete entry {label}', description='Synthetic entry')
        session.add_all([event, product])
        session.flush()
        option = seed_offering(session,tournament_id=event.id, product_id=product.id)
        price = Price(product_id=product.id, amount=Decimal('100.00'))
        session.add_all([option, price, TournamentPaymentSettings(tournament_id=event.id, pix_key='fixture@example.test')])
        session.flush()
        if label == 'owner':
            for purpose in ('rules', 'cancellation_policy'):
                archive = archive_file(get_file_storage(), body=b'%PDF-1.4\n% synthetic policy\n%%EOF\n',
                                       original_file_name=f'{purpose}.pdf', content_type='application/pdf')
                session.add(TournamentDocumentVersion(document=TournamentDocument(tournament_id=event.id, purpose=purpose, title=purpose), archive=archive))
        session.commit()
        account = accounts[f'athlete-management-{label}']
        user = User(id=account['id'], email=account['email'], app_metadata={'karlbruder_role': 'regular_user'})
        payload = RegistrationCreate(tournament_product_id=option.id, price_id=price.id, acceptance_language='pt',
            acceptance_token=calculate_registration_acceptance_digest(build_registration_acceptance_content(event, 'pt', load_current_policy_versions(session, [event.id])[event.id])),
            full_name=f'Fixture Athlete {label}', birth_date='2000-01-01', identity_document_type='passport',
            identity_document_number=f'E2E-ATHLETE-{label}', email=user.email, phone='+55 11 0000-0000',
            city='Fixture City', country='Brazil', hema_experience_description='3 years', previous_tournament_count=0,
            emergency_contact_name='Fixture Contact', emergency_contact_phone='+55 11 0000-0001',
            declares_truthful_information=True, declares_has_required_equipment=True, declares_physically_fit=True,
            accepts_rules=True, accepts_data_processing=True, acknowledges_inherent_risks=True, accepts_cancellation_policy=True)
        registration = create_tournament_registration(session, event.id, user, payload, '127.0.0.1')
        allocate_discipline_entry_seats(session, registration)
        session.commit()
        events.append((event, registration))
    event, registration = events[1]
    tag = TournamentTag(tournament_id=event.id, name='Sentinel tag', eligibility_description='Sentinel eligibility')
    session.add(tag)
    session.flush()
    session.add(RegistrationTag(tournament_id=event.id, registration_id=registration.id, tag_id=tag.id))
    session.commit()
    return {'tournament_id': events[0][0].id, 'registration_number': events[0][1].registration_number,
            'owner_id': accounts['athlete-management-owner']['id'], 'other_tournament_id': event.id,
            'other_registration_number': registration.registration_number, 'other_tag_id': tag.id}
