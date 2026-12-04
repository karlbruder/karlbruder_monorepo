"""Staff review selects tournament recipients and safely renders content."""

import pytest

from app.main import karlbruder_app
from tests.tournaments.test_payment_proof_reviews import _pending
from tests.tournaments.test_tournament_registrations import _headers, setup as registration_setup


class Accounts:
    def read_email(self, user_id):
        return f"{user_id}@example.test"


@pytest.fixture(name="setup")
def messaging_setup(monkeypatch, db_session):
    monkeypatch.setattr(karlbruder_app.state, "account_email_reader", Accounts(), raising=False)
    yield from registration_setup.__wrapped__(monkeypatch, db_session)


def test_recipient_list_and_preview_require_staff_and_scope_selection(setup):
    registration, _ = _pending(setup)
    client, key, session, _ = setup
    base = f"/api/staff/tournaments/{registration.tournament_id}/messaging"
    assert client.get(f"{base}/recipients").status_code == 401
    assert client.get(f"{base}/recipients", headers=_headers(key)).status_code == 403
    admin = _headers(key, role="admin")
    result = client.get(f"{base}/recipients", headers=admin)
    assert result.status_code == 200
    assert [item["registration_id"] for item in result.json()] == [registration.id]
    payload = {"subject": "Aviso", "recipient_ids": [registration.id],
               "paragraphs": [{"runs": [{"text": "<script>Olá</script>", "bold": True}]}]}
    response = client.post(f"{base}/preview", headers=admin, json=payload)
    assert response.status_code == 200, response.text
    review = response.json()
    assert review["sender"] == "fixture@example.test"
    assert review["count"] == 1
    assert review["html"] == "<p><strong>&lt;script&gt;Olá&lt;/script&gt;</strong></p>"
    assert review["text"] == "<script>Olá</script>"
    assert registration.registration_status == "awaiting_payment_confirmation"
    payload["recipient_ids"] = [registration.id, 999999]
    assert client.post(f"{base}/preview", headers=admin, json=payload).status_code == 422
    payload["recipient_ids"] = [registration.id, registration.id]
    assert client.post(f"{base}/preview", headers=admin, json=payload).status_code == 422
    payload["recipient_ids"] = []
    assert client.post(f"{base}/preview", headers=admin, json=payload).status_code == 422
    assert client.get("/api/staff/tournaments/999999/messaging/recipients", headers=admin).status_code == 404
