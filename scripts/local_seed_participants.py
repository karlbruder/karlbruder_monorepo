"""Seed reusable hosted Auth accounts and believable local registration journeys."""

from decimal import Decimal
from urllib.parse import urlparse
from uuid import UUID

import boto3

import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.auth.models import User
from app.core.db import create_sync_engine
from app.core.files.models import StoredFile
from app.karlmart.catalog.models import Price, Product
from app.tournaments.models import Tournament, TournamentProduct, TournamentRegistration, TournamentTag, TournamentRegistrationDocument, PaymentProofReview, RegistrationUpgradeEvent
from app.tournaments.payments.schemas import PaymentReviewDecisionCreate
from app.tournaments.registrations.schemas import RegistrationCreate
from app.tournaments.payments.services.payment_proof_reviews import record_payment_review_decision
from app.tournaments.registrations.services.registration_cancellations import (
    cancel_tournament_registration,
)
from app.tournaments.registrations.services.registration_upgrades import (
    create_upgrade_request,
    execute_registration_upgrade,
)
from app.tournaments.registrations.services.registration_acceptances import (
    CHOICE_FIELDS,
    build_registration_acceptance_content,
    calculate_registration_acceptance_digest,
)
from app.tournaments.registrations.services.tournament_registrations import (
    create_tournament_registration,
)
from config import settings

PASSWORD = 'Test#1234!'
MARKER = 'karlbruder-local-development'
ACCOUNTS = (
    ('felipe', 'Felipe', 'guild_member'),
    ('victor', 'Victor', 'regular_user'),
    ('sabrina', 'Sabrina', 'guild_member'),
    ('chris', 'Chris', 'guild_member'),
    ('breno', 'Breno', 'regular_user'),
    ('ana', 'Ana', 'guild_member'),
    ('daniel', 'Daniel', 'regular_user'),
    ('julia', 'Julia', 'guild_member'),
    ('pedro', 'Pedro', 'regular_user'),
    ('luiza', 'Luiza', 'regular_user'),
    ('francesco', 'Francesco', 'admin'),
    ('matheus', 'Matheus', 'admin'),
    ('carlos', 'Carlos', 'admin'),
)
# The guide's account table owns roles and participation. Profiles only fill required form data.
PROFILES = {
    'felipe': dict(birth_date='1994-05-18', previous_tournament_count=3, handedness='right'),
    'victor': dict(birth_date='1990-09-22', previous_tournament_count=7, handedness='left'),
    'sabrina': dict(birth_date='1997-03-11', previous_tournament_count=2, handedness='right'),
    'chris': dict(birth_date='2002-08-06', previous_tournament_count=0, handedness='right'),
    'breno': dict(birth_date='1987-12-03', previous_tournament_count=12, handedness='ambidextrous'),
    'matheus': dict(birth_date='1992-02-14', previous_tournament_count=4, handedness='right'),
    'ana': dict(birth_date='2000-04-12', previous_tournament_count=0, handedness='left'),
    'daniel': dict(birth_date='1985-06-20', previous_tournament_count=8, handedness='right'),
    'julia': dict(birth_date='1998-10-05', previous_tournament_count=2, handedness='left'),
    'pedro': dict(birth_date='2001-07-09', previous_tournament_count=0, handedness='right'),
    'luiza': dict(birth_date='1996-11-16', previous_tournament_count=1, handedness='right'),
}
JOURNEYS = (
    ('felipe', 'monomachia-2027', 'Inscrição Plus'),
    ('victor', 'monomachia-2027', 'Inscrição Plus'),
    ('sabrina', 'monomachia-2027', 'Inscrição Plena'),
    ('chris', 'monomachia-2027', 'Passe da Realeza'),
    ('breno', 'monomachia-2027', 'Inscrição Plus'),
    ('felipe', 'local-torneio-das-flores', 'Inscrição · Torneio das Flores'),
    ('victor', 'local-torneio-das-flores', 'Inscrição · Torneio das Flores'),
    ('chris', 'local-torneio-das-flores', 'Inscrição · Torneio das Flores'),
    ('felipe', 'local-liga-de-inverno', 'Inscrição · Liga de Inverno'),
    ('sabrina', 'local-liga-de-inverno', 'Inscrição · Liga de Inverno'),
    ('victor', 'local-liga-aberta-paulista', 'Inscrição · Liga Aberta Paulista'),
    ('sabrina', 'local-liga-aberta-paulista', 'Inscrição · Liga Aberta Paulista'),
    ('chris', 'local-liga-aberta-paulista', 'Inscrição · Liga Aberta Paulista'),
    ('breno', 'local-liga-aberta-paulista', 'Inscrição · Liga Aberta Paulista'),
    ('matheus', 'local-torneio-das-flores', 'Inscrição · Torneio das Flores'),
    ('matheus', 'local-liga-de-inverno', 'Inscrição · Liga de Inverno'),
    ('ana', 'monomachia-2027', 'Inscrição Social'),
    ('ana', 'local-torneio-das-flores', 'Inscrição · Torneio das Flores'),
    ('ana', 'local-liga-de-inverno', 'Inscrição · Liga de Inverno'),
    ('ana', 'local-liga-aberta-paulista', 'Inscrição · Liga Aberta Paulista'),
    ('daniel', 'local-torneio-das-flores', 'Inscrição · Torneio das Flores'),
    ('daniel', 'local-liga-aberta-paulista', 'Inscrição · Liga Aberta Paulista'),
    ('julia', 'monomachia-2027', 'Inscrição Plena'),
    ('julia', 'local-liga-de-inverno', 'Inscrição · Liga de Inverno'),
    ('julia', 'local-liga-aberta-paulista', 'Inscrição · Liga Aberta Paulista'),
    ('pedro', 'local-liga-aberta-paulista', 'Inscrição · Liga Aberta Paulista'),
    ('luiza', 'local-torneio-das-flores', 'Inscrição · Torneio das Flores'),
    ('luiza', 'local-liga-aberta-paulista', 'Inscrição · Liga Aberta Paulista'),
)


JOURNEY_TAGS = {
    ('ana', 'monomachia-2027'): ('Mystai', 'Neophytoi', 'Amazones'),
    ('sabrina', 'monomachia-2027'): ('Amazones',),
    ('julia', 'monomachia-2027'): ('Amazones',),
    ('victor', 'local-liga-aberta-paulista'): ('35+', 'Canhotos'),
    ('sabrina', 'local-liga-aberta-paulista'): ('Em formação',),
    ('chris', 'local-liga-aberta-paulista'): ('Estreantes', 'Em formação'),
    ('breno', 'local-liga-aberta-paulista'): ('35+',),
    ('ana', 'local-liga-aberta-paulista'): ('Estreantes', 'Em formação', 'Canhotos'),
    ('daniel', 'local-liga-aberta-paulista'): ('35+',),
    ('julia', 'local-liga-aberta-paulista'): ('Em formação', 'Canhotos'),
    ('pedro', 'local-liga-aberta-paulista'): ('Estreantes', 'Em formação'),
}


SCENARIOS = {
    ('felipe', 'monomachia-2027'): 'confirmed',
    ('breno', 'monomachia-2027'): 'confirmed',
    ('matheus', 'local-torneio-das-flores'): 'confirmed',
    ('ana', 'local-torneio-das-flores'): 'confirmed',
    ('chris', 'monomachia-2027'): 'awaiting_payment_confirmation',
    ('julia', 'monomachia-2027'): 'awaiting_payment_confirmation',
    ('daniel', 'local-torneio-das-flores'): 'awaiting_payment_confirmation',
    ('luiza', 'local-torneio-das-flores'): 'cancelled',
    ('pedro', 'local-liga-aberta-paulista'): 'cancelled',
    ('victor', 'monomachia-2027'): 'paid_upgrade',
    ('sabrina', 'monomachia-2027'): 'complimentary_upgrade',
}
UPGRADE_SOURCES = {'victor': 'Inscrição Plena', 'sabrina': 'Inscrição Social'}


def _proof_pdf(amount: Decimal) -> bytes:
    content = (
        'BT /F1 18 Tf 40 150 Td (COMPROVANTE FICTICIO - AMBIENTE LOCAL) Tj '
        f'0 -35 Td (Valor: BRL {amount:.2f}) Tj '
        '0 -35 Td (Sem valor bancario. Nenhuma transferencia foi realizada.) Tj ET'
    ).encode('ascii')
    objects = [
        b'<< /Type /Catalog /Pages 2 0 R >>',
        b'<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        b'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 640 200] '
        b'/Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
        b'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
        f'<< /Length {len(content)} >>\nstream\n'.encode() + content + b'\nendstream',
    ]
    result = b'%PDF-1.4\n'
    offsets = [0]
    for number, body in enumerate(objects, 1):
        offsets.append(len(result))
        result += f'{number} 0 obj\n'.encode() + body + b'\nendobj\n'
    xref = len(result)
    result += f'xref\n0 {len(offsets)}\n0000000000 65535 f \n'.encode()
    result += b''.join(f'{offset:010d} 00000 n \n'.encode() for offset in offsets[1:])
    return result + f'trailer << /Size {len(offsets)} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n'.encode()


def _seed_proof(session, registration, storage, amount, *, additional=False):
    suffix = 'additional' if additional else 'initial'
    key = f'local-seed/proofs/{registration.registration_number}-{suffix}.pdf'
    proof = session.scalar(select(TournamentRegistrationDocument)
        .join(StoredFile, StoredFile.id == TournamentRegistrationDocument.file_id)
        .where(TournamentRegistrationDocument.registration_id == registration.id, StoredFile.storage_key == key))
    if proof is None:
        body = _proof_pdf(amount)
        storage.put_object(Bucket=settings.S3_BUCKET_NAME, Key=key, Body=body, ContentType='application/pdf')
        proof = TournamentRegistrationDocument(registration_id=registration.id, document_type='payment_proof',
            file=StoredFile(storage_key=key, original_file_name=f'comprovante-ficticio-{suffix}.pdf',
                            content_type='application/pdf', size_bytes=len(body)))
        session.add(proof)
        if not additional:
            registration.registration_status = 'awaiting_payment_confirmation'
        session.commit()
    return proof


def _approve_seed_proof(session, admin, registration, proof, amount):
    if session.scalar(select(PaymentProofReview.id).where(PaymentProofReview.document_id == proof.id)) is None:
        record_payment_review_decision(session, admin, registration.registration_number,
            PaymentReviewDecisionCreate(document_id=proof.id, decision='approved',
                amount_received=amount, requirements_checked=True),
            accounts=None, sender=None, application_base_url=None, from_address='')


def seed_scenario(session, registration, alias, slug, accounts, storage):
    scenario = SCENARIOS.get((alias, slug))
    if scenario is None or registration.registration_status == 'cancelled':
        return
    admin_account = accounts['francesco']
    admin = User(id=admin_account['id'], email=admin_account['email'], app_metadata=admin_account['app_metadata'])
    if scenario.endswith('upgrade') and registration.order_item.product_name != UPGRADE_SOURCES[alias]:
        return
    if session.scalar(select(PaymentProofReview.id)
        .join(TournamentRegistrationDocument, TournamentRegistrationDocument.id == PaymentProofReview.document_id)
        .where(TournamentRegistrationDocument.registration_id == registration.id, PaymentProofReview.decision == 'rejected')):
        return
    own_proofs = session.scalar(select(TournamentRegistrationDocument.id)
        .join(StoredFile, StoredFile.id == TournamentRegistrationDocument.file_id)
        .where(TournamentRegistrationDocument.registration_id == registration.id,
               StoredFile.storage_key.like('local-seed/proofs/%')))
    any_documents = session.scalar(select(TournamentRegistrationDocument.id)
        .where(TournamentRegistrationDocument.registration_id == registration.id))
    # Only initialize untouched entries or resume an interrupted synthetic scenario.
    if not own_proofs and (any_documents or registration.registration_status != 'awaiting_payment'):
        return
    if scenario == 'cancelled':
        cancel_tournament_registration(session, registration.tournament_id, registration.registration_number, admin)
        return
    if session.scalar(select(RegistrationUpgradeEvent.id).where(RegistrationUpgradeEvent.registration_id == registration.id)):
        return
    amount = registration.order_item.unit_amount
    proof = _seed_proof(session, registration, storage, amount)
    if scenario == 'awaiting_payment_confirmation':
        return
    _approve_seed_proof(session, admin, registration, proof, amount)
    if scenario not in ('paid_upgrade', 'complimentary_upgrade'):
        return
    target_name = next(product for key, event, product in JOURNEYS if key == alias and event == slug)
    target, price = session.execute(select(TournamentProduct, Price)
        .join(Product, Product.id == TournamentProduct.product_id)
        .join(Price, Price.product_id == Product.id)
        .where(TournamentProduct.tournament_id == registration.tournament_id, Product.name == target_name)
        .order_by(Price.id.desc()).limit(1)).one()
    request = None
    if scenario == 'paid_upgrade':
        owner = accounts[alias]
        request = create_upgrade_request(session, User(id=owner['id'], email=owner['email'], app_metadata=owner['app_metadata']),
            registration.tournament_id, registration.registration_number, target.id, 0)
        difference = price.amount - amount
        extra = _seed_proof(session, registration, storage, difference, additional=True)
        _approve_seed_proof(session, admin, registration, extra, difference)
    execute_registration_upgrade(session, admin, registration.tournament_id, registration.registration_number,
        target_id=target.id, expected_version=0, mode='paid' if request else 'complimentary',
        request_id=request.id if request else None, requirements_checked=True,
        expected_price_amount=price.amount, expected_received=amount if not request else price.amount)


def _load_auth_users(auth: httpx.Client) -> dict:
    existing = {}
    page = 1
    while True:
        response = auth.get('admin/users', params={'page': page, 'per_page': 100})
        response.raise_for_status()
        users = response.json()['users']
        existing.update({user['email'].lower(): user for user in users if user.get('email')})
        if len(users) < 100:
            return existing
        page += 1


def seed_accounts() -> dict:
    accounts = {}
    with httpx.Client(
        base_url=f'{settings.issuer.rstrip("/")}/', timeout=20,
        headers={'Authorization': f'Bearer {settings.SUPABASE_SERVICE_ROLE_KEY}',
                 'apikey': settings.SUPABASE_SERVICE_ROLE_KEY},
    ) as auth:
        existing = _load_auth_users(auth)
        for alias, name, role in ACCOUNTS:
            email = f'{alias}@test.com'
            user = existing.get(email)
            if user is None:
                response = auth.post('admin/users', json={
                    'email': email, 'password': PASSWORD, 'email_confirm': True,
                    'app_metadata': {'karlbruder_role': role, 'development_seed': MARKER},
                    'user_metadata': {'full_name': name},
                })
                if response.is_success:
                    user = response.json()
                else:
                    # A concurrent seed may create the email after the initial lookup.
                    try:
                        error = response.json()
                    except ValueError:
                        error = {}
                    code = error.get('error_code') or error.get('code')
                    if code in ('email_exists', 'user_already_exists'):
                        user = _load_auth_users(auth).get(email)
                    if user is None:
                        message = error.get('msg') or error.get('message') or 'No error details provided'
                        raise RuntimeError(
                            f'Supabase could not create {email}: HTTP {response.status_code}, '
                            f'{code or "unknown_error"}: {message}'
                        )
                existing[email] = user
            accounts[alias] = user
            print(f'Auth ready: {email}')
    return accounts


def seed_registrations(session: Session, accounts: dict, *, proof_storage=None) -> None:
    if proof_storage is None:
        if urlparse(settings.S3_ENDPOINT_URL or '').hostname not in ('ministack', 'localhost', '127.0.0.1'):
            raise RuntimeError('Synthetic payment proofs require local Ministack storage')
        proof_storage = boto3.client('s3', endpoint_url=settings.S3_ENDPOINT_URL, region_name='us-east-2')
    for alias, slug, product_name in JOURNEYS:
        account = accounts[alias]
        user = User(id=account['id'], email=account['email'], app_metadata=account['app_metadata'])
        tournament = session.scalar(select(Tournament).where(Tournament.slug == slug))
        if tournament is None:
            raise RuntimeError(f'Seed the local catalog first: {slug}')
        existing = session.scalar(select(TournamentRegistration).where(
            TournamentRegistration.tournament_id == tournament.id,
            TournamentRegistration.user_id == UUID(account['id']),
        ))
        if existing is not None:
            seed_scenario(session, existing, alias, slug, accounts, proof_storage)
            continue
        source_name = UPGRADE_SOURCES.get(alias, product_name) if SCENARIOS.get((alias, slug), '').endswith('upgrade') else product_name
        offering, price = session.execute(
            select(TournamentProduct, Price)
            .join(Product, Product.id == TournamentProduct.product_id)
            .join(Price, Price.product_id == Product.id)
            .where(TournamentProduct.tournament_id == tournament.id, Product.name == source_name)
            .order_by(Price.id.desc()).limit(1)
        ).one()
        tag_names = JOURNEY_TAGS.get((alias, slug), ())
        tags = {tag.name: tag.id for tag in session.scalars(select(TournamentTag).where(
            TournamentTag.tournament_id == tournament.id, TournamentTag.name.in_(tag_names),
        ))}
        missing = set(tag_names) - tags.keys()
        if missing:
            raise RuntimeError(f'Missing seed tags for {slug}: {sorted(missing)}')
        payload = RegistrationCreate(
            tournament_product_id=offering.id, price_id=price.id,
            acceptance_language='pt',
            acceptance_token=calculate_registration_acceptance_digest(
                build_registration_acceptance_content(tournament, 'pt')),
            full_name=next(name for key, name, _ in ACCOUNTS if key == alias), **PROFILES[alias],
            identity_document_type='passport', identity_document_number=f'LOCAL-{alias.upper()}',
            email=user.email, phone='+55 00 00000-0000', country='Brasil',
            city='São Paulo', state_or_province='SP',
            hema_experience_description='Dados fictícios de desenvolvimento',
            tag_ids=[tags[name] for name in tag_names],
            emergency_contact_name='Contato fictício de desenvolvimento',
            emergency_contact_phone='+55 00 00000-0001',
            **dict.fromkeys(CHOICE_FIELDS, True),
        )
        registration = create_tournament_registration(session, tournament.id, user, payload, '127.0.0.1')
        seed_scenario(session, registration, alias, slug, accounts, proof_storage)
        print(f'Registration ready: {user.email} / {slug} / {registration.registration_number} / {registration.registration_status}')


def main() -> None:
    if settings.DB_HOST.lower() != 'db' or settings.DB_NAME != 'postgres':
        raise RuntimeError('Refusing to seed outside local Compose postgres on host db')
    accounts = seed_accounts()
    engine = create_sync_engine(settings.get_database_url())
    try:
        with Session(engine) as session:
            seed_registrations(session, accounts)
    finally:
        engine.dispose()


if __name__ == '__main__':
    main()
