"""Turn a database uniqueness violation into a domain conflict."""

from collections.abc import Callable, Iterator
from contextlib import contextmanager

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session


@contextmanager
def unique_conflict(
    session: Session,
    conflict: Exception,
    *,
    is_duplicate: Callable[[IntegrityError], bool],
) -> Iterator[None]:
    """Roll back and raise `conflict` when the block hits a known duplicate.

    Any other integrity error passes through unchanged. Put the flush or the
    commit inside the block.

        with unique_conflict(session, NameTaken(), is_duplicate=is_duplicate_name):
            create_object(session, row)
            session.commit()
    """
    try:
        yield
    except IntegrityError as error:
        if not is_duplicate(error):
            raise
        session.rollback()
        raise conflict from error
