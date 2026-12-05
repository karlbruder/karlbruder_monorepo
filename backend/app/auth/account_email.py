"""Current account email lookup contract."""

from typing import Protocol
from uuid import UUID


class AccountEmailReadError(Exception):
    """The current account has no usable delivery address or lookup failed."""


class AccountEmailReader(Protocol):
    def read_email(self, user_id: UUID) -> str: ...

    def read_emails(self, user_ids: list[UUID]) -> dict[UUID, str]: ...

    def email_owned_by_another_user(self, email: str, user_id: UUID) -> bool: ...
