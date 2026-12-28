"""Staff review selects tournament recipients and safely renders content."""

from uuid import uuid4

import pytest

from app.main import karlbruder_app
from app.messaging.models import Message, MessageRecipient
from app.auth.models import User
from app.auth.exceptions import AccountEmailReadError
from app.messaging.schemas import PreviewRequest
from app.messaging.services.messages import derive_default_sender_address, create_message_preview, validate_message_sender
from tests.tournaments.payments.services.test_payment_proof_reviews import _pending
from tests.tournaments.registrations.services.test_tournament_registrations import _headers, setup as registration_setup


class Accounts:
    def read_email(self, user_id):
        return f"{user_id}@example.test"

    def read_emails(self, user_ids):
        return {user_id: self.read_email(user_id) for user_id in user_ids}

    def is_email_owned_by_another_user(self, email, user_id):
        return False


@pytest.mark.parametrize(("email", "expected"), [
    ("staff@karlbruder.com", "staff@karlbruder.com"),
    ("staff@KARLBRUDER.COM", "staff@KARLBRUDER.COM"),
    ("staff@gmail.com", "noreply@karlbruder.com"),
    ("staff@karlbruder.com.evil.test", "noreply@karlbruder.com"),
    (None, "noreply@karlbruder.com"),
])
def test_default_sender_uses_guild_account_or_configured_smtp_address(email, expected):
    actor = User(id=uuid4(), email=email)
    assert derive_default_sender_address(actor, "Support <noreply@karlbruder.com>") == expected


def test_sender_allows_signed_in_email_and_unregistered_guild_address():
    actor = User(id=uuid4(), email="staff@gmail.test", app_metadata={"karlbruder_role": "admin"})
    class CurrentAccounts(Accounts):
        def read_email(self, user_id):
            return "staff@gmail.test"

    assert validate_message_sender(actor, "STAFF@gmail.test", CurrentAccounts()) == "STAFF@gmail.test"
    assert validate_message_sender(actor, "support@KARLBRUDER.COM", CurrentAccounts()) == "support@KARLBRUDER.COM"


@pytest.mark.parametrize("address", ["user@karlbruder.com.br", "user@other.test", "user@karlbruder.com.evil.test", "user@karlbruder.com\nBcc:other@example.test"])
def test_sender_rejects_invalid_or_other_domains(address):
    actor = User(id=uuid4(), email="staff@gmail.test")
    with pytest.raises(ValueError):
        validate_message_sender(actor, address, Accounts())


def test_sender_rejects_guild_address_owned_by_another_account():
    actor = User(id=uuid4(), email="staff@gmail.test")

    class OwnedAccounts(Accounts):
        def is_email_owned_by_another_user(self, email, user_id):
            assert email == "other@karlbruder.com"
            assert user_id == actor.id
            return True

    with pytest.raises(ValueError, match="another account"):
        validate_message_sender(actor, "other@karlbruder.com", OwnedAccounts())


def test_sender_fails_closed_when_account_ownership_cannot_be_checked():
    actor = User(id=uuid4(), email="staff@gmail.test")

    class UnavailableAccounts(Accounts):
        def is_email_owned_by_another_user(self, email, user_id):
            raise AccountEmailReadError("unavailable")

    with pytest.raises(AccountEmailReadError):
        validate_message_sender(actor, "support@karlbruder.com", UnavailableAccounts())


def test_preview_requires_staff_for_alternative_sender(setup):
    client, key, _, _ = setup
    payload = {"sender": "support@karlbruder.com", "subject": "Notice",
               "recipients": [{"user_id": str(uuid4()), "name": "Athlete"}],
               "paragraphs": [{"runs": [{"text": "Hello"}]}]}
    assert client.post("/api/staff/messaging/preview", json=payload).status_code == 401
    assert client.post("/api/staff/messaging/preview", headers=_headers(key), json=payload).status_code == 403


def test_default_sender_endpoint_requires_staff_and_returns_configured_fallback(setup, monkeypatch):
    from config import settings

    client, key, _, _ = setup
    monkeypatch.setattr(settings, "SMTP_FROM", "Support <noreply@karlbruder.com>")
    path = "/api/staff/messaging/default-sender"
    assert client.get(path).status_code == 401
    assert client.get(path, headers=_headers(key)).status_code == 403
    response = client.get(path, headers=_headers(key, role="admin"))
    assert response.status_code == 200
    assert response.json() == {"sender": "noreply@karlbruder.com"}


def test_default_sender_uses_current_account_address_instead_of_stale_token(setup, monkeypatch):
    client, key, _, _ = setup

    class ChangedAccounts(Accounts):
        def read_email(self, user_id):
            return "current@karlbruder.com"

    monkeypatch.setattr(karlbruder_app.state, "account_email_reader", ChangedAccounts())
    response = client.get("/api/staff/messaging/default-sender",
                          headers=_headers(key, role="admin", email="old@karlbruder.com"))
    assert response.status_code == 200
    assert response.json() == {"sender": "current@karlbruder.com"}


@pytest.mark.parametrize(("smtp_from", "owned"), [
    ("Support <noreply@other.test>", False),
    ("Support <noreply@karlbruder.com>", True),
])
def test_default_sender_rejects_ineligible_configured_fallback(setup, monkeypatch, smtp_from, owned):
    from config import settings

    client, key, _, _ = setup

    class OwnedAccounts(Accounts):
        def is_email_owned_by_another_user(self, email, user_id):
            return owned

    monkeypatch.setattr(karlbruder_app.state, "account_email_reader", OwnedAccounts())
    monkeypatch.setattr(settings, "SMTP_FROM", smtp_from)
    response = client.get("/api/staff/messaging/default-sender", headers=_headers(key, role="admin"))
    assert response.status_code == 422
    assert response.json()["detail"] == "Configured default sender is not eligible"


def test_default_sender_reports_account_lookup_outage(setup, monkeypatch):
    client, key, _, _ = setup

    class UnavailableAccounts(Accounts):
        def is_email_owned_by_another_user(self, email, user_id):
            raise AccountEmailReadError("unavailable")

    monkeypatch.setattr(karlbruder_app.state, "account_email_reader", UnavailableAccounts())
    assert client.get("/api/staff/messaging/default-sender", headers=_headers(key, role="admin")).status_code == 503


def test_message_tables_do_not_depend_on_tournament_registration():
    for model in (Message, MessageRecipient):
        assert not {"tournament_id", "registration_id", "registration_number"} & set(model.__table__.columns.keys())
        assert all("tournament" not in fk.target_fullname for fk in model.__table__.foreign_keys)


def test_preview_accepts_recipient_accounts_without_tournament_context():
    actor = User(id=uuid4(), email="staff@example.test", app_metadata={"karlbruder_role": "admin"})
    recipient = uuid4()
    payload = PreviewRequest.model_validate({"subject": "Hello", "recipients": [{"user_id": str(recipient), "name": "Person"}],
                                            "paragraphs": [{"runs": [{"text": "Hello"}]}]})
    result = create_message_preview(actor, payload, Accounts(), "test-only-secret", "no-reply@karlbruder.com")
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
    from config import settings
    assert review["sender"] == derive_default_sender_address(User(id=uuid4(), email="fixture@example.test"), settings.SMTP_FROM)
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
    monkeypatch.setattr("app.tournaments.registrations.services.messaging_recipients.list_messaging_recipients", lambda *args: [
        {"user_id": str(user_id), "name": "Athlete"} for user_id in ids
    ])

    class BatchAccounts:
        def __init__(self):
            self.calls = []

        def read_email(self, user_id):
            return "staff@example.test"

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
    monkeypatch.setattr("app.tournaments.registrations.services.messaging_recipients.list_messaging_recipients", lambda *args: [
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

        def read_email(self, user_id):
            return "staff@example.test"

        def read_emails(self, user_ids):
            self.calls.append(user_ids)
            return {user_id: f"{user_id}@example.test" for user_id in user_ids[:-1]}

        def is_email_owned_by_another_user(self, email, user_id):
            return False

    accounts = BatchAccounts()
    payload = PreviewRequest.model_validate({"subject": "Notice", "recipients": [
        {"user_id": str(user_id), "name": "Athlete"} for user_id in ids
    ], "paragraphs": [{"runs": [{"text": "Hello"}]}]})
    result = create_message_preview(actor, payload, accounts, "test-only-secret", "no-reply@karlbruder.com")
    assert accounts.calls == [ids]
    assert result["recipients"][0]["email"] == f"{ids[0]}@example.test"
    assert result["recipients"][-1]["email"] is None


def test_preview_reports_account_database_failure(setup, monkeypatch):
    client, key, _, _ = setup

    class UnavailableAccounts:
        def read_email(self, user_id):
            raise AccountEmailReadError("unavailable")

        def is_email_owned_by_another_user(self, email, user_id):
            return False

        def read_emails(self, user_ids):
            raise AccountEmailReadError("unavailable")

    monkeypatch.setattr(karlbruder_app.state, "account_email_reader", UnavailableAccounts())
    payload = {"subject": "Notice", "recipients": [{"user_id": str(uuid4()), "name": "Athlete"}],
               "paragraphs": [{"runs": [{"text": "Hello"}]}]}
    response = client.post("/api/staff/messaging/preview", headers=_headers(key, role="admin"), json=payload)
    assert response.status_code == 503
