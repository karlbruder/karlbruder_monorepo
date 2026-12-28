"""Generic reads and writes for mapped rows.

Services keep authorization, rules and the transaction. None of these commit.
"""

from collections.abc import Callable, Mapping, Sequence
from typing import Any

from sqlalchemy import ColumnElement, Result, ScalarResult, Select, func, select
from sqlalchemy.exc import MultipleResultsFound
from sqlalchemy.orm import Session

from app.core.db.exceptions import MultipleObjectsFoundError


def create_object[Row](session: Session, row: Row) -> Row:
    """Add the row and flush, so its id and database checks apply at once."""
    session.add(row)
    session.flush()
    return row


def get_or_create_object[Row](
    session: Session,
    model: type[Row],
    *conditions: ColumnElement[bool],
    create: Callable[[], Row],
    lock: bool = False,
) -> tuple[Row, bool]:
    """Return the matching row, or insert the one `create` builds.

    The flag is True when the row is new. Two requests can still both insert, so
    hold a lock or rely on a unique constraint.
    """
    row = _read_single_row(session, model, conditions, lock=lock)
    if row is not None:
        return row, False
    return create_object(session, create()), True


def retrieve_object[Row](
    session: Session,
    model: type[Row],
    *conditions: ColumnElement[bool],
    missing: Exception,
    lock: bool = False,
) -> Row:
    """Return the one row that must exist. Raise the caller's domain error.

    `missing` covers no match only. Two or more matches raise
    `MultipleObjectsFoundError`, because the conditions were meant to identify one row.
    """
    row = _read_single_row(session, model, conditions, lock=lock)
    if row is None:
        raise missing
    return row


def list_objects[Row](
    session: Session,
    model: type[Row],
    *conditions: ColumnElement[bool],
    order_by: Sequence[Any] = (),
    limit: int | None = None,
    lock: bool = False,
) -> ScalarResult[Row]:
    """Return every row matching the conditions. No match gives an empty result.

    Narrow it with `.all()`, `.first()` or `.one_or_none()`, or iterate it.
    It always reads the database again. `lock` also takes row locks.
    """
    statement = (
        select(model)
        .where(*conditions)
        .order_by(*order_by)
        .limit(limit)
        .execution_options(populate_existing=True)
    )
    if lock:
        statement = statement.with_for_update(of=model)
    return session.scalars(statement)


def list_objects_paginated[*Columns](
    session: Session, statement: Select[*Columns], *, limit: int, offset: int
) -> tuple[int, Result[*Columns]]:
    """Count every match and return one page of them.

    The statement carries the filters and the order. Read the result with
    `.scalars()`, `.mappings()` or `.all()`, depending on what it selects.

    There is no `lock` option, because a page is for display. Locking the listed
    rows would make writers wait, and could not keep the total from changing. To
    lock rows and then change them, use `list_objects(..., lock=True)`.
    """
    total = (
        session.scalar(
            select(func.count()).select_from(statement.order_by(None).subquery())
        )
        or 0
    )
    return total, session.execute(statement.limit(limit).offset(offset))


def update_object[Row](session: Session, row: Row, changes: Mapping[str, Any]) -> Row:
    """Assign the supplied fields and flush."""
    for name, value in changes.items():
        setattr(row, name, value)
    session.flush()
    return row


def delete_object(session: Session, row: object) -> None:
    session.delete(row)
    session.flush()


def _read_single_row[Row](
    session: Session,
    model: type[Row],
    conditions: Sequence[ColumnElement[bool]],
    *,
    lock: bool,
) -> Row | None:
    rows = list_objects(session, model, *conditions, limit=2, lock=lock)
    try:
        return rows.one_or_none()
    except MultipleResultsFound as error:
        raise MultipleObjectsFoundError(
            f"Expected one {model.__name__}, found several"
        ) from error
