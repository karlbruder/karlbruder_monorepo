"""Upgrade requests preserve purchases and require an explicit staff decision."""

from decimal import Decimal

import pytest
from app.tournaments.offerings.services.discipline_configuration import replace_offering_disciplines
from sqlalchemy import select

from app.karlmart.catalog.models import Price, Product
from app.tournaments.models import RegistrationUpgradeEvent, TournamentProduct
from tests.tournaments.payments.services.test_payment_proof_reviews import _pending
from tests.tournaments.payments.services.test_payment_proof_reviews_decisions import _clients, _decide
from tests.tournaments.registrations.services.test_tournament_registrations import _headers, setup as registration_setup


@pytest.fixture(name="setup")
def upgrade_setup(monkeypatch, db_session):
    yield from registration_setup.__wrapped__(monkeypatch, db_session)


def _confirmed(setup, *, target_amount="100.00", target_consumes=True):
    registration, documents = _pending(setup)
    client, key, session, _ = setup
    _clients()
    assert _decide(setup, registration, documents[-1], amount_received="50.00").status_code == 200
    product = Product(name="Target", description="New benefits", is_active=True)
    session.add(product)
    session.flush()
    session.add(Price(product_id=product.id, amount=Decimal(target_amount), currency="BRL", is_active=True))
    target = TournamentProduct(tournament_id=registration.tournament_id, product_id=product.id, consumes_capacity=target_consumes)
    session.add(target)
    replace_offering_disciplines(session, target)
    session.flush()
    registration.order_item.unit_amount = Decimal("50.00")
    session.commit()
    return registration, target, product


def test_complimentary_upgrade_preserves_purchase_and_records_discount(setup):
    registration, target, product = _confirmed(setup)
    client, key, session, _ = setup
    old_item = registration.order_item.product_name
    path = f"/api/staff/tournaments/{registration.tournament_id}/registrations/{registration.registration_number}/upgrade"
    payload = {"target_offering_id": target.id, "expected_version": 0, "mode": "complimentary", "requirements_checked": True, "expected_price_amount": "100.00", "expected_received": "50.00"}
    assert client.post(path, json=payload, headers=_headers(key)).status_code == 403
    result = client.post(path, json=payload, headers=_headers(key, role="admin"))
    assert result.status_code == 200, result.text
    assert result.json()["discount_increment"] == "50.00"
    assert registration.tournament_product_id == target.id
    assert registration.order_item.product_name == old_item
    assert client.post(path, json=payload, headers=_headers(key, role="admin")).status_code == 409
    product.name = "Renamed"
    session.flush()
    owner_path = f"/api/tournaments/{registration.tournament_id}/registrations/{registration.registration_number}"
    owner = client.get(owner_path, headers=_headers(key, user_id=registration.user_id))
    assert owner.status_code == 200
    assert owner.json()["product_name"] == "Target"
    assert owner.json()["upgrade_version"] == 1
    assert owner.json()["upgrade_history"][0]["discount_increment"] == "50.00"
    assert "verified_amount_received" not in owner.json()
    assert "payment_status" not in owner.json()
    staff_detail = client.get(owner_path, headers=_headers(key, role="admin"))
    assert staff_detail.json()["verified_amount_received"] == "50.00"
    assert staff_detail.json()["payment_status"] == "confirmed"
    assert len(session.scalars(select(RegistrationUpgradeEvent)).all()) == 1


def test_complimentary_upgrade_rejects_changed_price_or_receipts(setup):
    from app.tournaments.models import TournamentRegistrationDocument

    registration, target, product = _confirmed(setup)
    client, key, session, storage = setup
    action = f"/api/staff/tournaments/{registration.tournament_id}/registrations/{registration.registration_number}/upgrade"
    payload = {"target_offering_id": target.id, "expected_version": 0, "mode": "complimentary",
               "requirements_checked": True, "expected_price_amount": "100.00", "expected_received": "50.00"}
    staff = _headers(key, role="admin")
    price = session.scalar(select(Price).where(Price.product_id == product.id))
    price.amount = Decimal("200.00")
    session.commit()
    assert client.post(action, headers=staff, json=payload).status_code == 409
    assert not session.scalars(select(RegistrationUpgradeEvent)).all()
    price.amount = Decimal("100.00")
    session.commit()
    owner = _headers(key, user_id=registration.user_id)
    base = f"/api/tournaments/{registration.tournament_id}/registrations/{registration.registration_number}"
    staged = client.post(f"{base}/payment-proof/upload-url", headers=owner,
                         json={"original_file_name": "extra.pdf"}).json()["storage_key"]
    storage.objects[staged] = (b"%PDF-1.4\n%%EOF", "application/pdf")
    assert client.post(f"{base}/payment-proof", headers=owner,
                       json={"storage_key": staged, "original_file_name": "extra.pdf"}).status_code == 200
    proof = session.scalar(select(TournamentRegistrationDocument).where(
        TournamentRegistrationDocument.registration_id == registration.id,
        TournamentRegistrationDocument.document_type == "payment_proof").order_by(TournamentRegistrationDocument.id.desc()))
    assert _decide(setup, registration, proof, amount_received="25.00").status_code == 200
    assert client.post(action, headers=staff, json=payload).status_code == 409
    assert not session.scalars(select(RegistrationUpgradeEvent)).all()
    payload["expected_received"] = "75.00"
    accepted = client.post(action, headers=staff, json=payload)
    assert accepted.status_code == 200
    assert accepted.json()["discount_increment"] == "25.00"


def test_paid_upgrade_requires_owned_request_and_sufficient_verified_payments(setup):
    registration, target, _ = _confirmed(setup)
    client, key, session, storage = setup
    owner = _headers(key, user_id=registration.user_id)
    base = f"/api/tournaments/{registration.tournament_id}/registrations/{registration.registration_number}"
    request = client.post(f"{base}/upgrade-requests", headers=owner,
        json={"target_offering_id": target.id, "expected_version": 0})
    assert request.status_code == 201, request.text
    request_id = request.json()["id"]
    action = f"/api/staff/tournaments/{registration.tournament_id}/registrations/{registration.registration_number}/upgrade"
    payload = {"target_offering_id": target.id, "expected_version": 0, "mode": "paid", "request_id": request_id, "requirements_checked": True}
    staff = _headers(key, role="admin")
    assert client.post(action, headers=staff, json=payload).status_code == 409
    staged = client.post(f"{base}/payment-proof/upload-url", headers=owner, json={"original_file_name": "upgrade.pdf"}).json()["storage_key"]
    storage.objects[staged] = (b"%PDF-1.4\n%%EOF", "application/pdf")
    submitted = client.post(f"{base}/payment-proof", headers=owner,
        json={"storage_key": staged, "original_file_name": "upgrade.pdf"})
    assert submitted.status_code == 200, submitted.text
    from app.tournaments.models import TournamentRegistrationDocument
    proof = session.scalar(select(TournamentRegistrationDocument).where(
        TournamentRegistrationDocument.registration_id == registration.id,
        TournamentRegistrationDocument.document_type == "payment_proof").order_by(TournamentRegistrationDocument.id.desc()))
    assert client.post(action, headers=staff, json=payload).status_code == 409
    assert _decide(setup, registration, proof, amount_received="50.00").status_code == 200
    result = client.post(action, headers=staff, json=payload)
    assert result.status_code == 200, result.text
    assert result.json()["discount_increment"] == "0.00"
    assert result.json()["received"] == "100.00"


def test_upgrade_checks_capacity_before_changing_offering(setup):
    registration, target, _ = _confirmed(setup)
    client, key, session, _ = setup
    source = session.get(TournamentProduct, registration.tournament_product_id)
    from app.tournaments.models import TournamentDisciplineEntry
    session.delete(session.scalar(select(TournamentDisciplineEntry).where(TournamentDisciplineEntry.registration_id==registration.id)))
    source.consumes_capacity = False
    replace_offering_disciplines(session, source)
    registration.tournament.disciplines[0].competitor_capacity = 0
    session.commit()
    path = f"/api/staff/tournaments/{registration.tournament_id}/registrations/{registration.registration_number}/upgrade"
    payload = {"target_offering_id": target.id, "expected_version": 0, "mode": "complimentary", "requirements_checked": True, "expected_price_amount": "100.00", "expected_received": "50.00"}
    response = client.post(path, json=payload, headers=_headers(key, role="admin"))
    assert response.status_code == 409
    assert registration.tournament_product_id == source.id
    assert session.scalars(select(RegistrationUpgradeEvent)).all() == []


def test_stale_quote_and_unconfigured_reverse_are_rejected(setup):
    registration, target, product = _confirmed(setup)
    client, key, session, _ = setup
    owner = _headers(key, user_id=registration.user_id)
    base = f"/api/tournaments/{registration.tournament_id}/registrations/{registration.registration_number}"
    request = client.post(f"{base}/upgrade-requests", headers=owner,
        json={"target_offering_id": target.id, "expected_version": 0})
    assert request.status_code == 201
    session.add(Price(product_id=product.id, amount=Decimal("120.00"), currency="BRL", is_active=True))
    session.commit()
    action = f"/api/staff/tournaments/{registration.tournament_id}/registrations/{registration.registration_number}/upgrade"
    paid = {"target_offering_id": target.id, "expected_version": 0, "mode": "paid", "request_id": request.json()["id"], "requirements_checked": True}
    assert client.post(action, headers=_headers(key, role="admin"), json=paid).status_code == 409
    complimentary = {"target_offering_id": target.id, "expected_version": 0, "mode": "complimentary", "requirements_checked": True, "expected_price_amount": "120.00", "expected_received": "50.00"}
    source_id = registration.tournament_product_id
    assert client.post(action, headers=_headers(key, role="admin"), json=complimentary).status_code == 200
    reverse = {"target_offering_id": source_id, "expected_version": 1, "mode": "complimentary", "requirements_checked": True, "expected_price_amount": "100.00", "expected_received": "50.00"}
    assert client.post(action, headers=_headers(key, role="admin"), json=reverse).status_code == 409


def test_successive_complimentary_upgrades_record_only_new_discount(setup):
    registration, full, _ = _confirmed(setup)
    client, key, session, _ = setup
    product = Product(name="Plus", description="Plus benefits", is_active=True)
    session.add(product)
    session.flush()
    session.add(Price(product_id=product.id, amount=Decimal("200.00"), currency="BRL", is_active=True))
    plus = TournamentProduct(tournament_id=registration.tournament_id, product_id=product.id, consumes_capacity=True)
    session.add(plus)
    replace_offering_disciplines(session, plus)
    session.flush()
    staff = _headers(key, role="admin")
    action = f"/api/staff/tournaments/{registration.tournament_id}/registrations/{registration.registration_number}/upgrade"
    def grant(target, version):
        return client.post(action, headers=staff, json={"target_offering_id": target, "expected_version": version,
            "mode": "complimentary", "requirements_checked": True, "expected_price_amount": "100.00" if version == 0 else "200.00", "expected_received": "50.00"})
    assert grant(full.id, 0).json()["discount_increment"] == "50.00"
    second = grant(plus.id, 1)
    assert second.status_code == 200, second.text
    assert second.json()["discount_increment"] == "100.00"
    assert second.json()["total_discount"] == "150.00"
    assert [event.discount_increment for event in session.scalars(select(RegistrationUpgradeEvent).order_by(RegistrationUpgradeEvent.id))] == [Decimal("50.00"), Decimal("100.00")]


def test_computed_monomachia_transition_matrix_and_summary_attribution(setup):
    registration, full, _ = _confirmed(setup)
    client, key, session, _ = setup
    social = registration.tournament_product_id
    source_product = session.get(TournamentProduct, social).product_id
    session.scalar(select(Price).where(Price.product_id == source_product)).amount = Decimal("50.00")
    session.flush()
    offerings = {"social": social, "full": full.id}
    for name, amount, consumes in (("plus", "200.00", True), ("royalty", "100.00", False)):
        product = Product(name=name, description=name, is_active=True)
        session.add(product)
        session.flush()
        session.add(Price(product_id=product.id, amount=Decimal(amount), currency="BRL", is_active=True))
        offering = TournamentProduct(tournament_id=registration.tournament_id, product_id=product.id, consumes_capacity=consumes)
        session.add(offering)
        session.flush()
        offerings[name] = offering.id
    allowed = {"social": {"full", "plus"}, "full": {"plus"}, "royalty": {"full", "plus"}, "plus": set()}
    staff = _headers(key, role="admin")
    owner = _headers(key, user_id=registration.user_id)
    base = f"/api/tournaments/{registration.tournament_id}/registrations/{registration.registration_number}"
    for source, targets in allowed.items():
        registration.tournament_product_id = offerings[source]
        registration.order_item.unit_amount = Decimal({"social": "50.00", "full": "100.00", "plus": "200.00", "royalty": "100.00"}[source])
        session.flush()
        result = client.get(f"{base}/upgrade-targets", headers=owner)
        assert result.status_code == 200
        assert {row["offering_id"] for row in result.json()} == {offerings[target] for target in targets}
    registration.tournament_product_id = social
    registration.order_item.unit_amount = Decimal("50.00")
    session.commit()
    action = f"/api/staff/tournaments/{registration.tournament_id}/registrations/{registration.registration_number}/upgrade"
    response = client.post(action, headers=staff, json={"target_offering_id": full.id, "expected_version": 0,
        "mode": "complimentary", "requirements_checked": True, "expected_price_amount": "100.00", "expected_received": "50.00"})
    assert response.status_code == 200
    summary = client.get(f"/api/staff/tournaments/{registration.tournament_id}/registration-summary", headers=staff).json()
    assert summary["counts"]["total"] == 1
    assert next(row for row in summary["products"] if row["tournament_product_id"] == full.id)["counts"]["total"] == 1


def test_request_and_decision_retries_do_not_duplicate_records(setup):
    registration, target, _ = _confirmed(setup)
    client, key, session, _ = setup
    owner = _headers(key, user_id=registration.user_id)
    base = f"/api/tournaments/{registration.tournament_id}/registrations/{registration.registration_number}"
    request = {"target_offering_id": target.id, "expected_version": 0}
    first = client.post(f"{base}/upgrade-requests", headers=owner, json=request)
    second = client.post(f"{base}/upgrade-requests", headers=owner, json=request)
    assert first.status_code == second.status_code == 201
    assert first.json()["id"] == second.json()["id"]
    assert client.get(f"{base}/upgrade-requests", headers=_headers(key)).status_code == 404
    assert registration.tournament_product_id != target.id


def test_missing_parental_form_and_cancelled_registration_reject_upgrade(setup):
    from datetime import date
    registration, target, _ = _confirmed(setup)
    client, key, session, _ = setup
    registration.birth_date = date(2016, 1, 1)
    session.commit()
    staff = _headers(key, role="admin")
    action = f"/api/staff/tournaments/{registration.tournament_id}/registrations/{registration.registration_number}/upgrade"
    payload = {"target_offering_id": target.id, "expected_version": 0, "mode": "complimentary", "requirements_checked": True, "expected_price_amount": "100.00", "expected_received": "50.00"}
    assert client.post(action, headers=staff, json=payload).status_code in (400, 409, 422)
    assert registration.tournament_product_id != target.id
    registration.registration_status = "cancelled"
    session.commit()
    assert client.post(action, headers=staff, json=payload).status_code == 409
    assert session.scalars(select(RegistrationUpgradeEvent)).all() == []


def test_inactive_and_foreign_targets_cannot_be_requested(setup):
    registration, target, product = _confirmed(setup)
    client, key, session, _ = setup
    owner = _headers(key, user_id=registration.user_id)
    base = f"/api/tournaments/{registration.tournament_id}/registrations/{registration.registration_number}"
    product.is_active = False
    session.commit()
    payload = {"target_offering_id": target.id, "expected_version": 0}
    assert client.post(f"{base}/upgrade-requests", headers=owner, json=payload).status_code == 409
    other, _ = _pending(setup)
    payload["target_offering_id"] = other.tournament_product_id
    assert client.post(f"{base}/upgrade-requests", headers=owner, json=payload).status_code == 409
    assert registration.tournament_product_id != target.id


def test_rejected_upgrade_proof_does_not_change_offering_or_create_receipt(setup):
    from app.karlmart.payments.models import Payment
    from app.tournaments.models import TournamentRegistrationDocument
    registration, target, _ = _confirmed(setup)
    client, key, session, storage = setup
    owner = _headers(key, user_id=registration.user_id)
    base = f"/api/tournaments/{registration.tournament_id}/registrations/{registration.registration_number}"
    request = client.post(f"{base}/upgrade-requests", headers=owner,
        json={"target_offering_id": target.id, "expected_version": 0}).json()
    staged = client.post(f"{base}/payment-proof/upload-url", headers=owner,
        json={"original_file_name": "upgrade.pdf"}).json()["storage_key"]
    storage.objects[staged] = (b"%PDF-1.4\n%%EOF", "application/pdf")
    response = client.post(f"{base}/payment-proof", headers=owner, json={"storage_key": staged,
        "original_file_name": "upgrade.pdf"})
    assert response.status_code == 200
    proof = session.scalar(select(TournamentRegistrationDocument).where(
        TournamentRegistrationDocument.registration_id == registration.id,
        TournamentRegistrationDocument.document_type == "payment_proof").order_by(TournamentRegistrationDocument.id.desc()))
    assert _decide(setup, registration, proof, decision="rejected", amount_received=None, rejection_reason="Unreadable").status_code == 200
    action = f"/api/staff/tournaments/{registration.tournament_id}/registrations/{registration.registration_number}/upgrade"
    result = client.post(action, headers=_headers(key, role="admin"), json={"target_offering_id": target.id,
        "expected_version": 0, "mode": "paid", "request_id": request["id"], "requirements_checked": True})
    assert result.status_code == 409
    assert registration.tournament_product_id != target.id
    assert len(session.scalars(select(Payment)).all()) == 1


def test_existing_competitor_keeps_seat_when_event_is_full(setup):
    registration, target, _ = _confirmed(setup)
    client, key, session, _ = setup
    registration.tournament.disciplines[0].competitor_capacity = 1
    session.commit()
    action = f"/api/staff/tournaments/{registration.tournament_id}/registrations/{registration.registration_number}/upgrade"
    result = client.post(action, headers=_headers(key, role="admin"), json={"target_offering_id": target.id,
        "expected_version": 0, "mode": "complimentary", "requirements_checked": True, "expected_price_amount": "100.00", "expected_received": "50.00"})
    assert result.status_code == 200, result.text
    summary = client.get(f"/api/staff/tournaments/{registration.tournament_id}/registration-summary",
        headers=_headers(key, role="admin")).json()
    assert summary["counts"]["occupied_seats"] == 1
    discipline, = summary["disciplines"]
    assert discipline["occupied"] == discipline["capacity"] == 1


def test_paid_upgrade_preserves_previous_complimentary_discount(setup):
    from app.tournaments.models import TournamentRegistrationDocument
    registration, full, _ = _confirmed(setup)
    client, key, session, storage = setup
    product = Product(name="Plus", description="Plus benefits", is_active=True)
    session.add(product)
    session.flush()
    session.add(Price(product_id=product.id, amount=Decimal("200.00"), currency="BRL", is_active=True))
    plus = TournamentProduct(tournament_id=registration.tournament_id, product_id=product.id, consumes_capacity=True)
    session.add(plus)
    replace_offering_disciplines(session, plus)
    session.commit()
    staff = _headers(key, role="admin")
    action = f"/api/staff/tournaments/{registration.tournament_id}/registrations/{registration.registration_number}/upgrade"
    first = client.post(action, headers=staff, json={"target_offering_id": full.id, "expected_version": 0,
        "mode": "complimentary", "requirements_checked": True, "expected_price_amount": "100.00", "expected_received": "50.00"})
    assert first.status_code == 200
    owner = _headers(key, user_id=registration.user_id)
    base = f"/api/tournaments/{registration.tournament_id}/registrations/{registration.registration_number}"
    request = client.post(f"{base}/upgrade-requests", headers=owner,
        json={"target_offering_id": plus.id, "expected_version": 1}).json()
    staged = client.post(f"{base}/payment-proof/upload-url", headers=owner,
        json={"original_file_name": "upgrade.pdf"}).json()["storage_key"]
    storage.objects[staged] = (b"%PDF-1.4\n%%EOF", "application/pdf")
    assert client.post(f"{base}/payment-proof", headers=owner, json={"storage_key": staged,
        "original_file_name": "upgrade.pdf"}).status_code == 200
    proof = session.scalar(select(TournamentRegistrationDocument).where(
        TournamentRegistrationDocument.registration_id == registration.id,
        TournamentRegistrationDocument.document_type == "payment_proof").order_by(TournamentRegistrationDocument.id.desc()))
    assert _decide(setup, registration, proof, amount_received="100.00").status_code == 200
    response = client.post(action, headers=staff, json={"target_offering_id": plus.id, "expected_version": 1,
        "mode": "paid", "request_id": request["id"], "requirements_checked": True})
    assert response.status_code == 200, response.text
    assert Decimal(response.json()["received"]) == Decimal("150.00")
    assert Decimal(response.json()["total_discount"]) == Decimal("50.00")
    assert Decimal(response.json()["discount_increment"]) == Decimal("0.00")


def test_original_offering_capacity_classification_stays_locked_after_upgrade(setup):
    registration, target, _ = _confirmed(setup)
    client, key, session, _ = setup
    original = registration.tournament_product_id
    staff = _headers(key, role="admin")
    action = f"/api/staff/tournaments/{registration.tournament_id}/registrations/{registration.registration_number}/upgrade"
    assert client.post(action, headers=staff, json={"target_offering_id": target.id, "expected_version": 0,
        "mode": "complimentary", "requirements_checked": True, "expected_price_amount": "100.00", "expected_received": "50.00"}).status_code == 200
    capacity = f"/api/staff/tournaments/{registration.tournament_id}/products/{original}/capacity"
    assert client.patch(capacity, headers=staff, json={"consumes_capacity": False}).status_code == 409
    assert session.get(TournamentProduct, original).consumes_capacity is True


def test_paid_upgrade_uses_verified_payments_made_before_the_request(setup):
    from app.tournaments.models import TournamentRegistrationDocument

    registration, target, _ = _confirmed(setup)
    client, key, session, storage = setup
    owner = _headers(key, user_id=registration.user_id)
    base = f"/api/tournaments/{registration.tournament_id}/registrations/{registration.registration_number}"
    staged = client.post(f"{base}/payment-proof/upload-url", headers=owner,
        json={"original_file_name": "payment.pdf"}).json()["storage_key"]
    storage.objects[staged] = (b"%PDF-1.4\n%%EOF", "application/pdf")
    assert client.post(f"{base}/payment-proof", headers=owner,
        json={"storage_key": staged, "original_file_name": "payment.pdf"}).status_code == 200
    proof = session.scalar(select(TournamentRegistrationDocument).where(
        TournamentRegistrationDocument.registration_id == registration.id,
        TournamentRegistrationDocument.document_type == "payment_proof").order_by(TournamentRegistrationDocument.id.desc()))
    assert _decide(setup, registration, proof, amount_received="50.00").status_code == 200
    request = client.post(f"{base}/upgrade-requests", headers=owner,
        json={"target_offering_id": target.id, "expected_version": 0})
    assert request.status_code == 201
    action = f"/api/staff/tournaments/{registration.tournament_id}/registrations/{registration.registration_number}/upgrade"
    result = client.post(action, headers=_headers(key, role="admin"), json={
        "target_offering_id": target.id, "expected_version": 0, "mode": "paid",
        "request_id": request.json()["id"], "requirements_checked": True})
    assert result.status_code == 200, result.text
    assert Decimal(result.json()["received"]) == Decimal("100.00")
    assert registration.tournament_product_id == target.id


def test_staff_queue_lists_pending_current_requests_and_excludes_applied_ones(setup):
    """Staff discover requests across tournaments without exposing them to owners."""
    registration, target, _ = _confirmed(setup)
    client, key, _, _ = setup
    owner_path = f"/api/tournaments/{registration.tournament_id}/registrations/{registration.registration_number}/upgrade-requests"
    result = client.post(owner_path, json={"target_offering_id": target.id, "expected_version": 0}, headers=_headers(key, user_id=registration.user_id))
    assert result.status_code == 201
    path = "/api/staff/tournaments/upgrade-requests"
    assert client.get(path, headers=_headers(key)).status_code == 403
    response = client.get(path, headers=_headers(key, role="admin"))
    assert response.status_code == 200, response.text
    assert response.json()["total"] == 1
    item = response.json()["items"][0]
    assert item["registration_number"] == registration.registration_number
    assert item["product_name"] == "Target"
    assert "email" not in item
    assert client.get(f"{path}?offset=1&limit=1", headers=_headers(key, role="admin")).json()["items"] == []
    apply_path = f"/api/staff/tournaments/{registration.tournament_id}/registrations/{registration.registration_number}/upgrade"
    assert client.post(apply_path, json={"target_offering_id": target.id, "expected_version": 0, "mode": "complimentary", "requirements_checked": True, "expected_price_amount": "100.00", "expected_received": "50.00"}, headers=_headers(key, role="admin")).status_code == 200
    assert client.get(path, headers=_headers(key, role="admin")).json()["total"] == 0
