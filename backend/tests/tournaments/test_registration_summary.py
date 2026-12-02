"""Staff summary reflects retained prices and cancellation refund treatment."""

from datetime import UTC, datetime
from decimal import Decimal

import pytest
from sqlalchemy import select

from app.karlmart.catalog.models import Product
from app.karlmart.payments.models import Payment, Refund
from app.tournaments.models import TournamentProduct
from tests.tournaments.test_payment_proof_reviews import _pending
from tests.tournaments.test_payment_review_decisions import _clients, _decide
from tests.tournaments.test_tournament_registrations import _headers, setup as registration_setup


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
    from tests.tournaments.test_tournament_registrations import _create_event, _post_registration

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
    registration.tournament.competitor_capacity = 0
    session.flush()
    _clients()
    result = _decide(setup, registration, documents[-1])
    assert result.status_code == 200, result.text
    assert result.json()["registration_status"] == "confirmed"
    summary = client.get(f"/api/staff/tournaments/{registration.tournament_id}/registration-summary", headers=_headers(key, role="admin")).json()
    assert summary["counts"] == {"total": 1, "confirmed": 1, "cancelled": 0, "occupied_seats": 0}


def test_nonrefundable_cancellation_keeps_paid_amounts_and_other_tournaments_are_isolated(setup):
    from tests.tournaments.test_tournament_registrations import _create_event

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
    from tests.tournaments.test_tournament_registrations import _create_event, _post_registration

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
