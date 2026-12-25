"""Create participant and staff accounts for registration, payment, and waitlist journeys."""

import httpx

from config import settings

PASSWORD = 'E2e-fixture-password-2026!'


def seed_accounts() -> dict:
    accounts = {}
    with httpx.Client(base_url=settings.issuer, timeout=10, trust_env=True) as auth:
        for name, role in [
            ('authorization-owner', 'regular_user'), ('authorization-other', 'regular_user'),
            ('authorization-member', 'guild_member'), ('authorization-admin', 'admin'),
            ('participant', 'regular_user'), ('owner', 'regular_user'),
            ('waitlist-a', 'regular_user'), ('waitlist-b', 'regular_user'),
            ('waitlist-c', 'regular_user'), ('refund-a', 'regular_user'),
            ('refund-b', 'regular_user'), ('staff', 'admin'),
            ('minor-owner', 'regular_user'), ('minor-staff', 'admin'),
            ('minor-unrelated', 'regular_user'),
            ('document-staff', 'admin'), ('document-owner-a', 'regular_user'),
            ('document-owner-b', 'regular_user'),
            ('administration-staff', 'admin'),
            ('athlete-management-staff', 'admin'), ('athlete-management-owner', 'regular_user'),
            ('athlete-management-unrelated', 'regular_user'),
            ('capacity-confirmed-a', 'regular_user'), ('capacity-confirmed-b', 'regular_user'),
            ('capacity-unpaid', 'regular_user'), ('capacity-applicant', 'regular_user'), ('offering-staff', 'admin'), ('offering-a', 'regular_user'),
            ('offering-b', 'regular_user'), ('offering-c', 'regular_user'),
            ('offering-d', 'regular_user'), ('offering-e', 'regular_user'),
            ('catalog-staff', 'admin'), ('catalog-participant-a', 'regular_user'),
            ('catalog-participant-b', 'regular_user'),
            ('messaging-confirmed', 'regular_user'), ('messaging-unpaid', 'regular_user'),
            ('messaging-staff', 'admin'), ('messaging-owned', 'regular_user'),
            ('resubmission-owner', 'regular_user'), ('resubmission-staff', 'admin'),
            ('cancellation-owner', 'regular_user'), ('cancellation-staff-owner', 'regular_user'),
            ('cancellation-admin', 'admin'),
            ('staff-role-manager', 'admin'), ('staff-role-target', 'regular_user'),
            ('tag-tie-a', 'regular_user'), ('tag-tie-b', 'regular_user'),
            ('tag-tie-c', 'regular_user'), ('tag-tie-d', 'regular_user'),
        ]:
            email = f'{name}@karlbruder.com' if name == 'messaging-owned' else f'{name}@example.test'
            metadata = {'karlbruder_role': role}
            if name == 'staff-role-target':
                metadata['staff_role_marker'] = 'preserve-me'
            response = auth.post('admin/users', headers={'Authorization': f'Bearer {settings.SUPABASE_SERVICE_ROLE_KEY}'}, json={
                'email': email, 'password': PASSWORD, 'email_confirm': True,
                'app_metadata': metadata,
            })
            response.raise_for_status()
            account = response.json()
            token_response = auth.post('token?grant_type=password', json={'email': email, 'password': PASSWORD})
            token_response.raise_for_status()
            token = token_response.json()['access_token']
            me = httpx.get('http://localhost:8000/api/users/me', headers={'Authorization': f'Bearer {token}'}, timeout=10, trust_env=False)
            me.raise_for_status()
            assert me.json()['id'] == account['id']
            assert me.json()['app_metadata']['karlbruder_role'] == role
            if name == 'staff-role-target':
                assert account['app_metadata']['staff_role_marker'] == 'preserve-me'
                assert me.json()['app_metadata']['staff_role_marker'] == 'preserve-me'
            accounts[name] = account
    return accounts
