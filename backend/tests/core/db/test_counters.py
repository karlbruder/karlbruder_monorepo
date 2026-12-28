from app.core.db.counters import count_objects, object_exists
from app.core.db.crud import create_object
from app.karlmart.catalog.models import Product


def test_count_and_existence_follow_the_conditions(db_session):
    for name in ("Counted one", "Counted two"):
        create_object(db_session, Product(name=name, description="Fixture"))
    matching = Product.name.like("Counted %")

    assert count_objects(db_session, Product, matching) == 2
    assert object_exists(db_session, Product, matching)
    assert count_objects(db_session, Product, Product.id == -1) == 0
    assert not object_exists(db_session, Product, Product.id == -1)
