"""Staff summary reflects retained prices and cancellation refund treatment."""

from datetime import UTC, datetime
from decimal import Decimal

import pytest
from app.tournaments.offerings.services.discipline_configuration import configure_offering
from sqlalchemy import select

from app.karlmart.catalog.models import Product
from app.karlmart.payments.models import Payment, Refund
from app.tournaments.models import TournamentProduct
from tests.tournaments.payments.services.test_payment_proof_reviews import _pending
from tests.tournaments.payments.services.test_payment_proof_reviews_decisions import _clients, _decide
from tests.tournaments.registrations.services.test_tournament_registrations import _headers, setup as registration_setup


@pytest.fixture(name="setup")
def summary_setup(monkeypatch, db_session):
    yield from registration_setup.__wrapped__(monkeypatch, db_session)


def test_summary_requires_admin_and_returns_missing_tournament(setup):
    client, key, _, _ = setup
    path = "/api/staff/tournaments/999999/registration-summary"
    assert client.get(path).status_code == 401
    assert client.get(path, headers=_headers(key)).status_code == 403
    assert client.get(path, headers=_headers(key, role="admin")).status_code == 404


def test_summary_counts_registration_once_with_two_verified_receipts(setup):
    registration, documents = _pending(setup)
    client, key, session, _ = setup
    _clients()
    assert _decide(setup, registration, documents[-1], amount_received="50.00").status_code == 200
    first = session.scalar(select(Payment))
    session.add(Payment(
        order_id=first.order_id,
        amount_received=Decimal("50.00"),
        verified_by_user_id=first.verified_by_user_id,
        verified_at=first.verified_at,
    ))
    session.flush()
    response = client.get(
        f"/api/staff/tournaments/{registration.tournament_id}/registration-summary",
        headers=_headers(key, role="admin"),
    )
    assert response.status_code == 200
    summary = response.json()
    assert summary["counts"]["total"] == 1
    assert summary["money"]["registration_prices"]["amount"] == "100.00"
    assert summary["money"]["received"]["amount"] == "100.00"


def test_summary_keeps_paid_cancellation_receipt_until_refund_completion(setup):
    registration, documents = _pending(setup)
    client, key, session, _ = setup
    _clients()
    registration.tournament.refunds_allowed = True
    session.flush()
    assert _decide(setup, registration, documents[-1], amount_received="45.00").status_code == 200
    path = f"/api/staff/tournaments/{registration.tournament_id}/registration-summary"
    headers = _headers(key, role="admin")
    before = client.get(path, headers=headers).json()
    assert before["money"]["registration_prices"]["amount"] == "100.00"
    assert before["money"]["received"]["amount"] == "45.00"
    offering = session.get(TournamentProduct, registration.tournament_product_id)
    product = session.get(Product, offering.product_id)
    product.name = "Renamed"
    product.is_active = False
    session.flush()
    cancel = client.post(f"/api/tournaments/{registration.tournament_id}/registrations/{registration.registration_number}/cancel", headers=headers)
    assert cancel.status_code == 204, cancel.text
    pending = client.get(path, headers=headers).json()
    assert pending["products"][0]["name"] == "Renamed"
    assert pending["money"]["registration_prices"]["amount"] == "0.00"
    assert pending["money"]["received"]["amount"] == "45.00"
    refund = session.scalar(select(Refund))
    assert refund.amount_owed == Decimal("45.00")
    assert session.scalar(select(Payment)).amount_received == Decimal("45.00")
    registration.tournament.refunds_allowed = False
    session.commit()
    complete = client.post(
        f"/api/staff/tournaments/{registration.tournament_id}/registrations/{registration.registration_number}/refund/complete",
        headers=headers, json={"completed_at": datetime.now(UTC).isoformat()},
    )
    assert complete.status_code == 200, complete.text
    completed = client.get(path, headers=headers).json()
    assert completed["money"]["registration_prices"]["amount"] == "0.00"
    assert completed["money"]["received"]["amount"] == "0.00"


def test_offering_capacity_is_editable_until_first_purchase(setup):
    from tests.tournaments.registrations.services.test_tournament_registrations import _create_event, _post_registration

    client, key, session, _ = setup
    tournament_id = _create_event(client, key, competitor_capacity=0, new_products=[{"name": "Entry", "description": "Entry", "amount": "100.00"}])
    offering = session.scalar(select(TournamentProduct).where(TournamentProduct.tournament_id == tournament_id))
    path = f"/api/staff/tournaments/{tournament_id}/products/{offering.id}/capacity"
    headers = _headers(key, role="admin")
    assert client.patch(path, headers=headers, json={"consumes_capacity": False}).status_code == 200
    result = _post_registration(client, tournament_id, _headers(key))
    assert result.status_code == 201, result.text
    changed = client.patch(path, headers=headers, json={"consumes_capacity": True})
    assert changed.status_code == 409
    assert session.get(TournamentProduct, offering.id).consumes_capacity is False


def test_exempt_product_approval_at_full_capacity_does_not_occupy_a_seat(setup):
    registration, documents = _pending(setup)
    client, key, session, _ = setup
    offering = session.get(TournamentProduct, registration.tournament_product_id)
    offering.consumes_capacity = False
    registration.tournament.disciplines[0].competitor_capacity = 0
    session.flush()
    _clients()
    result = _decide(setup, registration, documents[-1])
    assert result.status_code == 200, result.text
    assert result.json()["registration_status"] == "confirmed"
    summary = client.get(f"/api/staff/tournaments/{registration.tournament_id}/registration-summary", headers=_headers(key, role="admin")).json()
    assert summary["counts"] == {"total": 1, "confirmed": 1, "cancelled": 0, "occupied_seats": 0}


def test_nonrefundable_cancellation_keeps_paid_amounts_and_other_tournaments_are_isolated(setup):
    from tests.tournaments.registrations.services.test_tournament_registrations import _create_event

    registration, documents = _pending(setup)
    client, key, session, _ = setup
    _clients()
    assert _decide(setup, registration, documents[-1], amount_received="45.00").status_code == 200
    headers = _headers(key, role="admin")
    cancel = f"/api/tournaments/{registration.tournament_id}/registrations/{registration.registration_number}/cancel"
    assert client.post(cancel, headers=headers).status_code == 204
    other_id = _create_event(client, key)
    summary = client.get(f"/api/staff/tournaments/{registration.tournament_id}/registration-summary", headers=headers).json()
    other = client.get(f"/api/staff/tournaments/{other_id}/registration-summary", headers=headers).json()
    assert summary["money"]["registration_prices"]["amount"] == "100.00"
    assert summary["money"]["received"]["amount"] == "45.00"
    assert other["counts"]["total"] == 0
    assert other["money"]["received"]["amount"] == "0.00"


def test_capacity_classification_is_independent_for_each_tournament_offering(setup):
    from tests.tournaments.registrations.services.test_tournament_registrations import _create_event, _post_registration

    client, key, session, _ = setup
    admin = _headers(key, role="admin")
    first = _create_event(client, key, new_products=[{
        "name": "Shared", "description": "Entry", "amount": "100.00",
    }])
    first_offering = session.scalar(select(TournamentProduct).where(TournamentProduct.tournament_id == first))
    second = _create_event(client, key, existing_product_ids=[first_offering.product_id])
    second_offering = session.scalar(select(TournamentProduct).where(TournamentProduct.tournament_id == second))
    first_path = f"/api/staff/tournaments/{first}/products/{first_offering.id}/capacity"
    second_path = f"/api/staff/tournaments/{second}/products/{second_offering.id}/capacity"
    assert client.patch(first_path, json={"consumes_capacity": False}).status_code == 401
    assert client.patch(first_path, headers=_headers(key), json={"consumes_capacity": False}).status_code == 403
    assert client.patch(first_path, headers=admin, json={"consumes_capacity": False}).status_code == 200
    assert session.get(TournamentProduct, second_offering.id).consumes_capacity is True
    assert _post_registration(client, first, _headers(key)).status_code == 201
    assert client.patch(first_path, headers=admin, json={"consumes_capacity": True}).status_code == 409
    assert client.patch(second_path, headers=admin, json={"consumes_capacity": False}).status_code == 200
    assert client.patch(f"/api/staff/tournaments/{first}/products/{second_offering.id}/capacity", headers=admin, json={"consumes_capacity": True}).status_code == 404


def test_summary_aggregates_upgrade_values_discounts_and_receipts_once(setup):
    from uuid import uuid4
    from app.karlmart.catalog.models import Price
    from app.tournaments.models import TournamentRegistration
    from tests.tournaments.registrations.services.test_registration_upgrades import _confirmed
    from tests.tournaments.registrations.services.test_tournament_registrations import _post_registration, _registration

    upgraded, full, product = _confirmed(setup)
    client, key, session, _ = setup
    source = session.get(TournamentProduct, upgraded.tournament_product_id)
    source_price = session.scalar(select(Price).where(Price.product_id == source.product_id))
    source_price.amount = Decimal("50.00")
    first = session.scalar(select(Payment).where(Payment.order_id == upgraded.order_item.order_id))
    session.add(Payment(order_id=first.order_id, amount_received=Decimal("50.00"),
                        verified_by_user_id=first.verified_by_user_id, verified_at=first.verified_at))
    session.commit()
    owner = _headers(key, user_id=upgraded.user_id)
    base = f"/api/tournaments/{upgraded.tournament_id}/registrations/{upgraded.registration_number}"
    request = client.post(f"{base}/upgrade-requests", headers=owner, json={"target_offering_id": full.id, "expected_version": 0})
    staff = _headers(key, role="admin")
    action = f"/api/staff/tournaments/{upgraded.tournament_id}/registrations/{upgraded.registration_number}/upgrade"
    assert client.post(action, headers=staff, json={"target_offering_id": full.id, "expected_version": 0,
        "mode": "paid", "request_id": request.json()["id"], "requirements_checked": True}).status_code == 200

    def create(index, offering=None):
        email = f"athlete{index}@example.test"
        payload = _registration(email=email, document=f"TEST-{index}")
        if offering:
            payload.update(tournament_product_id=full.id, price_id=session.scalar(select(Price.id).where(Price.product_id == product.id)))
        response = _post_registration(client, upgraded.tournament_id, _headers(key, email=email), payload)
        assert response.status_code == 201, response.text
        return session.scalar(select(TournamentRegistration).where(TournamentRegistration.registration_number == response.json()["registration_number"]))

    social = create(1)
    concession = create(2)
    for registration in (social, concession):
        from app.tournaments.registrations.services.discipline_entries import allocate_entries
        allocate_entries(session,registration)
        session.add(Payment(order_id=registration.order_item.order_id, amount_received=Decimal("50.00"),
                            verified_by_user_id=uuid4(), verified_at=datetime.now(UTC)))
    session.commit()
    concession_action = f"/api/staff/tournaments/{upgraded.tournament_id}/registrations/{concession.registration_number}/upgrade"
    assert client.post(concession_action, headers=staff, json={"target_offering_id": full.id, "expected_version": 0,
        "mode": "complimentary", "requirements_checked": True,
        "expected_price_amount": "100.00", "expected_received": "50.00"}).status_code == 200
    path = f"/api/staff/tournaments/{upgraded.tournament_id}/registration-summary"
    summary = client.get(path, headers=staff).json()
    assert summary["counts"]["total"] == 3
    assert [summary["money"][key]["amount"] for key in ("registration_prices", "discounts", "after_discounts", "received")] == ["250.00", "50.00", "200.00", "200.00"]
    create(3, full)
    product.name = "Renamed Full"
    session.scalar(select(Price).where(Price.product_id == product.id)).amount = Decimal("300.00")
    session.commit()
    summary = client.get(path, headers=staff).json()
    assert summary["counts"]["total"] == 4
    assert [summary["money"][key]["amount"] for key in ("registration_prices", "discounts", "after_discounts", "received")] == ["350.00", "50.00", "300.00", "200.00"]
    full_row = next(row for row in summary["products"] if row["tournament_product_id"] == full.id)
    assert full_row["name"] == "Renamed Full"
    assert full_row["counts"]["total"] == 3
    assert full_row["money"]["discounts"]["amount"] == "50.00"

    concession.registration_status = "cancelled"
    concession.refundable_cancelled_at = datetime.now(UTC)
    session.commit()
    summary = client.get(path, headers=staff).json()
    assert [summary["money"][key]["amount"] for key in ("registration_prices", "discounts", "after_discounts", "received")] == ["250.00", "0.00", "250.00", "200.00"]


def test_summary_keeps_successive_discounts_once(setup):
    from app.karlmart.catalog.models import Price
    from tests.tournaments.registrations.services.test_registration_upgrades import _confirmed

    registration, full, _ = _confirmed(setup)
    client, key, session, _ = setup
    plus_product = Product(name="Plus", description="Extra benefits", is_active=True)
    session.add(plus_product)
    session.flush()
    session.add(Price(product_id=plus_product.id, amount=Decimal("200.00"), currency="BRL", is_active=True))
    plus = TournamentProduct(tournament_id=registration.tournament_id, product_id=plus_product.id, consumes_capacity=True)
    session.add(plus)
    configure_offering(session, plus)
    session.commit()
    staff = _headers(key, role="admin")
    action = f"/api/staff/tournaments/{registration.tournament_id}/registrations/{registration.registration_number}/upgrade"
    for target, version in ((full.id, 0), (plus.id, 1)):
        result = client.post(action, headers=staff, json={"target_offering_id": target, "expected_version": version,
            "mode": "complimentary", "requirements_checked": True,
            "expected_price_amount": "100.00" if version == 0 else "200.00", "expected_received": "50.00"})
        assert result.status_code == 200, result.text
    path = f"/api/staff/tournaments/{registration.tournament_id}/registration-summary"
    summary = client.get(path, headers=staff).json()
    assert summary["counts"]["total"] == 1
    assert [summary["money"][key]["amount"] for key in ("registration_prices", "discounts", "after_discounts", "received")] == ["200.00", "150.00", "50.00", "50.00"]
    assert next(row for row in summary["products"] if row["tournament_product_id"] == plus.id)["counts"]["total"] == 1
    registration.registration_status = "cancelled"
    session.commit()
    summary = client.get(path, headers=staff).json()
    assert [summary["money"][key]["amount"] for key in ("registration_prices", "discounts", "after_discounts", "received")] == ["200.00", "150.00", "50.00", "50.00"]
