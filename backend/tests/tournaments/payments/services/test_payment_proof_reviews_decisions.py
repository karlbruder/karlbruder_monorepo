"""PAY-AC-005/007/012: exact-proof decisions, atomic receipts and owner outcomes."""

from datetime import UTC, datetime
from decimal import Decimal
from unittest.mock import Mock
from uuid import uuid4

import pytest
from sqlalchemy import func, select
from sqlalchemy.exc import SQLAlchemyError

from app.auth.exceptions import AccountEmailReadError
from app.auth.exceptions import AdminAccessRequiredException
from app.auth.models import User
from app.core.mail import MailDeliveryError
from app.main import karlbruder_app
from app.karlmart.payments.models import Payment
from app.tournaments.models import (
    PaymentProofReview,
    PaymentProofPayment,
    TournamentRegistration,
    TournamentRegistrationDocument,
)
from app.tournaments.payments.schemas import PaymentReviewDecisionCreate
from app.tournaments.payments.services.payment_proof_reviews import record_payment_review_decision
from tests.tournaments.payments.services.test_payment_proof_reviews import _pending
from tests.tournaments.registrations.services.test_tournament_registrations import (
    setup as registration_setup,
    _headers,
)


@pytest.fixture(name="setup")
def decision_setup(monkeypatch, db_session):
    yield from registration_setup.__wrapped__(monkeypatch, db_session)


def _clients():
    accounts, sender = Mock(), Mock()
    accounts.read_email.return_value = "current@example.test"
    karlbruder_app.state.account_email_reader = accounts
    karlbruder_app.state.mail_sender = sender
    return accounts, sender


def _decide(setup, registration, document, **changes):
    client, key, _session, _storage = setup
    payload = {
        "document_id": document.id,
        "decision": "approved",
        "amount_received": "123.45",
        "requirements_checked": True,
        **changes,
    }
    return client.post(
        f"/api/staff/tournaments/payment-reviews/{registration.registration_number}/decisions",
        headers=_headers(key, role="admin"),
        json=payload,
    )


@pytest.mark.parametrize("capacity,status", [(1, "confirmed"), (0, "waitlist")])
def test_additional_proof_review_preserves_participation_and_creates_second_receipt(setup, capacity, status):
    registration, documents = _pending(setup)
    client, key, session, storage = setup
    registration.tournament.disciplines[0].competitor_capacity = capacity
    session.flush()
    _clients()
    assert _decide(setup, registration, documents[-1], amount_received="50.00").status_code == 200
    base = f"/api/tournaments/{registration.tournament_id}/registrations/{registration.registration_number}"
    owner = _headers(key, user_id=registration.user_id)
    upload = client.post(f"{base}/payment-proof/upload-url", headers=owner,
                         json={"original_file_name": "extra.pdf"})
    assert upload.status_code == 200, upload.text
    staged = upload.json()["storage_key"]
    storage.objects[staged] = (b"%PDF-1.4\n%%EOF", "application/pdf")
    submitted = client.post(f"{base}/payment-proof", headers=owner,
                            json={"storage_key": staged, "original_file_name": "extra.pdf"})
    assert submitted.status_code == 200, submitted.text
    proof = session.scalar(select(TournamentRegistrationDocument).where(
        TournamentRegistrationDocument.registration_id == registration.id).order_by(TournamentRegistrationDocument.id.desc()))
    detail = client.get(f"/api/staff/tournaments/payment-reviews/{registration.registration_number}",
                        params={"document_id": proof.id}, headers=_headers(key, role="admin"))
    assert detail.json()["latest_document_id"] == proof.id
    assert client.get(f"{base}/payment-proof", params={"document_id": proof.id}, headers=_headers(key)).status_code == 404
    assert _decide(setup, registration, proof, amount_received="50.00").status_code == 200
    assert registration.registration_status == status
    assert _decide(setup, registration, proof, amount_received="50.00").status_code == 409
    assert len(session.scalars(select(Payment)).all()) == 2
    payment = client.get(f"{base}/payment", headers=owner).json()
    assert payment["amount_received"] == "100.00"
    history = payment["proof_history"]
    assert {item["id"] for item in history} == {documents[0].id, documents[1].id, proof.id}
    assert client.get(f"{base}/payment-proof", params={"document_id": proof.id}, headers=owner).status_code == 200


def test_additional_rejection_and_later_proof_do_not_change_receipts_or_participation(setup):
    registration, documents = _pending(setup)
    client, key, session, storage = setup
    _, sender = _clients()
    assert _decide(setup, registration, documents[-1], amount_received="50.00").status_code == 200
    sender.reset_mock()
    base = f"/api/tournaments/{registration.tournament_id}/registrations/{registration.registration_number}"
    owner = _headers(key, user_id=registration.user_id)
    def submit():
        payload = {"original_file_name": "extra.pdf"}
        staged = client.post(f"{base}/payment-proof/upload-url", headers=owner, json=payload).json()["storage_key"]
        storage.objects[staged] = (b"%PDF-1.4\n%%EOF", "application/pdf")
        result = client.post(f"{base}/payment-proof", headers=owner, json={**payload, "storage_key": staged})
        assert result.status_code == 200, result.text
        assert client.post(f"{base}/payment-proof", headers=owner, json={**payload, "storage_key": staged}).status_code != 200
        return session.scalar(select(TournamentRegistrationDocument).where(
            TournamentRegistrationDocument.registration_id == registration.id
        ).order_by(TournamentRegistrationDocument.id.desc()))
    first = submit()
    rejected = _decide(setup, registration, first, decision="rejected", amount_received=None,
                       rejection_reason="Unreadable")
    assert rejected.status_code == 200
    assert rejected.json()["notification_result"] == "sent"
    body = sender.send.call_args.kwargs["body"]
    assert "Unreadable" in body
    assert "mantém o status anterior" in body
    assert "Se necessário, envie outro comprovante" in body
    assert "não tem uma vaga confirmada" not in body
    sender.reset_mock()
    second = submit()
    assert _decide(setup, registration, first, amount_received="50.00").status_code == 409
    assert registration.registration_status == "confirmed"
    assert len(session.scalars(select(Payment)).all()) == 1
    assert client.get(f"{base}/payment", headers=owner).json()["amount_received"] == "50.00"
    approved = _decide(setup, registration, second, amount_received="50.00")
    assert approved.status_code == 200
    assert approved.json()["notification_result"] == "not_required"
    sender.send.assert_not_called()
    assert len(session.scalars(select(Payment)).all()) == 2


@pytest.mark.parametrize(
    "capacity,status", [(None, "confirmed"), (1, "confirmed"), (0, "waitlist")]
)
def test_approval_records_exact_proof_receipt_and_capacity_outcome(
    setup, capacity, status
):
    registration, documents = _pending(setup)
    session = setup[2]
    registration.tournament.disciplines[0].competitor_capacity = capacity
    registration.tournament.payment_due_at = datetime(2020, 1, 1, tzinfo=UTC)
    session.flush()
    client, key, _, _ = setup
    owner = _headers(key, user_id=registration.user_id)
    path = (
        f"/api/tournaments/{registration.tournament_id}/registrations/"
        f"{registration.registration_number}/payment"
    )
    pending = client.get(path, headers=owner).json()
    assert pending["registration_fee_amount"] == "100.00"
    assert pending["amount_received"] is None
    accounts, sender = _clients()
    response = _decide(setup, registration, documents[-1])
    assert response.status_code == 200, response.text
    assert response.json()["registration_status"] == status
    review = session.scalar(select(PaymentProofReview))
    receipt = session.scalar(select(PaymentProofPayment))
    payment = session.get(Payment, receipt.payment_id)
    assert receipt.proof_review_id == review.id
    assert review.document_id == documents[-1].id
    assert payment.amount_received == Decimal("123.45")
    approved = client.get(path, headers=owner).json()
    assert approved["amount_received"] == "123.45"
    assert approved["registration_fee_amount"] == "100.00"
    assert payment.verified_by_user_id == review.reviewed_by_user_id
    assert payment.verified_at == review.reviewed_at
    assert registration.registration_status == status
    assert response.json()["notification_result"] == "sent"
    assert sender.send.call_count == 1
    assert sender.send.call_args.kwargs["recipient"] == "current@example.test"
    if status == "waitlist":
        assert "não tem uma vaga confirmada" in sender.send.call_args.kwargs["body"]
    else:
        assert "inscrição no torneio está confirmada" in sender.send.call_args.kwargs["body"]
    repeated = _decide(setup, registration, documents[-1])
    assert repeated.status_code == 409
    assert session.scalar(select(func.count()).select_from(Payment)) == 1
    assert accounts.read_email.call_count == 1
    assert sender.send.call_count == 1


@pytest.mark.parametrize("failure", [None, MailDeliveryError("private")])
def test_rejection_is_visible_and_new_proof_supersedes_it_without_receipt(setup, failure):
    client, key, session, storage = setup
    registration, documents = _pending(setup)
    registration.tournament.payment_due_at = datetime(2020, 1, 1, tzinfo=UTC)
    session.flush()
    _, sender = _clients()
    sender.send.side_effect = failure
    response = _decide(
        setup,
        registration,
        documents[-1],
        decision="rejected",
        amount_received=None,
        rejection_reason="  Ilegível  ",
    )
    assert response.status_code == 200, response.text
    assert response.json()["registration_status"] == "awaiting_payment"
    assert response.json()["notification_result"] == ("send_failed" if failure else "sent")
    owner = _headers(key, user_id=registration.user_id)
    base = f"/api/tournaments/{registration.tournament_id}/registrations/{registration.registration_number}"
    current = client.get(base + "/payment", headers=owner).json()
    assert current["current_review"]["rejection_reason"] == "Ilegível"
    assert _decide(setup, registration, documents[-1]).status_code == 409
    upload = client.post(base + "/payment-proof/upload-url", headers=owner)
    assert upload.status_code == 200, upload.text
    storage.objects[upload.json()["storage_key"]] = (
        b"%PDF-1.4\nnew proof",
        "application/pdf",
    )
    submitted = client.post(
        base + "/payment-proof",
        headers=owner,
        json={
            "storage_key": upload.json()["storage_key"],
            "original_file_name": "new.pdf",
        },
    )
    assert submitted.status_code == 200, submitted.text
    assert submitted.json()["registration_status"] == "awaiting_payment_confirmation"
    assert client.get(base + "/payment", headers=owner).json()["current_review"] is None
    assert session.scalar(select(func.count()).select_from(PaymentProofReview)) == 1
    assert session.scalar(select(func.count()).select_from(Payment)) == 0
    assert (
        session.scalar(select(func.count()).select_from(TournamentRegistrationDocument))
        == 3
    )
    assert client.get(base + "/payment", headers=_headers(key)).status_code == 404


@pytest.mark.parametrize(
    "failure,expected",
    [
        (AccountEmailReadError("private"), "lookup_failed"),
        (MailDeliveryError("private"), "send_failed"),
    ],
)
@pytest.mark.parametrize("capacity,status", [(0, "waitlist"), (None, "confirmed")])
def test_notification_failure_preserves_committed_decision(setup, failure, expected, capacity, status):
    registration, documents = _pending(setup)
    registration.tournament.disciplines[0].competitor_capacity = capacity
    setup[2].flush()
    accounts, sender = _clients()
    if expected == "lookup_failed":
        accounts.read_email.side_effect = failure
    else:
        sender.send.side_effect = failure
    response = _decide(setup, registration, documents[-1])
    assert response.status_code == 200, response.text
    assert response.json()["notification_result"] == expected
    setup[2].expire_all()
    assert (
        setup[2].get(TournamentRegistration, registration.id).registration_status
        == status
    )
    assert setup[2].scalar(select(func.count()).select_from(Payment)) == 1


@pytest.mark.parametrize(
    "status", ["awaiting_payment", "confirmed", "waitlist"]
)
def test_invalid_status_does_not_record_a_decision(setup, status):
    registration, documents = _pending(setup)
    registration.registration_status = status
    setup[2].flush()
    _clients()
    assert _decide(setup, registration, documents[-1]).status_code == 409
    assert setup[2].scalar(select(func.count()).select_from(PaymentProofReview)) == 0


def test_stale_and_foreign_proofs_are_rejected_without_receipts(setup):
    registration, documents = _pending(setup)
    _other, foreign = _pending(setup)
    _clients()
    for document in [documents[0], foreign[-1]]:
        assert _decide(setup, registration, document).status_code == 409
    assert setup[2].scalar(select(func.count()).select_from(Payment)) == 0


def test_minor_without_parental_form_cannot_be_approved(setup):
    registration, documents = _pending(setup)
    registration.birth_date = datetime(2012, 1, 1).date()
    setup[2].flush()
    _clients()
    assert _decide(setup, registration, documents[-1]).status_code == 422
    assert setup[2].scalar(select(func.count()).select_from(PaymentProofReview)) == 0


@pytest.mark.parametrize(
    "changes",
    [
        {"amount_received": "NaN"},
        {"amount_received": "-1"},
        {"amount_received": "1.234"},
        {"amount_received": "10000000000"},
        {"requirements_checked": False},
        {"decision": "rejected", "amount_received": None, "rejection_reason": " "},
    ],
)
def test_invalid_decision_input_is_rejected(setup, changes):
    registration, documents = _pending(setup)
    _clients()
    assert _decide(setup, registration, documents[-1], **changes).status_code == 422


def test_zero_received_amount_is_valid(setup):
    registration, documents = _pending(setup)
    _clients()
    assert (
        _decide(setup, registration, documents[-1], amount_received="0").status_code
        == 200
    )


def test_non_admin_service_and_http_calls_are_forbidden(setup):
    client, key, session, _storage = setup
    payload = PaymentReviewDecisionCreate(
        document_id=1, decision="approved", amount_received=0, requirements_checked=True
    )
    with pytest.raises(AdminAccessRequiredException):
        record_payment_review_decision(
            session,
            User(id=uuid4(), user_metadata={"karlbruder_role": "admin"}),
            "unknown",
            payload,
            accounts=Mock(),
            sender=Mock(),
            application_base_url=None,
            from_address="a@example.test",
        )
    path = "/api/staff/tournaments/payment-reviews/unknown/decisions"
    assert client.post(path, json=payload.model_dump(mode="json")).status_code == 401
    assert (
        client.post(
            path, headers=_headers(key), json=payload.model_dump(mode="json")
        ).status_code
        == 403
    )


@pytest.mark.parametrize("failed_stage", ["receipt", "commit"])
def test_database_failure_after_receipt_flush_rolls_back_all_review_changes(
    setup, monkeypatch, failed_stage
):
    from app.tournaments.payments.services import payment_proof_reviews as service

    registration, documents = _pending(setup)
    session = setup[2]
    session.commit()
    original = service.add_payment_record

    def fail_after_receipt(*args, **kwargs):
        original(*args, **kwargs)
        raise SQLAlchemyError("injected receipt failure")

    if failed_stage == "receipt":
        monkeypatch.setattr(service, "add_payment_record", fail_after_receipt)
    else:
        from sqlalchemy import event

        def fail_before_commit(current_session):
            current_session.flush()
            raise SQLAlchemyError(
                "injected failure after association and status writes"
            )

        event.listen(session, "before_commit", fail_before_commit)
    with pytest.raises(SQLAlchemyError):
        record_payment_review_decision(
            session,
            User(id=uuid4(), app_metadata={"karlbruder_role": "admin"}),
            registration.registration_number,
            PaymentReviewDecisionCreate(
                document_id=documents[-1].id,
                decision="approved",
                amount_received=1,
                requirements_checked=True,
            ),
            accounts=Mock(),
            sender=Mock(),
            application_base_url=None,
            from_address="a@example.test",
        )
    assert session.scalar(select(func.count()).select_from(PaymentProofReview)) == 0
    assert session.scalar(select(func.count()).select_from(Payment)) == 0
    assert (
        session.get(TournamentRegistration, registration.id).registration_status
        == "awaiting_payment_confirmation"
    )


def test_payment_approval_marks_the_registration_order_paid(setup):
    from app.karlmart.orders.models import Order

    registration, documents = _pending(setup)
    session = setup[2]
    order = session.get(Order, registration.order_item.order_id)
    assert order.status == "pending"
    _clients()
    response = _decide(setup, registration, documents[-1])
    assert response.status_code == 200, response.text
    session.refresh(order)
    assert order.status == "paid"


@pytest.mark.parametrize("capacity, participation", [(0, "waitlist"), (None, "confirmed")])
def test_athlete_list_payment_status_uses_latest_proof_and_receipt(setup, capacity, participation):
    """ADM-014: payment evidence stays separate from participation and cancellation."""
    from app.core.files.models import StoredFile
    from app.tournaments.models import Tournament

    client, key, session, _storage = setup
    registration, documents = _pending(setup)
    session.get(Tournament, registration.tournament_id).disciplines[0].competitor_capacity = capacity
    session.flush()
    path = f"/api/staff/tournaments/{registration.tournament_id}/registrations"
    admin = _headers(key, role="admin")

    def payment_status():
        response = client.get(path, headers=admin)
        assert response.status_code == 200, response.text
        detail = client.get(
            f"/api/tournaments/{registration.tournament_id}/registrations/{registration.registration_number}",
            headers=admin,
        )
        assert detail.status_code == 200, detail.text
        assert detail.json()["payment_status"] == response.json()[0]["payment_status"]
        return response.json()[0]["payment_status"]

    assert payment_status() == "awaiting_payment_confirmation"
    assert _decide(setup, registration, documents[-1], decision="rejected", rejection_reason="Unreadable", amount_received=None).status_code == 200
    assert payment_status() == "proof_rejected"
    replacement = TournamentRegistrationDocument(
        registration_id=registration.id, document_type="payment_proof",
        file=StoredFile(storage_key=f"fixture/{uuid4()}.pdf", original_file_name="replacement.pdf", content_type="application/pdf", size_bytes=8),
    )
    registration.registration_status = "awaiting_payment_confirmation"
    session.add(replacement)
    session.commit()
    session.expire(registration, ["documents"])
    assert payment_status() == "awaiting_payment_confirmation"
    assert _decide(setup, registration, replacement).status_code == 200
    assert registration.registration_status == participation
    assert payment_status() == "confirmed"
    cancel = f"/api/tournaments/{registration.tournament_id}/registrations/{registration.registration_number}/cancel"
    assert client.post(cancel, headers=admin).status_code == 204
    assert registration.registration_status == "cancelled"
    assert payment_status() == "confirmed"


def test_athlete_list_does_not_infer_payment_from_participation_or_approval_alone(setup):
    """ADM-014: confirmation requires a verified receipt for the current proof."""
    client, key, session, _storage = setup
    registration, documents = _pending(setup)
    registration.registration_status = "confirmed"
    session.add(PaymentProofReview(document_id=documents[-1].id, decision="approved", reviewed_by_user_id=uuid4(), reviewed_at=datetime.now(UTC)))
    session.commit()
    response = client.get(f"/api/staff/tournaments/{registration.tournament_id}/registrations", headers=_headers(key, role="admin"))
    assert response.status_code == 200
    assert response.json()[0]["payment_status"] == "awaiting_payment_confirmation"


def test_multiple_pending_additional_proofs_are_reviewed_independently(setup):
    registration, documents = _pending(setup)
    client, key, session, storage = setup
    _clients()
    assert _decide(setup, registration, documents[-1], amount_received="50.00").status_code == 200
    base = f"/api/tournaments/{registration.tournament_id}/registrations/{registration.registration_number}"
    owner = _headers(key, user_id=registration.user_id)
    proofs = []
    for name in ("first.pdf", "second.pdf"):
        payload = {"original_file_name": name}
        response = client.post(f"{base}/payment-proof/upload-url", headers=owner, json=payload)
        assert response.status_code == 200
        staged = response.json()["storage_key"]
        storage.objects[staged] = (b"%PDF-1.4\n%%EOF", "application/pdf")
        response = client.post(f"{base}/payment-proof", headers=owner, json={**payload, "storage_key": staged})
        assert response.status_code == 200
        proofs.append(session.scalar(select(TournamentRegistrationDocument).where(
            TournamentRegistrationDocument.registration_id == registration.id
        ).order_by(TournamentRegistrationDocument.id.desc())))
    queue = client.get("/api/staff/tournaments/payment-reviews", headers=_headers(key, role="admin")).json()
    assert {item["document_id"] for item in queue["items"]} == {proof.id for proof in proofs}
    assert _decide(setup, registration, proofs[0], decision="rejected", amount_received=None,
                   rejection_reason="Unreadable").status_code == 200
    assert _decide(setup, registration, proofs[1], amount_received="50.00").status_code == 200
    assert registration.registration_status == "confirmed"
    assert len(session.scalars(select(Payment)).all()) == 2
