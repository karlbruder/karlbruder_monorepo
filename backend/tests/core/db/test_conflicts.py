import pytest
from sqlalchemy.exc import IntegrityError

from app.core.db.conflicts import unique_conflict
from app.core.db.crud import create_object
from app.karlmart.catalog.models import Product


class DuplicateName(Exception):
    pass


@pytest.mark.parametrize(
    "duplicate,expected", [(True, DuplicateName), (False, IntegrityError)]
)
def test_only_a_known_duplicate_becomes_the_domain_error(
    db_session, duplicate, expected
):
    product = create_object(db_session, Product(name="Entry", description="Fixture"))

    with pytest.raises(expected):
        with unique_conflict(
            db_session, DuplicateName(), is_duplicate=lambda _error: duplicate
        ):
            create_object(
                db_session,
                Product(id=product.id, name="Again", description="Fixture"),
            )
