"""Read the current delivery address from the managed Supabase Auth database."""

from dataclasses import dataclass
from uuid import UUID

from sqlalchemy import bindparam, text
from sqlalchemy.engine import Engine
from sqlalchemy.exc import SQLAlchemyError

from app.auth.exceptions import AccountEmailReadError
from app.core.mail import validate_email_address
from typing import cast


@dataclass(frozen=True)
class SupabaseAccountEmailReader:
    engine: Engine

    def read_email(self, user_id: UUID) -> str:
        try:
            with self.engine.connect() as connection:
                email = connection.execute(
                    text("SELECT email FROM auth.users WHERE id = :user_id"),
                    {"user_id": user_id},
                ).scalar_one_or_none()
            if not isinstance(email, str):
                raise AccountEmailReadError("Current account email unavailable")
            return validate_email_address(email)
        except (SQLAlchemyError, ValueError) as error:
            raise AccountEmailReadError("Current account email unavailable") from error

    def read_emails(self, user_ids: list[UUID]) -> dict[UUID, str]:
        if not user_ids:
            return {}
        statement = text("SELECT id, email FROM auth.users WHERE id IN :user_ids").bindparams(
            bindparam("user_ids", expanding=True)
        )
        try:
            with self.engine.connect() as connection:
                rows = connection.execute(statement, {"user_ids": list(dict.fromkeys(user_ids))}).all()
        except SQLAlchemyError as error:
            raise AccountEmailReadError("Current account emails unavailable") from error
        emails: dict[UUID, str] = {}
        for user_id, email in rows:
            if isinstance(email, str):
                try:
                    # auth.users.id is a uuid column. Text queries are untyped.
                    emails[cast(UUID, user_id)] = validate_email_address(email)
                except ValueError:
                    continue
        return emails

    def is_email_owned_by_another_user(self, email: str, user_id: UUID) -> bool:
        statement = text(
            "SELECT EXISTS (SELECT 1 FROM auth.users "
            "WHERE lower(email) = lower(:email) AND id <> :user_id)"
        )
        try:
            with self.engine.connect() as connection:
                return bool(connection.execute(statement, {"email": email, "user_id": user_id}).scalar_one())
        except SQLAlchemyError as error:
            raise AccountEmailReadError("Account email ownership unavailable") from error
