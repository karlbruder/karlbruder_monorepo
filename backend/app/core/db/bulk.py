"""Writes for many rows at once. Like the single-row helpers, none of these commit."""

from collections.abc import Iterable, Mapping
from typing import Any

from sqlalchemy import ColumnElement, delete
from sqlalchemy.orm import Session


def bulk_create_objects[Row](session: Session, rows: Iterable[Row]) -> list[Row]:
    """Add every row and flush once."""
    created = list(rows)
    session.add_all(created)
    session.flush()
    return created


def bulk_update_objects[Row](
    session: Session, rows: Iterable[Row], changes: Mapping[str, Any]
) -> list[Row]:
    """Assign the same fields to every loaded row and flush once.

    It goes through the ORM, so loaded objects stay current.
    """
    updated = list(rows)
    for row in updated:
        for name, value in changes.items():
            setattr(row, name, value)
    session.flush()
    return updated


def bulk_delete_objects(
    session: Session,
    model: type,
    condition: ColumnElement[bool],
    *conditions: ColumnElement[bool],
) -> None:
    """Delete every matching row in one statement, without loading them.

    One condition is required, so a call can never empty a table by accident.
    """
    session.execute(delete(model).where(condition, *conditions))
