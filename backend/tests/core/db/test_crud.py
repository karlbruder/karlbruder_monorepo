import pytest
from sqlalchemy import select

from app.core.db.exceptions import MultipleObjectsFoundError
from app.core.db.crud import (
    create_object,
    delete_object,
    get_or_create_object,
    list_objects,
    list_objects_paginated,
    retrieve_object,
    update_object,
)
from app.karlmart.catalog.models import Product


def _create_product(session, name):
    return create_object(session, Product(name=name, description="Fixture"))


def test_create_and_retrieve_return_the_row_or_raise_the_given_error(db_session):
    product = _create_product(db_session, "Entry")

    assert product.id is not None
    assert retrieve_object(db_session, Product, Product.id == product.id, missing=LookupError(), lock=True) is product
    with pytest.raises(LookupError):
        retrieve_object(db_session, Product, Product.id == -1, missing=LookupError())


def test_list_returns_matches_in_order_and_is_empty_without_one(db_session):
    second = _create_product(db_session, "List two")
    first = _create_product(db_session, "List one")

    listed = list_objects(db_session, Product, Product.name.like("List %"), order_by=[Product.name])

    assert listed.all() == [first, second]
    assert list_objects(db_session, Product, Product.id == -1).all() == []
    assert list_objects(db_session, Product, Product.id == -1).one_or_none() is None


def test_get_or_create_inserts_once_and_flags_only_the_new_row(db_session):
    def get_or_create():
        return get_or_create_object(
            db_session,
            Product,
            Product.name == "Only",
            create=lambda: Product(name="Only", description="Fixture"),
        )

    created, is_new = get_or_create()
    found, is_new_again = get_or_create()

    assert (is_new, is_new_again) == (True, False)
    assert found is created


def test_update_assigns_only_the_given_fields_and_delete_removes_the_row(db_session):
    product = _create_product(db_session, "Entry")

    update_object(db_session, product, {"description": "Changed"})
    assert (product.name, product.description) == ("Entry", "Changed")

    delete_object(db_session, product)
    assert db_session.get(Product, product.id) is None


def test_paginated_list_counts_every_match_and_returns_one_page(db_session):
    for name in ("Page one", "Page two", "Page three"):
        _create_product(db_session, name)
    query = select(Product).where(Product.name.like("Page %")).order_by(Product.id)

    total, result = list_objects_paginated(db_session, query, limit=2, offset=1)

    assert total == 3
    assert [product.name for product in result.scalars()] == ["Page two", "Page three"]


def test_retrieve_rejects_conditions_that_match_more_than_one_row(db_session):
    for name in ("Twin one", "Twin two"):
        _create_product(db_session, name)

    with pytest.raises(MultipleObjectsFoundError, match="Expected one Product, found several"):
        retrieve_object(db_session, Product, Product.name.like("Twin %"), missing=LookupError())
