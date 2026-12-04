"""Keep local account and tag fixtures aligned with the developer-edited guide."""

import json
import runpy
import unittest
from collections import defaultdict
from pathlib import Path
from unittest.mock import patch

import httpx

ROOT = Path(__file__).resolve().parents[1]
SEED = runpy.run_path(str(ROOT / 'scripts/local_seed_participants.py'))
GUIDE = (ROOT / 'docs/local-development.md').read_text()
TOURNAMENTS = {
    'Monomachia': 'monomachia-2027',
    'Flores': 'local-torneio-das-flores',
    'Inverno': 'local-liga-de-inverno',
    'Aberta Paulista': 'local-liga-aberta-paulista',
}
ROLES = {'Guild member': 'guild_member', 'Regular user': 'regular_user', 'Guild staff (admin)': 'admin'}


class LocalSeedGuideTests(unittest.TestCase):
    def test_account_names_roles_and_registrations_match_the_guide(self):
        expected_accounts = set()
        expected_journeys = defaultdict(set)
        for line in GUIDE.splitlines():
            if '@test.com`' not in line or not line.startswith('|'):
                continue
            email, name, role, registrations = [cell.strip().strip('`') for cell in line.strip('|').split('|')]
            alias = email.removesuffix('@test.com')
            expected_accounts.add((alias, name, ROLES[role]))
            for registration in registrations.split(', '):
                if registration == 'None':
                    continue
                event, _, option = registration.partition(' ')
                if event == 'Aberta':
                    event = registration
                slug = TOURNAMENTS[event]
                product = ('Passe da Realeza' if option == 'Royalty Pass' else f'Inscrição {option}') if event == 'Monomachia' else {
                    'Flores': 'Inscrição · Torneio das Flores',
                    'Inverno': 'Inscrição · Liga de Inverno',
                    'Aberta Paulista': 'Inscrição · Liga Aberta Paulista',
                }[event]
                expected_journeys[alias].add((slug, product))
        self.assertEqual(set(SEED['ACCOUNTS']), expected_accounts)
        actual_journeys = defaultdict(set)
        for alias, slug, product in SEED['JOURNEYS']:
            actual_journeys[alias].add((slug, product))
        self.assertEqual(actual_journeys, expected_journeys)
        self.assertEqual(len(SEED['JOURNEYS']), sum(map(len, actual_journeys.values())))

    def test_tag_selections_match_the_guide_and_reference_existing_journeys(self):
        section = GUIDE.split('| Account | Tournament | Tags |', 1)[1].split('\n\n', 1)[0]
        expected = {}
        for line in section.splitlines():
            if not line.startswith('|') or '---' in line:
                continue
            name, tournament, tags = [cell.strip() for cell in line.strip('|').split('|')]
            expected[(name.lower(), TOURNAMENTS[tournament])] = tuple(tags.split(', '))
        self.assertEqual(SEED['JOURNEY_TAGS'], expected)
        journeys = {(alias, slug) for alias, slug, _ in SEED['JOURNEYS']}
        self.assertLessEqual(expected.keys(), journeys)
        self.assertTrue(any(len(tags) > 1 for tags in expected.values()))
        self.assertTrue(journeys - expected.keys())


class LocalSeedAccountTests(unittest.TestCase):
    def run_seed(self, handler):
        client = httpx.Client(transport=httpx.MockTransport(handler), base_url='https://auth.example.test/')
        function = SEED['seed_accounts']
        with patch.dict(function.__globals__, {'ACCOUNTS': (('felipe', 'Felipe', 'guild_member'),)}):
            with patch.object(httpx, 'Client', return_value=client):
                return function()

    def test_existing_unmarked_account_is_reused_without_updates(self):
        existing = {'id': 'existing-user', 'email': 'FELIPE@test.com', 'app_metadata': {}}

        def handle(request):
            self.assertEqual(request.method, 'GET')
            return httpx.Response(200, json={'users': [existing]})

        self.assertEqual(self.run_seed(handle)['felipe'], existing)

    def test_missing_account_is_created_once_and_reused_on_rerun(self):
        users = []
        creations = []

        def handle(request):
            if request.method == 'GET':
                return httpx.Response(200, json={'users': users})
            self.assertEqual(request.method, 'POST')
            payload = json.loads(request.content)
            self.assertEqual(payload['password'], 'Test#1234!')
            self.assertIs(payload['email_confirm'], True)
            self.assertEqual(payload['app_metadata']['karlbruder_role'], 'guild_member')
            creations.append(payload)
            user = {**payload, 'id': 'created-user'}
            users.append(user)
            return httpx.Response(200, json=user)

        first = self.run_seed(handle)
        second = self.run_seed(handle)
        self.assertEqual(first, second)
        self.assertEqual(len(creations), 1)

    def test_account_on_later_page_is_reused(self):
        pages = []

        def handle(request):
            self.assertEqual(request.method, 'GET')
            page = int(request.url.params['page'])
            pages.append(page)
            users = ([{'email': f'other{i}@test.com'} for i in range(100)] if page == 1
                     else [{'id': 'existing-user', 'email': 'felipe@test.com'}])
            return httpx.Response(200, json={'users': users})

        self.assertEqual(self.run_seed(handle)['felipe']['id'], 'existing-user')
        self.assertEqual(pages, [1, 2])

    def test_duplicate_creation_race_reloads_and_reuses_account(self):
        users = []

        def handle(request):
            if request.method == 'GET':
                return httpx.Response(200, json={'users': users})
            self.assertEqual(request.method, 'POST')
            users.append({'id': 'concurrent-user', 'email': 'felipe@test.com'})
            return httpx.Response(422, json={'code': 422, 'error_code': 'email_exists'})

        self.assertEqual(self.run_seed(handle)['felipe']['id'], 'concurrent-user')

    def test_other_creation_errors_report_supabase_reason(self):
        def handle(request):
            if request.method == 'GET':
                return httpx.Response(200, json={'users': []})
            return httpx.Response(422, json={'error_code': 'weak_password', 'msg': 'Password is too weak'})

        with self.assertRaisesRegex(RuntimeError, 'felipe@test.com: HTTP 422, weak_password: Password is too weak'):
            self.run_seed(handle)


if __name__ == '__main__':
    unittest.main()
