"""Staff review selects tournament recipients and safely renders content."""

from uuid import uuid4

import pytest

from app.main import karlbruder_app
from app.messaging.models import Message, MessageRecipient
from app.auth.models import User
from app.messaging.schemas import PreviewRequest
from app.messaging.services import preview
from tests.tournaments.test_payment_proof_reviews import _pending
from tests.tournaments.test_tournament_registrations import _headers, setup as registration_setup


class Accounts:
    def read_email(self, user_id):
        return f"{user_id}@example.test"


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
    monkeypatch.setattr(karlbruder_app.state, "account_email_reader", Accounts(), raising=False)
    yield from registration_setup.__wrapped__(monkeypatch, db_session)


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
