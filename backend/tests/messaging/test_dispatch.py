"""Confirmed tournament announcements preserve independent delivery outcomes."""

from uuid import uuid4

import pytest
from sqlalchemy import select

from app.core.mail import MailDeliveryError
from app.main import karlbruder_app
from app.messaging.models import Message, MessageRecipient
from tests.tournaments.test_payment_proof_reviews import _pending
from tests.tournaments.test_tournament_registrations import _headers, setup as registration_setup


class Accounts:
    def read_email(self, user_id):
        return f"{user_id}@example.test"


class Sender:
    def __init__(self, fail=False):
        self.calls = []
        self.fail = fail

    def send(self, **kwargs):
        self.calls.append(kwargs)
        if self.fail:
            raise MailDeliveryError("rejected")


@pytest.fixture(name="setup")
def messaging_setup(monkeypatch, db_session):
    yield from registration_setup.__wrapped__(monkeypatch, db_session)


@pytest.mark.parametrize("fail, outcome", [(False, "accepted"), (True, "failed")])
def test_confirmation_records_outcome_and_does_not_resend(setup, fail, outcome):
    registration, _ = _pending(setup)
    client, key, session, _ = setup
    karlbruder_app.state.account_email_reader = Accounts()
    sender = Sender(fail)
    karlbruder_app.state.mail_sender = sender
    admin = _headers(key, user_id=uuid4(), role="admin")
    base = f"/api/staff/tournaments/{registration.tournament_id}/messaging"
    payload = {"subject": "Aviso <importante>", "recipient_ids": [registration.id],
               "paragraphs": [{"runs": [{"text": "Olá <atleta>", "italic": True}]}]}
    preview = client.post(f"{base}/preview", headers=admin, json=payload).json()
    confirmed = client.post(f"{base}/confirm", headers=admin, json={"token": preview["token"]})
    assert confirmed.status_code == 200, confirmed.text
    result = confirmed.json()
    assert result["recipients"][0]["outcome"] == outcome
    assert result["recipients"][0]["destination"] == f"{registration.user_id}@example.test"
    assert sender.calls[0]["recipient"] == f"{registration.user_id}@example.test"
    assert sender.calls[0]["body"] == "Olá <atleta>"
    assert sender.calls[0]["html_body"] == "<p><em>Olá &lt;atleta&gt;</em></p>"
    stored = session.scalar(select(Message))
    assert stored.body_text == "Olá &lt;atleta&gt;"
    assert stored.subject == "Aviso &lt;importante&gt;"
    assert session.scalar(select(MessageRecipient)).outcome == outcome
    again = client.post(f"{base}/confirm", headers=admin, json={"token": preview["token"]})
    assert again.status_code == 200
    assert again.json()["id"] == result["id"]
    assert len(sender.calls) == 1
    assert client.get(f"{base}/messages/{result['id']}", headers=admin).json()["subject"] == payload["subject"]
    assert client.get(f"{base}/messages", headers=_headers(key)).status_code == 403
    assert client.post(f"{base}/confirm", headers=_headers(key), json={"token": preview["token"]}).status_code == 403
    assert registration.registration_status == "awaiting_payment_confirmation"


def test_tampered_review_is_not_sent(setup):
    registration, _ = _pending(setup)
    client, key, _, _ = setup
    karlbruder_app.state.account_email_reader = Accounts()
    sender = Sender()
    karlbruder_app.state.mail_sender = sender
    admin = _headers(key, role="admin")
    base = f"/api/staff/tournaments/{registration.tournament_id}/messaging"
    payload = {"subject": "Aviso", "recipient_ids": [registration.id],
               "paragraphs": [{"runs": [{"text": "Olá"}]}]}
    token = client.post(f"{base}/preview", headers=admin, json=payload).json()["token"]
    response = client.post(f"{base}/confirm", headers=admin, json={"token": token + "x"})
    assert response.status_code == 409
    assert sender.calls == []
