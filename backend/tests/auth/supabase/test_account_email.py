"""COM-008: read the current account address by UUID with no Auth writes."""

from unittest.mock import MagicMock
from uuid import uuid4

import pytest
from sqlalchemy.exc import OperationalError

from app.auth.exceptions import AccountEmailReadError
from app.auth.supabase.account_email import SupabaseAccountEmailReader


def test_lookup_reads_current_email_each_time_with_parameterized_uuid():
    engine = MagicMock()
    connection = engine.connect.return_value.__enter__.return_value
    connection.execute.return_value.scalar_one_or_none.side_effect = [
        "old@example.test",
        "new@example.test",
    ]
    lookup = SupabaseAccountEmailReader(engine)
    user_id = uuid4()
    assert lookup.read_email(user_id) == "old@example.test"
    assert lookup.read_email(user_id) == "new@example.test"
    statement, parameters = connection.execute.call_args.args
    assert str(statement) == "SELECT email FROM auth.users WHERE id = :user_id"
    assert parameters == {"user_id": user_id}
    assert engine.connect.call_count == 2


@pytest.mark.parametrize("email", [None, "", "invalid", "bad\n@example.test"])
def test_missing_or_invalid_account_email_is_lookup_failure(email):
    engine = MagicMock()
    engine.connect.return_value.__enter__.return_value.execute.return_value.scalar_one_or_none.return_value = (
        email
    )
    with pytest.raises(AccountEmailReadError):
        SupabaseAccountEmailReader(engine).read_email(uuid4())


def test_lookup_timeout_is_a_typed_failure():
    engine = MagicMock()
    engine.connect.side_effect = OperationalError("private", {}, Exception("timeout"))
    with pytest.raises(
        AccountEmailReadError, match="Current account email unavailable"
    ):
        SupabaseAccountEmailReader(engine).read_email(uuid4())


def test_bulk_lookup_uses_one_query_and_omits_missing_or_invalid_emails():
    engine = MagicMock()
    connection = engine.connect.return_value.__enter__.return_value
    first, second, missing = uuid4(), uuid4(), uuid4()
    connection.execute.return_value.all.return_value = [
        (first, "first@example.test"), (second, "invalid")
    ]
    result = SupabaseAccountEmailReader(engine).read_emails([first, second, missing, first])
    assert result == {first: "first@example.test"}
    engine.connect.assert_called_once()
    connection.execute.assert_called_once()
    statement, parameters = connection.execute.call_args.args
    assert "WHERE id IN" in str(statement)
    assert parameters == {"user_ids": [first, second, missing]}


def test_empty_bulk_lookup_never_connects():
    engine = MagicMock()
    assert SupabaseAccountEmailReader(engine).read_emails([]) == {}
    engine.connect.assert_not_called()


def test_bulk_lookup_failure_is_not_mistaken_for_missing_emails():
    engine = MagicMock()
    engine.connect.side_effect = OperationalError("private", {}, Exception("timeout"))
    with pytest.raises(AccountEmailReadError, match="Current account emails unavailable"):
        SupabaseAccountEmailReader(engine).read_emails([uuid4()])


@pytest.mark.parametrize("owned", [True, False])
def test_sender_ownership_lookup_excludes_current_user_and_compares_case_insensitively(owned):
    engine = MagicMock()
    connection = engine.connect.return_value.__enter__.return_value
    connection.execute.return_value.scalar_one.return_value = owned
    actor_id = uuid4()
    assert SupabaseAccountEmailReader(engine).is_email_owned_by_another_user(
        "Support@karlbruder.com", actor_id
    ) is owned
    statement, parameters = connection.execute.call_args.args
    assert "lower(email) = lower(:email)" in str(statement)
    assert "id <> :user_id" in str(statement)
    assert parameters == {"email": "Support@karlbruder.com", "user_id": actor_id}


def test_sender_ownership_lookup_fails_closed_when_auth_is_unavailable():
    engine = MagicMock()
    engine.connect.side_effect = OperationalError("private", {}, Exception("timeout"))
    with pytest.raises(AccountEmailReadError, match="Account email ownership unavailable"):
        SupabaseAccountEmailReader(engine).is_email_owned_by_another_user("support@example.test", uuid4())
