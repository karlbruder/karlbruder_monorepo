from app.core.db.bulk import bulk_create_objects, bulk_delete_objects, bulk_update_objects
from app.karlmart.catalog.models import Product


def test_bulk_create_assigns_ids_and_bulk_update_changes_every_row(db_session):
    products = bulk_create_objects(
        db_session,
        (Product(name=name, description="Fixture") for name in ("One", "Two")),
    )
    assert all(product.id is not None for product in products)

    bulk_update_objects(db_session, products, {"description": "Changed"})

    for product in products:
        db_session.refresh(product)
    assert [(p.name, p.description) for p in products] == [
        ("One", "Changed"),
        ("Two", "Changed"),
    ]


def test_bulk_delete_removes_only_the_matching_rows(db_session):
    kept, removed = bulk_create_objects(
        db_session,
        (Product(name=name, description="Fixture") for name in ("Keep", "Drop")),
    )

    bulk_delete_objects(db_session, Product, Product.id == removed.id)

    assert db_session.get(Product, removed.id) is None
    assert db_session.get(Product, kept.id) is kept
