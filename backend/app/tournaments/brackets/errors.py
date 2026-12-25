class BracketError(ValueError):
    pass


def fail(message):
    raise BracketError(message)
