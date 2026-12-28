"""Count rows, or ask whether one exists, without loading them."""

from sqlalchemy import ColumnElement, func, select
from sqlalchemy.orm import Session


def count_objects(
    session: Session, model: type, *conditions: ColumnElement[bool]
) -> int:
    statement = select(func.count()).select_from(model).where(*conditions)
    return session.scalar(statement) or 0


def object_exists(
    session: Session, model: type, *conditions: ColumnElement[bool]
) -> bool:
    statement = select(select(model).where(*conditions).exists())
    return bool(session.scalar(statement))
