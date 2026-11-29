"""Check metadata assembly and failure isolation before browser journeys run."""

import contextlib
import io
import unittest
from unittest.mock import Mock, patch

from seeds import seeder


class SeederTests(unittest.TestCase):
    def test_features_run_in_order_with_shared_accounts_and_preserved_metadata_shape(self):
        calls = []
        session, accounts = object(), {'staff': {'id': 'synthetic-staff'}}

        def tournaments(actual_session, actual_accounts):
            calls.append('tournaments')
            self.assertIs(actual_session, session)
            self.assertIs(actual_accounts, accounts)
            return {'staff_id': 'synthetic-staff', 'payment_tournament_id': 1}

        def cancellation(actual_session, actual_accounts):
            calls.append('cancellation')
            self.assertIs(actual_session, session)
            self.assertIs(actual_accounts, accounts)
            return {'owner': {'tournamentId': 2, 'registrationNumber': 'synthetic-number'}}

        with patch.object(seeder, 'FEATURE_SEEDS', ((None, tournaments), ('cancellationRefunds', cancellation))):
            metadata = seeder.seed_features(session, accounts)
        self.assertEqual(calls, ['tournaments', 'cancellation'])
        self.assertEqual(metadata, {
            'staff_id': 'synthetic-staff', 'payment_tournament_id': 1,
            'cancellationRefunds': {'owner': {'tournamentId': 2, 'registrationNumber': 'synthetic-number'}},
        })

    def test_failed_feature_preserves_cause_stops_later_seeds_and_emits_no_metadata(self):
        cause = ValueError('synthetic seed failure')
        later = Mock()

        def failing(session, accounts):
            raise cause

        output = io.StringIO()
        with patch.object(seeder, 'FEATURE_SEEDS', (('broken', failing), ('later', later))):
            with contextlib.redirect_stdout(output), self.assertRaisesRegex(RuntimeError, 'E2E feature seed failed: failing') as raised:
                seeder.seed_features(object(), {})
        self.assertIs(raised.exception.__cause__, cause)
        later.assert_not_called()
        self.assertEqual(output.getvalue(), '')

    def test_duplicate_metadata_key_fails_instead_of_overwriting_an_existing_fixture(self):
        def tournaments(session, accounts):
            return {'authorization': 'existing-fixture'}

        def authorization(session, accounts):
            return {'owner_tournament_id': 2}

        with patch.object(seeder, 'FEATURE_SEEDS', ((None, tournaments), ('authorization', authorization))):
            with self.assertRaisesRegex(RuntimeError, 'authorization') as raised:
                seeder.seed_features(object(), {})
        self.assertIsInstance(raised.exception.__cause__, ValueError)
        self.assertIn('authorization', str(raised.exception.__cause__))


if __name__ == '__main__':
    unittest.main()
