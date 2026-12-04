"""Verify local registration scenarios against the disposable Compose database."""

import runpy
import unittest
from collections import Counter
from pathlib import Path
from uuid import uuid4

from alembic import command
from alembic.config import Config
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.karlmart.payments.models import Payment
from app.tournaments.models import PaymentProofReview, RegistrationUpgradeEvent, TournamentRegistrationDocument

ROOT = Path(__file__).resolve().parents[1]
SEED = runpy.run_path(str(ROOT / 'scripts/local_seed_participants.py'))


class MemoryProofStorage:
    def __init__(self):
        self.objects = {}
        self.uploads = 0

    def put_object(self, *, Bucket, Key, Body, ContentType):
        self.objects[Key] = Body
        self.uploads += 1


class LocalSeedLifecycleTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        command.upgrade(Config('alembic.ini'), 'head')
        cls.engine = SEED['create_sync_engine'](SEED['settings'].get_database_url())

    @classmethod
    def tearDownClass(cls):
        cls.engine.dispose()

    def setUp(self):
        self.connection = self.engine.connect()
        self.transaction = self.connection.begin()
        script = (ROOT / 'scripts/local_database.sh').read_text().split('seed_local_data() {', 1)[1]
        sql = script.split("<<'SQL'\n", 1)[1].split('\nSQL', 1)[0]
        sql = sql.removeprefix('BEGIN;').removesuffix('\nCOMMIT;')
        self.connection.exec_driver_sql(sql)
        self.session = Session(self.connection, join_transaction_mode='create_savepoint')
        self.accounts = {alias: {'id': str(uuid4()), 'email': f'{alias}@test.com',
            'app_metadata': {'karlbruder_role': role}, 'user_metadata': {'full_name': name}}
            for alias, name, role in SEED['ACCOUNTS']}
        self.storage = MemoryProofStorage()

    def tearDown(self):
        self.session.close()
        self.transaction.rollback()
        self.connection.close()

    def seed(self):
        SEED['seed_registrations'](self.session, self.accounts, proof_storage=self.storage)

    def count(self, model):
        return self.session.scalar(select(func.count()).select_from(model))

    def test_scenarios_have_consistent_statuses_payments_proofs_and_upgrade_history(self):
        self.seed()
        registration = SEED['TournamentRegistration']
        self.assertEqual(Counter(self.session.scalars(select(registration.registration_status))), {
            'awaiting_payment': 17, 'awaiting_payment_confirmation': 3, 'confirmed': 6, 'cancelled': 2})
        self.assertEqual(self.count(Payment), 7)
        self.assertEqual(self.count(PaymentProofReview), 7)
        self.assertEqual(self.count(TournamentRegistrationDocument), 10)
        self.assertEqual(self.count(RegistrationUpgradeEvent), 2)
        self.assertEqual(self.session.scalar(select(func.sum(Payment.amount_received))), 850)
        self.assertEqual(self.session.scalar(select(func.sum(RegistrationUpgradeEvent.discount_increment))), 50)
        events = list(self.session.scalars(select(RegistrationUpgradeEvent)))
        self.assertEqual({e.mode for e in events}, {'paid', 'complimentary'})
        self.assertEqual(len(self.storage.objects), 10)
        self.assertTrue(all(body.startswith(b'%PDF-1.4') for body in self.storage.objects.values()))
        for event in events:
            current = self.session.get(registration, event.registration_id)
            self.assertEqual(current.tournament_product_id, event.target_offering_id)
            self.assertEqual(current.registration_status, 'confirmed')
            self.assertEqual(current.order_item.product_name,
                             'Inscrição Plena' if event.mode == 'paid' else 'Inscrição Social')

    def test_reseeding_preserves_scenarios_and_participant_changes_without_duplicate_receipts(self):
        self.seed()
        registration = SEED['TournamentRegistration']
        changed = self.session.scalar(select(registration).where(registration.registration_status == 'awaiting_payment'))
        changed.registration_status = 'cancelled'
        self.session.commit()
        snapshot = [self.count(m) for m in (registration, Payment, PaymentProofReview, RegistrationUpgradeEvent)]
        self.seed()
        self.assertEqual([self.count(m) for m in (registration, Payment, PaymentProofReview, RegistrationUpgradeEvent)], snapshot)
        self.assertEqual(changed.registration_status, 'cancelled')
        self.assertEqual(self.storage.uploads, 10)


if __name__ == '__main__':
    unittest.main()
