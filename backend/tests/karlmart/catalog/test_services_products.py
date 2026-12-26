"""Shared catalog products remain independent of tournament associations."""

from decimal import Decimal

import pytest
from sqlalchemy import func, select

from app.karlmart.catalog.models import Price, Product
from tests.tournaments.registrations.services.test_tournament_registrations import (
    _headers,
    setup as registration_setup,
)


@pytest.fixture(name="setup")
def catalog_setup(monkeypatch, db_session):
    yield from registration_setup.__wrapped__(monkeypatch, db_session)


def test_shared_catalog_includes_unattached_products_without_tournament_data(setup):
    client, key, session, _ = setup
    admin = _headers(key, role='admin')
    product = Product(name='Unattached', description='Catalog example')
    session.add(product)
    session.flush()
    session.add(Price(product_id=product.id, amount=Decimal('12.00')))
    session.flush()
    catalog = client.get('/api/staff/products', headers=admin)
    assert catalog.status_code == 200
    entry = next(item for item in catalog.json() if item['id'] == product.id)
    assert entry['name'] == 'Unattached'
    assert entry['amount'] == '12.00'
    assert 'tournaments' not in entry
    uses = client.get('/api/staff/tournaments/products', headers=admin)
    assert next(item for item in uses.json() if item['id'] == product.id)['tournaments'] == []
    changed = client.patch(f'/api/staff/products/{product.id}', headers=admin, json={'name': 'Changed', 'description': 'Shared catalog'})
    assert changed.status_code == 200
    assert changed.json()['name'] == 'Changed'


def test_admin_creates_unattached_product_with_initial_brl_price(setup):
    client, key, _, _ = setup
    admin = _headers(key, role='admin')
    created = client.post('/api/staff/products', headers=admin,
                          json={'name': '  Iniciante ', 'description': ' First competition ', 'amount': '80.5'})
    assert created.status_code == 201, created.text
    body = created.json()
    assert (body['name'], body['description'], body['is_active'], body['amount'], body['currency']) == (
        'Iniciante', 'First competition', True, '80.50', 'BRL')
    assert body['price_id'] is not None
    assert any(item['id'] == body['id'] for item in client.get('/api/staff/products', headers=admin).json())
    uses = client.get('/api/staff/tournaments/products', headers=admin).json()
    assert next(item for item in uses if item['id'] == body['id'])['tournaments'] == []


@pytest.mark.parametrize('draft', [
    {'name': '  ', 'description': 'Entry', 'amount': '1'},
    {'name': 'Name', 'description': ' ', 'amount': '1'},
    {'name': 'X' * 256, 'description': 'Entry', 'amount': '1'},
    {'name': 'Name', 'description': 'Entry', 'amount': '-1'},
    {'name': 'Name', 'description': 'Entry', 'amount': '0.001'},
    {'name': 'Name', 'description': 'Entry', 'amount': 'NaN'},
    {'name': 'Name', 'description': 'Entry', 'amount': '10000000000.00'},
    {'name': 'Name', 'description': 'Entry'},
    {'name': 'Name', 'description': 'Entry', 'amount': '1', 'consumes_capacity': False},
])
def test_product_creation_rejects_invalid_drafts_without_persisting(setup, draft):
    client, key, session, _ = setup
    before = session.scalar(select(func.count()).select_from(Product))
    response = client.post('/api/staff/products', headers=_headers(key, role='admin'), json=draft)
    assert response.status_code == 422
    assert session.scalar(select(func.count()).select_from(Product)) == before


def test_reactivation_restores_only_inactive_products(setup):
    client, key, _, _ = setup
    admin = _headers(key, role='admin')
    product = client.post('/api/staff/products', headers=admin,
                          json={'name': 'Plus', 'description': 'Welcome pack', 'amount': '200'}).json()
    active = client.post(f"/api/staff/products/{product['id']}/reactivate", headers=admin)
    assert active.status_code == 409
    assert client.post(f"/api/staff/products/{product['id']}/deactivate", headers=admin).status_code == 200
    assert client.patch(f"/api/staff/products/{product['id']}", headers=admin,
                        json={'name': 'Edited', 'description': 'While inactive'}).status_code == 409
    restored = client.post(f"/api/staff/products/{product['id']}/reactivate", headers=admin)
    assert restored.status_code == 200, restored.text
    assert (restored.json()['is_active'], restored.json()['price_id'], restored.json()['amount']) == (
        True, product['price_id'], '200.00')
    assert client.post(f"/api/staff/products/{product['id']}/reactivate", headers=admin).status_code == 409
    assert client.post('/api/staff/products/999999/reactivate', headers=admin).status_code == 404


def test_price_change_adds_a_record_only_for_a_different_amount_on_an_active_product(setup):
    client, key, session, _ = setup
    admin = _headers(key, role='admin')
    product = client.post('/api/staff/products', headers=admin,
                          json={'name': 'Plena', 'description': 'Entry and prizes', 'amount': '90'}).json()
    path = f"/api/staff/products/{product['id']}/prices"

    def prices():
        return session.scalar(select(func.count()).select_from(Price).where(Price.product_id == product['id']))

    same = client.post(path, headers=admin, json={'amount': '90.00'})
    assert (same.status_code, same.json()['price_id'], prices()) == (201, product['price_id'], 1)
    changed = client.post(path, headers=admin, json={'amount': '100'})
    assert (changed.status_code, Decimal(changed.json()['amount']), prices()) == (201, Decimal('100'), 2)
    assert changed.json()['price_id'] != product['price_id']
    assert client.post(f"/api/staff/products/{product['id']}/deactivate", headers=admin).status_code == 200
    assert client.post(path, headers=admin, json={'amount': '110'}).status_code == 409
    assert prices() == 2


def test_price_history_lists_every_price_newest_first_and_marks_the_current_one(setup):
    client, key, session, _ = setup
    admin = _headers(key, role='admin')
    product = client.post('/api/staff/products', headers=admin,
                          json={'name': 'Plena', 'description': 'Entry and prizes', 'amount': '90'}).json()
    newer = client.post(f"/api/staff/products/{product['id']}/prices", headers=admin, json={'amount': '100'}).json()
    assert client.post(f"/api/staff/products/{product['id']}/deactivate", headers=admin).status_code == 200
    history = client.get(f"/api/staff/products/{product['id']}/prices", headers=admin)
    assert history.status_code == 200, history.text
    rows = history.json()
    assert [(row['id'], row['amount'], row['currency'], row['is_current']) for row in rows] == [
        (newer['price_id'], '100.00', 'BRL', True), (product['price_id'], '90.00', 'BRL', False)]
    assert all(row['is_active'] and row['created_at'] for row in rows)
    assert session.get(Price, product['price_id']).amount == Decimal('90.00')
    assert client.get('/api/staff/products/999999/prices', headers=admin).status_code == 404

