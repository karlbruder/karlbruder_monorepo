"""Create a dedicated account for password change and recovery boundaries."""

import httpx
from sqlalchemy.orm import Session

from config import settings


def seed_password_recovery(session: Session, accounts: dict) -> dict:
    email = 'password-recovery@example.test'
    password = 'E2e-password-recovery-original-2026!'
    with httpx.Client(base_url=settings.issuer, timeout=10, trust_env=True) as auth:
        response = auth.post('admin/users', headers={'Authorization': f'Bearer {settings.SUPABASE_SERVICE_ROLE_KEY}'}, json={
            'email': email, 'password': password, 'email_confirm': True,
            'app_metadata': {'karlbruder_role': 'regular_user'},
        })
        response.raise_for_status()
        account_id = response.json()['id']
    return {'id': account_id, 'email': email, 'password': password}
