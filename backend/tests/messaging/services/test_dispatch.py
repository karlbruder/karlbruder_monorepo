"""Confirmed tournament announcements preserve independent delivery outcomes."""

from uuid import uuid4

import pytest
from sqlalchemy import select

from app.core.mail import MailDeliveryError
from app.main import karlbruder_app
from app.messaging.models import Message, MessageRecipient
from tests.tournaments.payments.services.test_payment_proof_reviews import _pending
from tests.tournaments.registrations.services.test_tournament_registrations import _headers, setup as registration_setup


class Accounts:
    def read_email(self, user_id):
        return f"{user_id}@example.test"

    def read_emails(self, user_ids):
        return {user_id: self.read_email(user_id) for user_id in user_ids}

    def is_email_owned_by_another_user(self, email, user_id):
        return False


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
    base = "/api/staff/messaging"
    payload = {"subject": "Aviso <importante>", "recipients": [{"user_id": str(registration.user_id), "name": "Athlete"}],
               "paragraphs": [{"runs": [{"text": "Olá <atleta>", "italic": True}]}]}
    preview = client.post(f"{base}/preview", headers=admin, json=payload).json()
    confirmed = client.post(f"{base}/messages", headers=admin, json={"token": preview["token"]})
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
    again = client.post(f"{base}/messages", headers=admin, json={"token": preview["token"]})
    assert again.status_code == 200
    assert again.json()["id"] == result["id"]
    assert len(sender.calls) == 1
    assert client.get(f"{base}/messages/{result['id']}", headers=admin).json()["subject"] == payload["subject"]
    assert client.get(f"{base}/messages", headers=_headers(key)).status_code == 403
    assert client.post(f"{base}/messages", headers=_headers(key), json={"token": preview["token"]}).status_code == 403
    assert registration.registration_status == "awaiting_payment_confirmation"


def test_tampered_review_is_not_sent(setup):
    registration, _ = _pending(setup)
    client, key, _, _ = setup
    karlbruder_app.state.account_email_reader = Accounts()
    sender = Sender()
    karlbruder_app.state.mail_sender = sender
    admin = _headers(key, role="admin")
    base = "/api/staff/messaging"
    payload = {"subject": "Aviso", "recipients": [{"user_id": str(registration.user_id), "name": "Athlete"}],
               "paragraphs": [{"runs": [{"text": "Olá"}]}]}
    token = client.post(f"{base}/preview", headers=admin, json=payload).json()["token"]
    response = client.post(f"{base}/messages", headers=admin, json={"token": token + "x"})
    assert response.status_code == 409
    assert sender.calls == []


def test_selected_guild_sender_is_used_and_preserved_in_history(setup):
    client, key, session, _ = setup
    karlbruder_app.state.account_email_reader = Accounts()
    sender = Sender()
    karlbruder_app.state.mail_sender = sender
    admin = _headers(key, role="admin", email="staff@gmail.test")
    payload = {"sender": "support@karlbruder.com", "subject": "Aviso",
               "recipients": [{"user_id": str(uuid4()), "name": "Athlete"}],
               "paragraphs": [{"runs": [{"text": "Olá"}]}]}
    review = client.post("/api/staff/messaging/preview", headers=admin, json=payload)
    assert review.status_code == 200, review.text
    assert review.json()["sender"] == "support@karlbruder.com"
    response = client.post("/api/staff/messaging/messages", headers=admin, json={"token": review.json()["token"]})
    assert response.status_code == 200, response.text
    assert sender.calls[0]["from_address"] == "support@karlbruder.com"
    assert response.json()["sender"] == "support@karlbruder.com"
    assert session.scalar(select(Message)).sender == "support@karlbruder.com"


def test_confirmation_rechecks_sender_account_ownership_before_sending(setup):
    client, key, session, _ = setup

    class ChangingAccounts(Accounts):
        owned = False

        def is_email_owned_by_another_user(self, email, user_id):
            return self.owned

    accounts = ChangingAccounts()
    karlbruder_app.state.account_email_reader = accounts
    sender = Sender()
    karlbruder_app.state.mail_sender = sender
    admin = _headers(key, role="admin", email="staff@gmail.test")
    payload = {"sender": "support@karlbruder.com", "subject": "Aviso",
               "recipients": [{"user_id": str(uuid4()), "name": "Athlete"}],
               "paragraphs": [{"runs": [{"text": "Olá"}]}]}
    review = client.post("/api/staff/messaging/preview", headers=admin, json=payload)
    assert review.status_code == 200
    accounts.owned = True
    response = client.post("/api/staff/messaging/messages", headers=admin, json={"token": review.json()["token"]})
    assert response.status_code == 409
    assert sender.calls == []
    assert session.scalar(select(Message)) is None


def test_confirmation_rejects_stale_sender_after_account_email_changes(setup):
    client, key, session, _ = setup

    class ChangingAccounts(Accounts):
        current = "old@karlbruder.com"

        def read_email(self, user_id):
            return self.current

    accounts = ChangingAccounts()
    karlbruder_app.state.account_email_reader = accounts
    sender = Sender()
    karlbruder_app.state.mail_sender = sender
    admin = _headers(key, role="admin", email="old@karlbruder.com")
    payload = {"sender": "old@karlbruder.com", "subject": "Notice",
               "recipients": [{"user_id": str(uuid4()), "name": "Athlete"}],
               "paragraphs": [{"runs": [{"text": "Hello"}]}]}
    review = client.post("/api/staff/messaging/preview", headers=admin, json=payload)
    assert review.status_code == 200
    accounts.current = "new@karlbruder.com"
    response = client.post("/api/staff/messaging/messages", headers=admin, json={"token": review.json()["token"]})
    assert response.status_code == 409
    assert sender.calls == []
    assert session.scalar(select(Message)) is None


def test_lookup_outage_retries_only_recipients_without_a_delivery_attempt(setup):
    from app.auth.exceptions import AccountEmailReadError

    client, key, _, _ = setup
    ids = [uuid4(), uuid4()]

    class OutageAccounts(Accounts):
        fail = False

        def read_emails(self, user_ids):
            if self.fail and user_ids == [ids[1]]:
                raise AccountEmailReadError("unavailable")
            return super().read_emails(user_ids)

    accounts = OutageAccounts()
    karlbruder_app.state.account_email_reader = accounts
    sender = Sender()
    karlbruder_app.state.mail_sender = sender
    admin = _headers(key, role="admin")
    payload = {"subject": "Notice", "recipients": [{"user_id": str(i), "name": "Athlete"} for i in ids],
               "paragraphs": [{"runs": [{"text": "Hello"}]}]}
    review = client.post("/api/staff/messaging/preview", headers=admin, json=payload)
    assert review.status_code == 200
    accounts.fail = True
    assert client.post("/api/staff/messaging/messages", headers=admin, json={"token": review.json()["token"]}).status_code == 503
    assert [call["recipient"] for call in sender.calls] == [f"{ids[0]}@example.test"]
    accounts.fail = False
    response = client.post("/api/staff/messaging/messages", headers=admin, json={"token": review.json()["token"]})
    assert response.status_code == 200
    assert [row["outcome"] for row in response.json()["recipients"]] == ["accepted", "accepted"]
    assert [call["recipient"] for call in sender.calls] == [f"{i}@example.test" for i in ids]


def test_confirmation_fails_closed_if_sender_ownership_lookup_is_unavailable(setup):
    from app.auth.exceptions import AccountEmailReadError

    client, key, session, _ = setup

    class UnavailableAccounts(Accounts):
        unavailable = False

        def is_email_owned_by_another_user(self, email, user_id):
            if self.unavailable:
                raise AccountEmailReadError("unavailable")
            return False

    accounts = UnavailableAccounts()
    karlbruder_app.state.account_email_reader = accounts
    sender = Sender()
    karlbruder_app.state.mail_sender = sender
    admin = _headers(key, role="admin", email="staff@gmail.test")
    payload = {"sender": "support@karlbruder.com", "subject": "Aviso",
               "recipients": [{"user_id": str(uuid4()), "name": "Athlete"}],
               "paragraphs": [{"runs": [{"text": "Olá"}]}]}
    review = client.post("/api/staff/messaging/preview", headers=admin, json=payload)
    assert review.status_code == 200
    accounts.unavailable = True
    response = client.post("/api/staff/messaging/messages", headers=admin, json={"token": review.json()["token"]})
    assert response.status_code == 503
    assert sender.calls == []
    assert session.scalar(select(Message)) is None


def test_one_failed_recipient_does_not_stop_later_recipients(setup):
    client, key, session, _ = setup
    karlbruder_app.state.account_email_reader = Accounts()

    class FirstFailure(Sender):
        def send(self, **kwargs):
            self.calls.append(kwargs)
            if len(self.calls) == 1:
                raise MailDeliveryError("rejected")

    sender = FirstFailure()
    karlbruder_app.state.mail_sender = sender
    admin = _headers(key, role="admin")
    ids = [uuid4(), uuid4()]
    payload = {"subject": "Aviso", "recipients": [{"user_id": str(id), "name": str(id)} for id in ids],
               "paragraphs": [{"runs": [{"text": "Olá"}]}]}
    review = client.post('/api/staff/messaging/preview', headers=admin, json=payload).json()
    response = client.post('/api/staff/messaging/messages', headers=admin, json={"token": review["token"]})
    assert response.status_code == 200
    assert [item['outcome'] for item in response.json()['recipients']] == ['failed', 'accepted']
    assert [call['recipient'] for call in sender.calls] == [f'{id}@example.test' for id in ids]
    assert session.scalar(select(Message)).id == response.json()['id']


def test_concurrent_confirmation_does_not_send_twice(migrated_database):
    from concurrent.futures import ThreadPoolExecutor
    from threading import Event

    from sqlalchemy import delete
    from sqlalchemy.orm import Session

    from app.auth.models import User
    from app.messaging.services.dispatch import send_previewed_message
    from app.messaging.schemas import PreviewRequest
    from app.messaging.services.messages import create_message_preview

    actor = User(id=uuid4(), email='staff@example.test', app_metadata={'karlbruder_role': 'admin'})
    payload = PreviewRequest.model_validate({'subject': 'Race', 'recipients': [{'user_id': str(uuid4()), 'name': 'Person'}],
                                            'paragraphs': [{'runs': [{'text': 'Hello'}]}]})
    token = create_message_preview(actor, payload, Accounts(), 'test-secret', 'no-reply@karlbruder.com')['token']
    entered, release = Event(), Event()

    class BlockingSender(Sender):
        def send(self, **kwargs):
            self.calls.append(kwargs)
            entered.set()
            assert release.wait(timeout=10)

    sender = BlockingSender()
    def execute():
        with Session(migrated_database, expire_on_commit=False) as session:
            return send_previewed_message(session, actor, token, 'test-secret', Accounts(), sender)

    message_id = None
    try:
        with ThreadPoolExecutor(max_workers=2) as pool:
            first = pool.submit(execute)
            assert entered.wait(timeout=10)
            second = pool.submit(execute).result(timeout=10)
            message_id = second['id']
            release.set()
            assert first.result(timeout=10)['id'] == message_id
        assert len(sender.calls) == 1
    finally:
        release.set()
        if message_id is not None:
            with migrated_database.begin() as connection:
                connection.execute(delete(MessageRecipient).where(MessageRecipient.message_id == message_id))
                connection.execute(delete(Message).where(Message.id == message_id))


def test_concurrent_confirmation_does_not_claim_recipient_during_lookup(migrated_database):
    from concurrent.futures import ThreadPoolExecutor
    from threading import Event
    from sqlalchemy import delete
    from sqlalchemy.orm import Session
    from app.auth.exceptions import AccountEmailReadError
    from app.auth.models import User
    from app.messaging.services.dispatch import send_previewed_message
    from app.messaging.schemas import PreviewRequest
    from app.messaging.services.messages import create_message_preview

    actor = User(id=uuid4(), email="staff@example.test", app_metadata={"karlbruder_role": "admin"})
    recipient = uuid4()
    payload = PreviewRequest.model_validate({"subject": "Notice", "recipients": [{"user_id": str(recipient), "name": "Person"}],
                                             "paragraphs": [{"runs": [{"text": "Hello"}]}]})
    entered, release = Event(), Event()

    class BlockingAccounts(Accounts):
        block = False

        def read_emails(self, user_ids):
            if self.block:
                entered.set()
                assert release.wait(timeout=10)
            return super().read_emails(user_ids)

    accounts, sender = BlockingAccounts(), Sender()
    token = create_message_preview(actor, payload, accounts, "test-secret", "no-reply@karlbruder.com")["token"]
    accounts.block = True

    def execute():
        with Session(migrated_database, expire_on_commit=False) as session:
            return send_previewed_message(session, actor, token, "test-secret", accounts, sender)

    message_id = None
    try:
        with ThreadPoolExecutor(max_workers=2) as pool:
            first = pool.submit(execute)
            assert entered.wait(timeout=10)
            with pytest.raises(AccountEmailReadError):
                pool.submit(execute).result(timeout=10)
            release.set()
            message_id = first.result(timeout=10)["id"]
        assert len(sender.calls) == 1
    finally:
        release.set()
        if message_id is not None:
            with migrated_database.begin() as connection:
                connection.execute(delete(MessageRecipient).where(MessageRecipient.message_id == message_id))
                connection.execute(delete(Message).where(Message.id == message_id))
