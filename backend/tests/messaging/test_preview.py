"""Staff review selects tournament recipients and safely renders content."""

from uuid import uuid4

import pytest

from app.main import karlbruder_app
from app.messaging.models import Message, MessageRecipient
from app.auth.models import User
from app.auth.account_email import AccountEmailReadError
from app.messaging.schemas import PreviewRequest
from app.messaging.services import preview
from tests.tournaments.test_payment_proof_reviews import _pending
from tests.tournaments.test_tournament_registrations import _headers, setup as registration_setup


class Accounts:
    def read_email(self, user_id):
        return f"{user_id}@example.test"

    def read_emails(self, user_ids):
        return {user_id: self.read_email(user_id) for user_id in user_ids}


def test_message_tables_do_not_depend_on_tournament_registration():
    for model in (Message, MessageRecipient):
        assert not {"tournament_id", "registration_id", "registration_number"} & set(model.__table__.columns.keys())
        assert all("tournament" not in fk.target_fullname for fk in model.__table__.foreign_keys)


def test_preview_accepts_recipient_accounts_without_tournament_context():
    actor = User(id=uuid4(), email="staff@example.test", app_metadata={"karlbruder_role": "admin"})
    recipient = uuid4()
    payload = PreviewRequest.model_validate({"subject": "Hello", "recipients": [{"user_id": str(recipient), "name": "Person"}],
                                            "paragraphs": [{"runs": [{"text": "Hello"}]}]})
    result = preview(actor, payload, Accounts(), "test-only-secret")
    assert result["recipients"][0]["email"] == f"{recipient}@example.test"


@pytest.fixture(name="setup")
def messaging_setup(monkeypatch, db_session):
    setup = registration_setup.__wrapped__(monkeypatch, db_session)
    resources = next(setup)
    monkeypatch.setattr(karlbruder_app.state, "account_email_reader", Accounts(), raising=False)
    yield resources
    next(setup, None)


def test_recipient_list_and_preview_require_staff_and_scope_selection(setup):
    registration, _ = _pending(setup)
    client, key, session, _ = setup
    base = "/api/staff/messaging"
    recipients_path = f"/api/staff/tournaments/{registration.tournament_id}/messaging-recipients"
    assert client.get(recipients_path).status_code == 401
    assert client.get(recipients_path, headers=_headers(key)).status_code == 403
    admin = _headers(key, role="admin")
    result = client.get(recipients_path, headers=admin)
    assert result.status_code == 200
    assert [item["user_id"] for item in result.json()] == [str(registration.user_id)]
    payload = {"subject": "Aviso", "recipients": [{"user_id": str(registration.user_id), "name": "Athlete"}],
               "paragraphs": [{"runs": [{"text": "<script>Olá</script>", "bold": True}]}]}
    response = client.post(f"{base}/preview", headers=admin, json=payload)
    assert response.status_code == 200, response.text
    review = response.json()
    assert review["sender"] == "fixture@example.test"
    assert review["count"] == 1
    assert review["html"] == "<p><strong>&lt;script&gt;Olá&lt;/script&gt;</strong></p>"
    assert review["text"] == "<script>Olá</script>"
    assert registration.registration_status == "awaiting_payment_confirmation"
    payload["recipients"] *= 2
    assert client.post(f"{base}/preview", headers=admin, json=payload).status_code == 422
    payload["recipients"] = []
    assert client.post(f"{base}/preview", headers=admin, json=payload).status_code == 422
    assert client.get("/api/staff/tournaments/999999/messaging-recipients", headers=admin).status_code == 404


def test_recipient_list_batches_account_lookups(setup, monkeypatch):
    client, key, _, _ = setup
    ids = [uuid4() for _ in range(50)]
    monkeypatch.setattr("app.tournaments.routers.staff.list_messaging_recipients", lambda *args: [
        {"user_id": str(user_id), "name": "Athlete"} for user_id in ids
    ])

    class BatchAccounts:
        def __init__(self):
            self.calls = []

        def read_emails(self, user_ids):
            self.calls.append(user_ids)
            return {user_id: f"{user_id}@example.test" for user_id in user_ids}

    accounts = BatchAccounts()
    monkeypatch.setattr(karlbruder_app.state, "account_email_reader", accounts)
    response = client.get("/api/staff/tournaments/1/messaging-recipients", headers=_headers(key, role="admin"))
    assert response.status_code == 200
    assert len(response.json()) == len(ids)
    assert accounts.calls == [ids]


def test_recipient_list_reports_account_database_failure(setup, monkeypatch):
    client, key, _, _ = setup
    monkeypatch.setattr("app.tournaments.routers.staff.list_messaging_recipients", lambda *args: [
        {"user_id": str(uuid4()), "name": "Athlete"}
    ])

    class UnavailableAccounts:
        def read_emails(self, user_ids):
            raise AccountEmailReadError("unavailable")

    monkeypatch.setattr(karlbruder_app.state, "account_email_reader", UnavailableAccounts())
    response = client.get("/api/staff/tournaments/1/messaging-recipients", headers=_headers(key, role="admin"))
    assert response.status_code == 503


def test_preview_batches_accounts_and_reports_missing_individuals():
    actor = User(id=uuid4(), email="staff@example.test", app_metadata={"karlbruder_role": "admin"})
    ids = [uuid4() for _ in range(50)]

    class BatchAccounts:
        def __init__(self):
            self.calls = []

        def read_emails(self, user_ids):
            self.calls.append(user_ids)
            return {user_id: f"{user_id}@example.test" for user_id in user_ids[:-1]}

    accounts = BatchAccounts()
    payload = PreviewRequest.model_validate({"subject": "Notice", "recipients": [
        {"user_id": str(user_id), "name": "Athlete"} for user_id in ids
    ], "paragraphs": [{"runs": [{"text": "Hello"}]}]})
    result = preview(actor, payload, accounts, "test-only-secret")
    assert accounts.calls == [ids]
    assert result["recipients"][0]["email"] == f"{ids[0]}@example.test"
    assert result["recipients"][-1]["email"] is None


def test_preview_reports_account_database_failure(setup, monkeypatch):
    client, key, _, _ = setup

    class UnavailableAccounts:
        def read_emails(self, user_ids):
            raise AccountEmailReadError("unavailable")

    monkeypatch.setattr(karlbruder_app.state, "account_email_reader", UnavailableAccounts())
    payload = {"subject": "Notice", "recipients": [{"user_id": str(uuid4()), "name": "Athlete"}],
               "paragraphs": [{"runs": [{"text": "Hello"}]}]}
    response = client.post("/api/staff/messaging/preview", headers=_headers(key, role="admin"), json=payload)
    assert response.status_code == 503
