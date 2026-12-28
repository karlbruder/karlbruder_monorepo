class MultipleObjectsFoundError(Exception):
    """A lookup meant to identify one row matched several.

    It points at loose conditions or bad data, not at a missing resource.
    """
