from uuid import uuid4

import pytest

from app.athletes.services.athletes import get_or_create_athlete

DOCUMENT = {"identity_document_type": "cpf", "identity_document_number_normalized": "12345678900"}


def find_athlete(session, **identifiers):
    return get_or_create_athlete(session, display_name="Ana", club="Guild", **identifiers)


def test_account_match_wins_over_document_match(db_session):
    user_id = uuid4()
    account_athlete, _ = find_athlete(db_session, user_id=user_id)
    find_athlete(db_session, **DOCUMENT)

    athlete, created = find_athlete(db_session, user_id=user_id, **DOCUMENT)

    assert (athlete.id, created) == (account_athlete.id, False)
    assert athlete.identity_document_type is None


def test_document_match_leaves_the_account_unlinked(db_session):
    document_athlete, _ = find_athlete(db_session, **DOCUMENT)

    athlete, created = find_athlete(db_session, user_id=uuid4(), **DOCUMENT)

    assert (athlete.id, created, athlete.user_id) == (document_athlete.id, False, None)


def test_new_athlete_keeps_account_and_document(db_session):
    user_id = uuid4()

    athlete, created = find_athlete(db_session, user_id=user_id, **DOCUMENT)

    assert created
    assert (athlete.user_id, athlete.identity_document_number_normalized) == (user_id, "12345678900")


@pytest.mark.parametrize("identifiers", [{}, {"user_id": uuid4()}])
def test_same_name_alone_never_matches(db_session, identifiers):
    first, _ = find_athlete(db_session)

    athlete, created = find_athlete(db_session, **identifiers)

    assert created
    assert athlete.id != first.id
